import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { Type } from "@sinclair/typebox";
import { refreshPayload } from "./payload";
import { readFeedback, shareFromEnvironment, type LocalBoard } from "../../skills/zerodesign/scripts/board-serve.mjs";
import { boardServers, canvasBoard, ratingBoard } from "./canvas";
import {
  adoptRunLog, ask, boardOptionLimits, captureReply, complete, gateIds, loadMirror, openGate, openBoard, ownerCommand, pendingSummary,
  policy, portablePolicy, recordBoardRating, recordCanvasFeedback, recordQaRound, registerCanvas, resolve, restore, routeFor, runFiles,
  scope, stages, start, stateType, type Board, type Gate, type QaRound, type Resolution, type Scope, type Stage, type State,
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
    // The mirror lets /zd resume <run folder> continue this run from any session or host.
    if (next.runDir) writeFileSync(join(next.runDir, runFiles.mirror), `${JSON.stringify(next, null, 2)}\n`);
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
  /**
   * Serve every board this run showed again; the pending rating board is bound by showRatings.
   * Comments saved while no session ran this workflow are recorded now and listed if still unanswered.
   */
  const reopenCanvases = async (run: State, ctx: Context) => {
    const lines: string[] = [];
    for (const canvas of run.canvases ?? []) {
      try {
        const local = canvasBoard(canvas.path);
        if (canvas.boardId !== run.pending?.board?.ratingId) lines.push(`Canvas ${canvas.path}: ${await serve(local, ctx)}`);
        for (const item of readFeedback(local)) {
          if (item.reply || state?.canvasFeedback?.some(known => known.id === item.id)) continue;
          persist(recordCanvasFeedback(state!, { id: item.id, card: item.card, cardLabel: item.cardLabel, body: item.body,
            submittedAt: item.submittedAt, path: local.file, boardId: local.id }), ctx);
          lines.push(`Unanswered comment ${item.id} on card ${item.cardLabel} (${item.card}) of ${local.file}: ${item.body}`);
        }
      } catch (error) {
        lines.push(`Canvas ${canvas.path}: unavailable (${(error as Error).message})`);
      }
    }
    return lines;
  };
  /** A run folder the owner named: its mirrored state, else the decisions.md log of a run kept only in files. */
  const openRunFolder = (path: string) => {
    const runDir = resolvePath(path.replace(/^~(?=\/|$)/, homedir()));
    if (!statSync(runDir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`No run folder at ${runDir}.`);
    const read = (name: string) => existsSync(join(runDir, name)) ? readFileSync(join(runDir, name), "utf8") : undefined;
    const mirror = read(runFiles.mirror);
    if (mirror !== undefined) return { run: loadMirror(runDir, JSON.parse(mirror)), source: runFiles.mirror };
    const decisions = read(runFiles.log);
    if (decisions === undefined) throw new Error(`${runDir} has neither ${runFiles.mirror} nor ${runFiles.log}.`);
    return { run: adoptRunLog(runDir, { decisions, progress: read(runFiles.progress), brief: read(runFiles.brief) }), source: runFiles.log };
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
    const folder = /^resume\s+(.+)$/.exec(command)?.[1];
    const opened = folder ? openRunFolder(folder) : undefined;
    if (opened && state?.active && state.stage !== "done" && state.runDir !== opened.run.runDir) {
      throw new Error(`Another Zerodesign run is open in this session${state.runDir ? ` (${state.runDir})` : ""}; /zd off first.`);
    }
    const resume = command === "resume" || !!opened || (!command && state?.active);
    const next = decision ? ownerCommand(state, command) : opened ? opened.run : resume ? state : start(command);
    if (opened && next?.active) persist(next, ctx);
    if (!next?.active) throw new Error(opened ? `The run in ${opened.run.runDir} is complete.` : "No active Zerodesign workflow to resume.");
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
    const origin = opened?.source === runFiles.log
      ? ` Adopted from ${join(next.runDir!, runFiles.log)}: approvals ${next.decisions.map(item => item.id).join(", ") || "none"} imported from its gate log; read ${runFiles.progress} and ${runFiles.log} for open gates, revisions and picks, and reopen the current gate before asking for approval.`
      : opened ? ` Resumed from ${join(next.runDir!, runFiles.mirror)}.` : "";
    pi.sendUserMessage(`Zerodesign ${decision ? "owner decision recorded in checkpoint state" : "request"}. Resume stage ${next.stage}.${origin}\n\n${next.brief}`);
  };
  for (const name of ["zd", "zerodesign"]) {
    pi.registerCommand(name, {
      description: "Designer-workflow frontend design: [plan|review|implement] [--full|--short] <brief>; approve, revise, pick, real-user, resume [run folder], status, off",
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
      runDir: Type.Optional(Type.String({ minLength: 1, description: "With scope: the absolute private run folder; state is mirrored there." })),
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
          case "scope":
            if (params.runDir !== undefined && !statSync(params.runDir, { throwIfNoEntry: false })?.isDirectory()) {
              throw new Error(`Create the run folder first: ${params.runDir}`);
            }
            next = scope(state, { mode: params.mode, depth: params.depth, runDir: params.runDir });
            break;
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
