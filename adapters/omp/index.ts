import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Type } from "@sinclair/typebox";
import { refreshPayload } from "./payload";
import { shareFromEnvironment, type LocalBoard } from "../../skills/zerodesign/scripts/board-serve.mjs";
import { boardServers, canvasBoard, ratingBoard } from "./canvas";
import {
  ask, boardOptionLimits, captureReply, complete, gateIds, openGate, openBoard, ownerCommand, pendingSummary, policy, portablePolicy,
  recordBoardRating, recordCanvasFeedback, recordQaRound, registerCanvas, resolve, restore, routeFor, scope, stages, start, stateType,
  type Board, type Gate, type QaRound, type Resolution, type Scope, type Stage, type State,
} from "./workflow";

// OMP 19.0.1 supplies TypeBox through its extension loader, without a package dependency.
interface Model { provider: string; id: string; api: string }
interface Context {
  agent: { kind: "main" | "sub" };
  model?: Model;
  models: { resolve(selector: string): Model | undefined };
  sessionManager: { getBranch(): Array<{ type: string; customType?: string; data?: unknown }> };
  ui: { setStatus(key: string, text: string | undefined): void };
}
type Action = "status" | "start" | "scope" | "ask" | "board" | "gate" | "resolve" | "qa_round" | "complete" | "canvas";
interface Params extends Scope {
  action: Action; stage?: Stage; evidence?: string[]; question?: { text: string }; gate?: Gate; board?: Board;
  resolution?: Resolution; qaRound?: QaRound; canvas?: { path: string };
}
interface Api {
  setLabel(label: string): void;
  on(event: string, handler: (event: any, ctx: Context) => any): void;
  registerCommand(name: string, options: { description: string; handler: (args: string, ctx: Context) => Promise<void> }): void;
  registerTool(tool: {
    name: string; label: string; description: string; parameters: unknown; loadMode: "essential";
    execute(id: string, params: Params, signal: AbortSignal | undefined, update: unknown, ctx: Context): Promise<unknown>;
  }): void;
  sendUserMessage(message: string): Promise<void>;
  sendMessage(message: { customType: string; content: string; display: boolean; details?: unknown },
    options?: { triggerTurn?: boolean; deliverAs?: "steer" | "followUp" | "nextTurn" | "aside" }): void;
  appendEntry(type: string, data: unknown): void;
  setModel(model: Model): Promise<boolean>;
  setThinkingLevel(level: string): void;
}

const text = Type.String({ minLength: 1 });
const stageType = Type.Union(stages.map(stage => Type.Literal(stage)));

export default function zerodesign(pi: Api): void {
  pi.setLabel("zerodesign");
  const skillRoot = fileURLToPath(new URL("../../skills/zerodesign/", import.meta.url));
  const portable = portablePolicy(readFileSync(new URL("../../skills/zerodesign/SKILL.md", import.meta.url), "utf8"));
  let state: State | undefined;
  let ownerRequest: string | undefined;
  const servers = boardServers(() => shareFromEnvironment(process.env));
  const status = (ctx: Context) => ctx.ui.setStatus("zerodesign", state?.active
    ? `ZD ${state.mode}: ${state.pending ? `waiting for owner (${state.pending.gate?.id ?? state.pending.kind})` : state.stage}` : undefined);
  const persist = (next: State, ctx: Context) => {
    pi.appendEntry(stateType, next);
    state = next;
    status(ctx);
  };
  /** The checkpoint a rating board is bound to: the pending board's, else the one its receipt was saved under. */
  const ratingScope = (boardId: string) => state?.pending?.board?.ratingId === boardId
    ? state.pending.board.ratingScope ?? null
    : state?.ratings?.find(rating => rating.boardId === boardId)?.checkpoint ?? null;
  const serve = (local: LocalBoard, ctx: Context, checkpoint = local.rating ? ratingScope(local.id) : null) =>
    servers.show(local, {
      checkpoint,
      accepts: () => checkpoint !== null && state?.active === true && (state.pending?.board?.ratingScope === checkpoint ||
        state.ratings?.some(rating => rating.checkpoint === checkpoint) === true),
      onRating: receipt => {
        if (!state) throw new Error("No Zerodesign run is open.");
        const next = recordBoardRating(state, receipt);
        if (next !== state) persist(next, ctx);
      },
      // The comment is already saved beside the board; an inactive run leaves it there for the next session.
      onFeedback: item => {
        if (!state) return;
        const comment = { id: item.id, card: item.card, cardLabel: item.cardLabel, body: item.body,
          submittedAt: item.submittedAt, path: local.file, boardId: local.id };
        const next = recordCanvasFeedback(state, comment);
        if (next === state) return;
        persist(next, ctx);
        pi.sendMessage({
          customType: "zerodesign:canvas-feedback", display: true, details: comment,
          content: [
            `Owner canvas feedback on card ${comment.cardLabel} (${comment.card}) of ${comment.path}:`, comment.body, "",
            `Answer it on the board: node ${skillRoot}scripts/board-feedback.mjs reply ${comment.path} ${comment.id} <reply>. It is not a pick, rating or approval.`,
          ].join("\n"),
        }, { triggerTurn: true, deliverAs: "followUp" });
      },
    });
  const showRatings = (board: Board, ctx: Context, local = ratingBoard(board)) => {
    if (!board.ratingScope) throw new Error("The board is not bound to an OMP checkpoint.");
    if (local.saved) {
      if (local.saved.checkpoint !== board.ratingScope) throw new Error("That receipt belongs to another checkpoint.");
      const next = recordBoardRating(state!, local.saved);
      if (next !== state) persist(next, ctx);
    }
    return serve(local, ctx, board.ratingScope);
  };
  /** Serve every board this run showed again; the pending rating board is bound by showRatings. */
  const reopenCanvases = async (run: State, ctx: Context) => {
    const lines: string[] = [];
    for (const canvas of run.canvases ?? []) {
      if (canvas.boardId === run.pending?.board?.ratingId) continue;
      try {
        lines.push(`Canvas ${canvas.path}: ${await serve(canvasBoard(canvas.path), ctx)}`);
      } catch (error) {
        lines.push(`Canvas ${canvas.path}: unavailable (${(error as Error).message})`);
      }
    }
    return lines;
  };
  const route = async (next: State, ctx: Context) => {
    if (!next.active || next.stage === "done") return;
    const config = routeFor(next.stage, process.env);
    if (config.model) {
      const model = ctx.models.resolve(config.model);
      if (!model) throw new Error(`Zerodesign ${next.stage}: model ${config.model} is not available. Fix ZERODESIGN_MODEL or ZERODESIGN_MODELS.`);
      if (ctx.model?.provider !== model.provider || ctx.model?.id !== model.id) {
        if (!await pi.setModel(model)) throw new Error(`Zerodesign could not select ${config.model}.`);
      }
    }
    if (config.thinkingLevel) pi.setThinkingLevel(config.thinkingLevel);
  };
  for (const event of ["session_start", "session_switch", "session_branch", "session_tree", "session_compact"]) {
    pi.on(event, (_event, ctx) => {
      state = ctx.agent.kind === "main" ? restore(ctx.sessionManager.getBranch()) : undefined;
      if (event !== "session_compact") {
        ownerRequest = undefined;
        servers.close();
      }
      status(ctx);
    });
  }
  pi.on("session_stop", () => { ownerRequest = undefined; });
  pi.on("session_shutdown", () => { servers.close(); });
  // The owner's own typed words are the only source of a reply; the model never writes one.
  pi.on("input", (event: { text: string; source: string }, ctx) => {
    if (ctx.agent.kind !== "main" || event.source === "extension" || event.text.trim().startsWith("/")) return;
    ownerRequest = event.text;
    const next = captureReply(state, event.text, event.source, new Date().toISOString());
    if (next) persist(next, ctx);
  });
  const handler = async (args: string, ctx: Context) => {
    if (ctx.agent.kind !== "main") throw new Error("Zerodesign commands belong to the main session.");
    const command = args.trim();
    if (command === "status") {
      pi.sendMessage({ customType: "zerodesign:status", content: JSON.stringify(state ?? null, null, 2), display: true, details: state });
      return;
    }
    if (command === "off") {
      if (state) persist({ ...state, active: false }, ctx);
      servers.close();
      return;
    }
    if (/^real-user(?:\s|$)/.test(command)) {
      persist(ownerCommand(state, command), ctx);
      pi.sendMessage({ customType: "zerodesign:status", display: true, content: "Real-user evidence recorded.", details: state?.realUser });
      return;
    }
    const decision = /^(approve|revise|pick)(?:\s|$)/.test(command);
    const resume = command === "resume" || (!command && state?.active);
    const next = decision ? ownerCommand(state, command) : resume ? state : start(command);
    if (!next?.active) throw new Error("No active Zerodesign workflow to resume.");
    if (resume && next.pending) {
      const canvases = await reopenCanvases(next, ctx);
      const local = next.pending.board?.ratingId ? await showRatings(next.pending.board, ctx) : undefined;
      const text = state?.pending ? pendingSummary(state.pending) : ["The rating submission is saved."];
      if (local) text.push(`Local rating board: ${local}`);
      text.push(...canvases);
      const details = local ? { pending: state?.pending, ratingUrl: local, canvases } : { pending: next.pending, canvases };
      pi.sendMessage({ customType: "zerodesign:pending", display: true, details, content: text.join("\n") });
      return;
    }
    if (resume && next.stage === "done") {
      pi.sendMessage({ customType: "zerodesign:status", display: true, content: "Zerodesign workflow is complete.", details: next });
      return;
    }
    await route(next, ctx);
    if (!decision && !resume) servers.close();
    if (next !== state) persist(next, ctx);
    const canvases = resume ? await reopenCanvases(next, ctx) : [];
    if (canvases.length) {
      pi.sendMessage({ customType: "zerodesign:canvases", display: true, details: canvases, content: canvases.join("\n") });
    }
    // OMP owns command expansion. The queued user message is ordinary text.
    pi.sendUserMessage(`Zerodesign ${decision ? "owner decision recorded in checkpoint state" : "request"}. Resume stage ${next.stage}.\n\n${next.brief}`);
  };
  for (const name of ["zd", "zerodesign"]) {
    pi.registerCommand(name, {
      description: "Designer-workflow frontend design: [plan|review|implement] [--full|--short] <brief>; approve, revise, pick, real-user, resume, status, off",
      handler,
    });
  }
  pi.registerTool({
    name: "zerodesign_checkpoint",
    label: "Zerodesign checkpoint",
    description: `Track a Zerodesign frontend design run. For an owner request to use Zerodesign through ordinary chat, read ${skillRoot}SKILL.md and call start before doing stage work. Do not start for questions about the skill or edits to the skill itself. Start uses the owner's current input as the brief and returns an existing unfinished run without replacing it. The extension also records owner replies; never supply them yourself.`,
    loadMode: "essential",
    parameters: Type.Object({
      action: Type.Union(["status", "start", "scope", "ask", "board", "gate", "resolve", "qa_round", "complete", "canvas"].map(action => Type.Literal(action))),
      mode: Type.Optional(Type.Union([Type.Literal("plan"), Type.Literal("review"), Type.Literal("implement")])),
      depth: Type.Optional(Type.Union([Type.Literal("full"), Type.Literal("short")])),
      stage: Type.Optional(stageType),
      evidence: Type.Optional(Type.Array(text, { minItems: 1 })),
      question: Type.Optional(Type.Object({ text }, { additionalProperties: false })),
      board: Type.Optional(Type.Object({
        artifact: Type.Array(text, { minItems: 1 }),
        options: Type.Array(Type.Object({ id: text, label: text }, { additionalProperties: false }),
          { minItems: boardOptionLimits.min, maxItems: boardOptionLimits.referenceMax }),
        recommended: text, question: text,
        ratingDirectory: Type.Optional(Type.String({ description: "Absolute output directory of the first board generated with --ratings." })),
      }, { additionalProperties: false })),
      gate: Type.Optional(Type.Object({
        id: Type.Union(gateIds.map(id => Type.Literal(id))),
        artifact: Type.Array(text, { minItems: 1 }),
        reason: text,
        lookAt: Type.Array(text, { minItems: 1, maxItems: 5 }),
        question: text,
      }, { additionalProperties: false })),
      resolution: Type.Optional(Type.Object({
        outcome: Type.Union([Type.Literal("answered"), Type.Literal("picked"), Type.Literal("approved"), Type.Literal("revise"), Type.Literal("follow_up")]),
        extraction: text,
        quote: Type.Optional(text),
        followUp: Type.Optional(text),
        picks: Type.Optional(Type.Array(text, { minItems: 1, uniqueItems: true })),
      }, { additionalProperties: false })),
      canvas: Type.Optional(Type.Object({
        path: Type.String({ minLength: 1, description: "Absolute path of a generated board HTML file or its directory." }),
      }, { additionalProperties: false })),
      qaRound: Type.Optional(Type.Object({
        round: Type.Integer({ minimum: 0, maximum: 3 }),
        method: Type.Union([Type.Literal("remorsearch"), Type.Literal("fallback")]),
        reviewer: Type.Union([Type.Literal("independent"), Type.Literal("self")]),
        report: text,
        openFindings: Type.Array(text),
      }, { additionalProperties: false })),
    }, { additionalProperties: false }),
    async execute(_id, params, _signal, _update, ctx) {
      if (ctx.agent.kind !== "main") throw new Error("Only the main session may checkpoint its workflow.");
      let ratingUrl: string | undefined;
      let canvasUrl: string | undefined;
      if (params.action === "start") {
        if (!state?.active || state.stage === "done") {
          if (!ownerRequest?.trim()) throw new Error("Start needs the owner's current chat request. Send one or use /zd <brief>.");
          const next = start(ownerRequest);
          await route(next, ctx);
          servers.close();
          persist(next, ctx);
        }
      } else if (params.action !== "status") {
        let next: State;
        switch (params.action) {
          case "scope": next = scope(state, { mode: params.mode, depth: params.depth }); break;
          case "ask": next = ask(state, params.question); break;
          case "board": {
            const board = params.board;
            if (!board?.ratingDirectory) {
              next = openBoard(state, board);
              break;
            }
            const local = ratingBoard(board);
            if (local.saved) {
              throw new Error("This board was already submitted. Generate a new board in a fresh run directory.");
            }
            const rated = { ...board, ratingId: local.id, ratingScope: randomUUID() };
            next = registerCanvas(openBoard(state, rated), { path: local.file, boardId: local.id });
            ratingUrl = await showRatings(rated, ctx, local);
            break;
          }
          case "canvas": {
            const local = canvasBoard(params.canvas?.path);
            next = registerCanvas(state, { path: local.file, boardId: local.id });
            canvasUrl = await serve(local, ctx);
            break;
          }
          case "gate": next = openGate(state, params.gate); break;
          case "resolve": next = resolve(state, params.resolution); break;
          case "qa_round": next = recordQaRound(state, params.qaRound); break;
          case "complete": next = complete(state, params.stage, params.evidence); break;
        }
        if (state?.stage !== next.stage) await route(next, ctx);
        persist(next, ctx);
      }
      const result = state ? { ...state, ...(ratingUrl && { ratingUrl }), ...(canvasUrl && { canvasUrl }) } : null;
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  });
  pi.on("before_agent_start", async (event, ctx) => {
    // Child roles/assignments remain host-owned. Never activate parent routing in a child.
    const blocks = event.systemPrompt.filter((block: string) => !/^<omp-zerodesign-policy>/.test(block));
    if (ctx.agent.kind !== "main" || !state?.active) {
      return blocks.length === event.systemPrompt.length ? undefined : { systemPrompt: blocks };
    }
    await route(state, ctx);
    blocks.push(policy(state, skillRoot, portable, process.env));
    return { systemPrompt: blocks };
  });
  pi.on("before_provider_request", (event, ctx) => {
    if (ctx.agent.kind !== "main" || !ctx.model) return;
    return refreshPayload(event.payload, ctx.model.api, state?.active ? policy(state, skillRoot, portable, process.env) : "");
  });
}
