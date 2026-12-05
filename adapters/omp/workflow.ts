import { isAbsolute, join, normalize } from "node:path";

export const stateType = "zerodesign:state";
export const stages = ["brief", "taste", "direction", "system", "page", "polish"] as const;
export type Stage = typeof stages[number];
export type Mode = "implement" | "plan" | "review";
export type Depth = "full" | "short";
const shortCore: readonly Stage[] = ["brief", "page", "polish"];
const planSequence: readonly Stage[] = ["brief", "taste", "direction", "system"];
export const gateIds = stages;
export const boardOptionLimits = { min: 2, regularMax: 9, referenceMax: 20 } as const;
export type GateId = typeof gateIds[number];
const prompts: Record<Stage, string> = {
  brief: "01-brief.md", taste: "02-taste.md", direction: "03-direction.md",
  system: "04-system.md", page: "05-page.md", polish: "06-polish.md",
};
/** The original question plus at most three ladder or follow-up questions per pending item. */
export const maxExchanges = 4;

export interface Gate { id: GateId; artifact: string[]; reason: string; lookAt: string[]; question: string }
export interface Board {
  artifact: string[];
  options: Array<{ id: string; label: string }>;
  recommended: string;
  question: string;
  ratingDirectory?: string;
  ratingId?: string;
  ratingScope?: string;
}
export interface BoardPick { stage: Stage; board: Board; exchanges: Exchange[]; picks: string[]; quote: string; extraction: string; by: "owner-reply" | "owner-command" }
export interface RatingReceipt {
  readonly version: 1;
  readonly boardId: string;
  readonly checkpoint: string | null;
  readonly submittedAt: string;
  readonly ratings: Readonly<Record<string, number>>;
}
export interface BoardRating extends RatingReceipt { readonly board: Board }
/** A generated review-canvas board served to the owner in this run. */
export interface CanvasBoard { readonly path: string; readonly boardId: string }
/** One owner comment on one card, as validated and saved by the local board server. */
export interface CanvasFeedbackItem {
  readonly id: string;
  readonly card: string;
  readonly cardLabel: string;
  readonly body: string;
  readonly submittedAt: string;
}
export interface CanvasFeedback extends CanvasFeedbackItem, CanvasBoard {}
export interface Reply { text: string; at: string; source: string }
export interface Exchange { question: string; replies: Reply[]; extraction?: string }
export interface Pending { kind: "gate" | "question" | "board"; stage: Stage; gate?: Gate; board?: Board; exchanges: Exchange[] }
export interface Answer { stage: Stage; exchanges: Exchange[] }
/** "run-log": imported by the owner's /zd resume from a run folder's decisions.md gate log, not seen in this host. */
export interface Decision { id: GateId; gate: Gate; exchanges: Exchange[]; quote: string; by: "owner-reply" | "owner-command" | "run-log" }
export interface Feedback { id: GateId; gate: Gate; exchanges: Exchange[]; extraction: string; by: "owner-reply" | "owner-command" }
export interface Resolution { outcome: "answered" | "picked" | "approved" | "revise" | "follow_up"; extraction: string; quote?: string; followUp?: string; picks?: string[] }
export interface Scope { mode?: Mode; depth?: Depth; runDir?: string }
export interface QaRound { round: number; method: "remorsearch" | "fallback"; reviewer: "independent" | "self"; report: string; openFindings: string[] }
export interface State {
  version: 4;
  active: boolean;
  mode: Mode;
  modeLocked: boolean;
  depth?: Depth;
  depthLocked: boolean;
  brief: string;
  /** Absolute private run folder; the extension mirrors this state into it as zerodesign-state.json. */
  runDir?: string;
  stage: Stage | "done";
  checkpoints: Array<{ stage: Stage; evidence: string[] }>;
  pending?: Pending;
  answers: Answer[];
  picks: BoardPick[];
  ratings?: BoardRating[];
  canvases?: CanvasBoard[];
  canvasFeedback?: CanvasFeedback[];
  decisions: Decision[];
  feedback: Feedback[];
  qaRounds: QaRound[];
  realUser: Array<{ note: string; at: string }>;
}
/** Unset fields leave the session's own model and thinking level untouched. */
export interface Route { model?: string; thinkingLevel?: string }
export type Environment = Record<string, string | undefined>;

export function routeFor(stage: Stage, env: Environment): Route {
  const overrides = JSON.parse(env.ZERODESIGN_MODELS || "{}");
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new Error("ZERODESIGN_MODELS must be a JSON object keyed by workflow stage.");
  }
  for (const key of Object.keys(overrides)) {
    if (!stages.includes(key as Stage)) throw new Error(`Unknown Zerodesign stage: ${key}`);
  }
  const entry = overrides[stage];
  const model = (typeof entry === "string" ? entry : entry?.model)
    ?? env.ZERODESIGN_MODEL;
  const thinkingLevel = (typeof entry === "object" ? entry?.thinkingLevel : undefined)
    ?? env.ZERODESIGN_THINKING_LEVEL;
  if (model !== undefined && (typeof model !== "string" || !model.trim())) throw new Error(`Invalid ${stage} model.`);
  if (thinkingLevel !== undefined && !["off", "minimal", "low", "medium", "high", "xhigh"].includes(thinkingLevel)) {
    throw new Error(`Invalid ${stage} thinkingLevel: ${thinkingLevel}`);
  }
  return { model, thinkingLevel };
}

export function sequence(state: Pick<State, "mode" | "depth">): Stage[] {
  if (state.mode === "plan") return [...planSequence];
  if (state.mode === "review") return ["polish"];
  return [...(state.depth === "short" ? shortCore : stages)];
}

const usage = "Usage: /zd [plan|review|implement] [--full|--short] <brief>, /zd resume, /zd status, /zd off";

export function start(brief: string): State {
  let text = brief.trim();
  const reviewAndFix = /^review\s+and\s+(?:fix|implement)\b/i.test(text)
    || /^(?:리뷰|검토)\s*(?:후|하고)\s*(?:수정|구현)/.test(text);
  const prefix = reviewAndFix ? null : /^(plan(?:\s+only)?|review|implement|계획(?:만)?|리뷰|검토|구현)(?:\s*[:：]\s*|\s+|$)/i.exec(text);
  const cue = prefix?.[1] ?? "";
  const mode: Mode = /^(plan|계획)/i.test(cue) ? "plan"
    : /^(review|리뷰|검토)/i.test(cue) ? "review" : "implement";
  if (prefix) text = text.slice(prefix[0].length).trim();
  let depth: Depth | undefined;
  for (let flag = /^--([a-z-]+)(?:\s+|$)/.exec(text); flag; flag = /^--([a-z-]+)(?:\s+|$)/.exec(text)) {
    if (flag[1] === "full" || flag[1] === "short") {
      if (depth && depth !== flag[1]) throw new Error("Choose --full or --short, not both.");
      depth = flag[1];
    } else throw new Error(`Unknown flag --${flag[1]}. ${usage}`);
    text = text.slice(flag[0].length).trim();
  }
  if (!text) throw new Error(usage);
  if (depth && mode !== "implement") throw new Error("--full and --short apply to implementation only.");
  return {
    version: 4, active: true, mode, modeLocked: !!prefix || reviewAndFix, depth, depthLocked: !!depth,
    brief: text, stage: mode === "review" ? "polish" : "brief",
    checkpoints: [], answers: [], picks: [], decisions: [], feedback: [], qaRounds: [], realUser: [],
  };
}

function unfinished(state: State | undefined): asserts state is State {
  if (!state?.active || state.stage === "done") throw new Error("No active unfinished Zerodesign workflow.");
}

const nonblank = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const evidenceList = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every(nonblank);
const approved = (state: State, id: GateId) => state.decisions.some(decision => decision.id === id);
const squash = (value: string) => value.replace(/\s+/g, " ").trim();

export function scope(state: State | undefined, request: Scope | undefined): State {
  unfinished(state);
  if (!request || (request.mode === undefined && request.depth === undefined && request.runDir === undefined)) {
    throw new Error("Scope needs a mode, a depth or the run folder.");
  }
  let next = state;
  if (request.runDir !== undefined) {
    if (!nonblank(request.runDir) || !isAbsolute(request.runDir)) throw new Error("The run folder is an absolute path.");
    const runDir = normalize(request.runDir).replace(/(.)\/+$/, "$1");
    if (next.runDir && next.runDir !== runDir) throw new Error(`This run already lives in ${next.runDir}.`);
    next = { ...next, runDir };
  }
  if (request.mode !== undefined) {
    if (next.modeLocked) throw new Error("The workflow mode is already selected.");
    if (!["implement", "plan", "review"].includes(request.mode)) throw new Error("Select plan, review, or implement.");
    next = { ...next, mode: request.mode, modeLocked: true, stage: request.mode === "review" ? "polish" : "brief" };
  }
  if (request.depth !== undefined) {
    if (next.mode !== "implement") throw new Error("Depth applies to implementation; plan and review have fixed sequences.");
    if (next.stage !== "brief") throw new Error("State the depth during brief, before the brief is checkpointed.");
    if (next.depthLocked && request.depth !== undefined && request.depth !== next.depth) {
      throw new Error(`The owner started this run with --${next.depth}.`);
    }
    const depth = request.depth ?? next.depth;
    if (depth !== "full" && depth !== "short") throw new Error("Depth is full or short.");
    next = { ...next, depth };
  }
  return next;
}

const closedEnglish = /^\s*(?:is|are|am|was|were|do|does|did|can|could|should|would|will|shall|may|have|has|had)\b/i;
const closedKorean = /(?:괜찮(?:나요|아요|습니까|을까요|은가요|죠)|맞(?:나요|아요|습니까|죠|을까요)|(?:할|갈|될|볼|드릴|해도\s*될)까요|좋(?:나요|아요|을까요|습니까))\s*[?？]?\s*$/;
const menu = /(?:^|\s)(?:\(?[1-9][.)]\s|[1-9]번|option\s+[1-9]|pick\s+(?:one|\d)|choose\s+(?:one|between)|yes\s+or\s+no|하나를?\s*고르)/i;

/** Rejects the question shapes the workflow forbids; it cannot prove a question is a good one. */
export function openQuestion(question: unknown): string {
  if (!nonblank(question)) throw new Error("Ask one open question.");
  const text = question.trim();
  if (closedEnglish.test(text) || closedKorean.test(text)) {
    throw new Error("Ask an open question the owner answers by describing (who, where, what), not yes/no.");
  }
  if (menu.test(text)) throw new Error("Do not offer numbered options or a choice; make the call and ask an open question about it.");
  return text;
}

export function ask(state: State | undefined, question: { text?: unknown } | undefined): State {
  unfinished(state);
  if (state.pending) throw new Error(`Owner reply pending for the open ${state.pending.kind}.`);
  const text = openQuestion(question?.text);
  return { ...state, pending: { kind: "question", stage: state.stage as Stage, exchanges: [{ question: text, replies: [] }] } };
}

export function openBoard(state: State | undefined, board: Board | undefined): State {
  unfinished(state);
  if (state.pending) throw new Error(`Owner reply pending for the open ${state.pending.kind}.`);
  const { min, regularMax, referenceMax } = boardOptionLimits;
  const firstTasteBoard = state.stage === "taste" && !state.ratings?.length && !state.picks.some(pick => pick.stage === "taste");
  const max = firstTasteBoard ? referenceMax : regularMax;
  if (!board || !evidenceList(board.artifact) || !Array.isArray(board.options)
    || board.options.length < min || board.options.length > max
    || board.options.some(option => !option || !nonblank(option.id) || option.id !== option.id.trim() || !nonblank(option.label))
    || new Set(board.options.map(option => option.id)).size !== board.options.length
    || !board.options.some(option => option.id === board.recommended) || !nonblank(board.question)) {
    throw new Error(`A board needs artifacts, ${min}–${max} distinct option IDs and labels, a recommended option ID, and a question.`);
  }
  if (board.ratingId && !firstTasteBoard) throw new Error("Only the first taste board collects ratings.");
  return { ...state, pending: { kind: "board", stage: state.stage as Stage, board,
    exchanges: [{ question: board.question.trim(), replies: [] }] } };
}

/** Only called with a receipt validated by the local board server. */
export function recordBoardRating(state: State, receipt: RatingReceipt): State {
  if (state.ratings?.some(rating => rating.boardId === receipt.boardId)) return state;
  const board = state.active && state.pending?.kind === "board" ? state.pending.board : undefined;
  if (!board || board.ratingId !== receipt.boardId || board.ratingScope !== receipt.checkpoint) {
    throw new Error("That rating board is no longer open.");
  }
  return { ...state, pending: undefined, ratings: [...(state.ratings ?? []), { ...receipt, board }] };
}

/** Remembers a served board so a resume can serve it again; a re-render at the same path keeps its entry. */
export function registerCanvas(state: State | undefined, canvas: CanvasBoard): State {
  unfinished(state);
  const canvases = state.canvases ?? [];
  if (canvases.some(entry => entry.path === canvas.path && entry.boardId === canvas.boardId)) return state;
  return { ...state, canvases: [...canvases.filter(entry => entry.path !== canvas.path), canvas] };
}

/** Only called with feedback saved by the local board server. It never resolves a pending item. */
export function recordCanvasFeedback(state: State, feedback: CanvasFeedback): State {
  if (!state.active || state.canvasFeedback?.some(item => item.id === feedback.id)) return state;
  return { ...state, canvasFeedback: [...(state.canvasFeedback ?? []), feedback] };
}

function gatedStage(state: State, stage: Stage): boolean {
  if (!(gateIds as readonly string[]).includes(stage)) return false;
  return !(state.mode === "plan" && stage === "system");
}

export function openGate(state: State | undefined, gate: Gate | undefined): State {
  unfinished(state);
  if (state.pending) throw new Error(`Owner reply pending for the open ${state.pending.kind}.`);
  if (!gate || !gateIds.includes(gate.id) || !evidenceList(gate.artifact) || !nonblank(gate.reason)
    || !evidenceList(gate.lookAt) || gate.lookAt.length > 5) {
    throw new Error("A gate needs its ID, the artifact links, a one-line reason tied to the brief, and 1–5 things to look at.");
  }
  const stage = state.stage as Stage;
  const allowed = gate.id === stage && gatedStage(state, stage);
  if (!allowed) throw new Error(`Current gate: ${gatedStage(state, stage) ? stage : "none"}.`);
  if (approved(state, gate.id)) throw new Error(`The owner already approved ${gate.id}.`);
  if (!nonblank(gate.question)) throw new Error("A gate needs a question.");
  const question = gate.question.trim();
  const recorded: Gate = { id: gate.id, artifact: gate.artifact.map(squash), reason: gate.reason.trim(), lookAt: gate.lookAt.map(squash), question };
  return { ...state, pending: { kind: "gate", stage, gate: recorded, exchanges: [{ question, replies: [] }] } };
}

/** Called only by the extension's input hook with the owner's own typed text, never by the model. */
export function captureReply(state: State | undefined, text: string, source: string, at: string): State | undefined {
  if (!state?.active || !state.pending || !nonblank(text)) return undefined;
  const exchanges = state.pending.exchanges;
  const last = exchanges[exchanges.length - 1];
  const replies = [...last.replies, { text: text.trim(), at, source }];
  return { ...state, pending: { ...state.pending, exchanges: [...exchanges.slice(0, -1), { ...last, replies }] } };
}

export function resolve(state: State | undefined, resolution: Resolution | undefined): State {
  unfinished(state);
  const pending = state.pending;
  if (!pending) throw new Error("Nothing is waiting for an owner reply.");
  const exchanges = pending.exchanges;
  const last = exchanges[exchanges.length - 1];
  if (!last.replies.length) throw new Error("No owner reply has arrived; wait for the owner's own words.");
  if (!resolution || !nonblank(resolution.extraction)) {
    throw new Error("Record the extraction: what the reply means as an observable requirement or element → user effect → expected state.");
  }
  const extraction = resolution.extraction.trim();
  const closed = [...exchanges.slice(0, -1), { ...last, extraction }];
  switch (resolution.outcome) {
    case "follow_up": {
      if (exchanges.length >= maxExchanges) {
        throw new Error("Three follow-ups have been asked; restate what you extracted and resolve with the best reading.");
      }
      if (!nonblank(resolution.followUp)) throw new Error("A follow-up needs a question.");
      const question = pending.kind === "question" ? openQuestion(resolution.followUp) : resolution.followUp.trim();
      return { ...state, pending: { ...pending, exchanges: [...closed, { question, replies: [] }] } };
    }
    case "answered":
      if (pending.kind !== "question") throw new Error("Only a question resolves as answered.");
      return { ...state, pending: undefined, answers: [...state.answers, { stage: pending.stage, exchanges: closed }] };
    case "picked": {
      if (pending.kind !== "board" || !pending.board) throw new Error("Only a board resolves as picked.");
      if (!evidenceList(resolution.picks) || new Set(resolution.picks).size !== resolution.picks.length
        || resolution.picks.some(id => !pending.board!.options.some(option => option.id === id))) {
        throw new Error("Picks must be a non-empty subset of the board's option IDs.");
      }
      const quote = nonblank(resolution.quote) ? squash(resolution.quote) : "";
      if (!quote || !exchanges.flatMap(exchange => exchange.replies).some(reply => squash(reply.text).includes(quote))) {
        throw new Error("A pick needs a verbatim quote from the owner's reply.");
      }
      return { ...state, pending: undefined, picks: [...state.picks, { stage: pending.stage, board: pending.board,
        exchanges: closed, picks: resolution.picks, quote, extraction, by: "owner-reply" }] };
    }
    case "approved": {
      if (pending.kind !== "gate" || !pending.gate) throw new Error("Only a gate can be approved.");
      const quote = nonblank(resolution.quote) ? squash(resolution.quote) : "";
      const said = exchanges.flatMap(exchange => exchange.replies).some(reply => squash(reply.text).includes(quote));
      if (quote.length < 2 || !said) {
        throw new Error("Approval needs a verbatim quote from the owner's reply that tells you to go ahead.");
      }
      return { ...state, pending: undefined, decisions: [...state.decisions, { id: pending.gate.id, gate: pending.gate, exchanges: closed, quote, by: "owner-reply" }] };
    }
    case "revise":
      if (pending.kind !== "gate" || !pending.gate) throw new Error("A question resolves as answered or follow_up.");
      return { ...state, pending: undefined, feedback: [...state.feedback, { id: pending.gate.id, gate: pending.gate, exchanges: closed, extraction, by: "owner-reply" }] };
    default:
      throw new Error("Outcome is answered, picked, approved, revise or follow_up.");
  }
}

// Called only by the native command handler, never by the model's checkpoint tool.
export function ownerCommand(state: State | undefined, command: string): State {
  const [verb, ...args] = command.trim().split(/\s+/);
  if (verb === "real-user") {
    if (!state) throw new Error("No Zerodesign workflow to record real-user evidence for.");
    const note = args.join(" ").trim();
    if (!note) throw new Error("Usage: /zd real-user <what real users did and what happened>");
    return { ...state, realUser: [...state.realUser, { note, at: new Date().toISOString() }] };
  }
  unfinished(state);
  const pending = state.pending;
  if (verb === "pick") {
    if (pending?.kind !== "board") throw new Error("No board is open.");
    const quote = `pick ${args.join(" ")}`;
    const replied = captureReply(state, quote, "owner-command", new Date().toISOString())!;
    const next = resolve(replied, { outcome: "picked", picks: args, quote, extraction: `Owner selected ${args.join(", ")}.` });
    return { ...next, picks: next.picks.map((pick, index) => index === next.picks.length - 1 ? { ...pick, by: "owner-command" } : pick) };
  }
  const gate = pending?.kind === "gate" ? pending.gate : undefined;
  if (!pending || !gate) throw new Error("No gate is open.");
  const [id, ...words] = args;
  if (id !== gate.id || (verb !== "approve" && verb !== "revise")) {
    throw new Error(`Gate ${gate.id} is open; reply in your own words, or use /zd approve ${gate.id} or /zd revise ${gate.id} <feedback>.`);
  }
  if (verb === "approve") {
    const quote = words.join(" ").trim() || "approve";
    return { ...state, pending: undefined, decisions: [...state.decisions, { id: gate.id, gate, exchanges: pending.exchanges, quote, by: "owner-command" }] };
  }
  const note = words.join(" ").trim();
  if (!note) throw new Error(`Usage: /zd revise ${gate.id} <feedback>`);
  return { ...state, pending: undefined, feedback: [...state.feedback, { id: gate.id, gate, exchanges: pending.exchanges, extraction: note, by: "owner-command" }] };
}

export function recordQaRound(state: State | undefined, entry: QaRound | undefined): State {
  unfinished(state);
  if (state.stage !== "polish") throw new Error("QA rounds belong to the polish stage.");
  const round = state.qaRounds.length;
  if (round > 3) throw new Error("Review is limited to a baseline and three fix/replay rounds.");
  if (round > 0 && state.mode === "review") throw new Error("Read-only review records the baseline only.");
  if (entry?.round !== round || !["remorsearch", "fallback"].includes(entry.method)
    || !["independent", "self"].includes(entry.reviewer) || !nonblank(entry.report)
    || !Array.isArray(entry.openFindings) || !entry.openFindings.every(nonblank)) {
    throw new Error(`Record review round ${round} with method, reviewer, report and open finding IDs.`);
  }
  return { ...state, qaRounds: [...state.qaRounds, entry] };
}

export function complete(state: State | undefined, stage: Stage | undefined, evidence: string[] | undefined): State {
  unfinished(state);
  if (state.stage !== stage) throw new Error(`Current stage is ${state.stage}; checkpoint that stage, not ${stage}.`);
  if (!evidenceList(evidence)) {
    throw new Error("Checkpoint evidence must contain concrete artifact paths, observations, or verification results.");
  }
  if (state.pending) throw new Error(`Owner reply pending for the open ${state.pending.kind}.`);
  if (stage === "brief" && state.mode === "implement" && !state.depth) {
    throw new Error("State the depth with action=\"scope\" (full or short, no optional stages) before completing brief.");
  }
  if (gatedStage(state, stage) && !approved(state, stage as GateId)) {
    throw new Error(`Checkpoint requires the owner's approval of the ${stage} gate.`);
  }
  if (stage === "polish" && !state.qaRounds.length) throw new Error("Record the review baseline before completion.");
  const order = sequence(state);
  return {
    ...state,
    modeLocked: true,
    depthLocked: state.depthLocked || stage === "brief",
    stage: order[order.indexOf(stage) + 1] ?? "done",
    checkpoints: [...state.checkpoints, { stage, evidence: evidence.map(item => item.trim()) }],
  };
}

function valid(value: unknown): value is State {
  const candidate = value as State | undefined;
  return candidate?.version === 4 && typeof candidate.active === "boolean"
    && ["implement", "plan", "review"].includes(candidate.mode)
    && typeof candidate.modeLocked === "boolean" && typeof candidate.depthLocked === "boolean"
    && (candidate.depth === undefined || candidate.depth === "full" || candidate.depth === "short")
    && (stages.includes(candidate.stage as Stage) || candidate.stage === "done")
    && typeof candidate.brief === "string"
    && (candidate.runDir === undefined || (typeof candidate.runDir === "string" && isAbsolute(candidate.runDir)))
    && [candidate.picks, candidate.checkpoints, candidate.answers, candidate.decisions, candidate.feedback,
      candidate.qaRounds, candidate.realUser].every(Array.isArray);
}

export function restore(branch: Array<{ type: string; customType?: string; data?: unknown }>): State | undefined {
  let state: State | undefined;
  for (const entry of branch) {
    if (entry.type === "custom" && entry.customType === stateType && valid(entry.data)) state = entry.data;
  }
  return state;
}

/** File names a run folder holds for resuming in any session or host. */
export const runFiles = { mirror: "zerodesign-state.json", log: "decisions.md", progress: "progress.md", brief: "brief.md" } as const;

/** A state mirrored into its run folder; the owner's explicit resume reopens a run he had turned off. */
export function loadMirror(runDir: string, data: unknown): State {
  if (!valid(data)) throw new Error(`${join(runDir, runFiles.mirror)} is not a Zerodesign version 4 state.`);
  return { ...data, runDir, active: data.stage !== "done" };
}

/**
 * Adopts a run kept only in files (another host, or before the run was tracked): mode and depth from
 * progress.md, approvals from the decisions.md gate log. Only rows whose outcome is approved and whose
 * reply holds a verbatim quote count; each becomes a "run-log" decision. Revisions, picks and answers stay
 * in the files. The first stage without an imported approval becomes the current stage, with nothing pending.
 */
export function adoptRunLog(runDir: string, files: { decisions: string; progress?: string; brief?: string }): State {
  const progress = files.progress ?? "";
  const mode = /\bmode\s*[:=]?\s*`?(implement|plan|review)\b/i.exec(progress)?.[1]?.toLowerCase() as Mode | undefined;
  const depth = /\bdepth\s*[:=]?\s*`?(full|short)\b/i.exec(progress)?.[1]?.toLowerCase() as Depth | undefined;
  if (!mode || (mode === "implement" && !depth)) {
    throw new Error(`${join(runDir, runFiles.progress)} must state the mode (implement, plan, review) and, for implement, the depth (full, short).`);
  }
  const section = /^##\s+Gate log\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(files.decisions)?.[1];
  if (section === undefined) throw new Error(`${join(runDir, runFiles.log)} has no "## Gate log" section.`);
  const decisions: Decision[] = [];
  for (const row of section.split("\n").filter(line => line.trim().startsWith("|")).slice(2)) {
    const [id, opened = "", artifact = "", reason = "", said = "", outcome = ""] = row.trim().replace(/^\||\|$/g, "")
      .split("|").map(cell => cell.trim().replace(/^`|`$/g, ""));
    if (!(gateIds as readonly string[]).includes(id) || !/^approved\b/i.test(outcome)) continue;
    const quote = squash(/["“]([^"”]+)["”]/.exec(said)?.[1] ?? said);
    if (quote.length < 2) throw new Error(`The gate log approves ${id} without the owner's verbatim reply.`);
    if (decisions.some(decision => decision.id === id)) continue;
    const gate: Gate = { id: id as GateId, artifact: [artifact || "(not recorded)"], reason, lookAt: [], question: "" };
    decisions.push({ id: id as GateId, gate, quote, by: "run-log",
      exchanges: [{ question: "", replies: [{ text: said, at: opened, source: "run-log" }] }] });
  }
  const title = /^#\s+(.+)$/m.exec(files.brief ?? "")?.[1]?.trim();
  let state: State = {
    version: 4, active: true, mode, modeLocked: true, depth: mode === "implement" ? depth : undefined, depthLocked: true,
    brief: `Adopted run folder ${runDir}${title ? `: ${title}` : ""}`, runDir, stage: "done",
    checkpoints: [], answers: [], picks: [], decisions, feedback: [], qaRounds: [], realUser: [],
  };
  for (const stage of sequence(state)) {
    const decision = decisions.find(item => item.id === stage);
    if (!gatedStage(state, stage) || !decision) {
      state = { ...state, stage };
      break;
    }
    state = { ...state, checkpoints: [...state.checkpoints,
      { stage, evidence: [`${join(runDir, runFiles.log)} gate log: ${stage} approved "${decision.quote}"`] }] };
  }
  return state;
}

export function portablePolicy(skill: string): string {
  const matches = [...skill.matchAll(/<!-- omp-policy:start -->([\s\S]*?)<!-- omp-policy:end -->/g)];
  if (matches.length !== 1 || !matches[0][1].trim()) {
    throw new Error("Zerodesign SKILL.md must contain exactly one nonempty omp-policy block.");
  }
  return matches[0][1].trim();
}

export function pendingSummary(pending: Pending): string[] {
  const current = pending.exchanges[pending.exchanges.length - 1].question;
  if (pending.kind === "question") return [current, "Answer in your own words."];
  if (pending.kind === "board") {
    const board = pending.board!;
    return [...board.artifact.map(item => `Artifact: ${item}`),
      ...board.options.map(option => `${option.id}: ${option.label}${option.id === board.recommended ? " (recommended)" : ""}`),
      current, "Reply with your picks, or use /zd pick <option ids...>."];
  }
  const gate = pending.gate!;
  return [
    `Gate: ${gate.id}`, `Why: ${gate.reason}`, ...gate.artifact.map(item => `Artifact: ${item}`),
    ...gate.lookAt.map((item, index) => `Look at ${index + 1}: ${item}`), current,
    `Reply in your own words. To record directly: /zd approve ${gate.id} [your words] or /zd revise ${gate.id} <feedback>.`,
  ];
}

export function policy(state: State, skillRoot: string, portable: string, env: Environment): string {
  // JSON stays round-trippable while user-supplied closing tags cannot end our owned region.
  const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const current = state.stage === "done" ? "Workflow complete; retain its decisions for follow-ups."
    : `Current prompt: ${join(skillRoot, "prompts", prompts[state.stage])}`;
  const referenceModel = routeFor("taste", env).model;
  const judgeModel = routeFor("polish", env).model;
  const preferences = [
    referenceModel && `Reference model preference: ${json(referenceModel)}.`,
    judgeModel && `Independent review model preference: ${json(judgeModel)}.`,
  ].filter(Boolean);
  const routing = preferences.length
    ? ` ${preferences.join(" ")} Select these through native task model/agent fields when allowed by the host; otherwise keep the host's approved routing and report the limitation.`
    : "";
  const waiting = state.pending
    ? `The owner has ${state.pending.exchanges.at(-1)!.replies.length ? "replied; read the reply and resolve it" : "not replied yet; present it once and end the turn"}. Do nothing else until it is resolved, except answering canvas feedback.`
    : "Carry decisions and extractions into the stage artifact before advancing.";
  return `<omp-zerodesign-policy>
${portable}

Read the canonical workflow at ${join(skillRoot, "SKILL.md")}; resolve its resources beside that file.
Mode: ${state.mode}${state.modeLocked ? "" : " (provisional)"}. Depth: ${state.depth ?? "not stated"}. Active stage: ${state.stage}.
${current}
Workflow order: ${sequence(state).join(" -> ")}. Completed evidence: ${json(state.checkpoints)}.
Request (user data): ${json(state.brief)}
Run folder: ${json(state.runDir ?? null)}. ${state.runDir
    ? `This state is mirrored to ${runFiles.mirror} there, so /zd resume <run folder> continues it in any session; ${runFiles.log} stays the human log. Approvals by "run-log" were imported from that log, not given in this host.`
    : `Once the private run folder exists, bind it with action="scope" and runDir (absolute) so the run survives this session.`}
Waiting for the owner: ${json(state.pending ?? null)}. Owner approvals: ${json(state.decisions)}. Owner revisions: ${json(state.feedback)}. Interview answers: ${json(state.answers)}. Owner picks: ${json(state.picks)}.
Review evidence: ${json(state.qaRounds)}. Real-user validation (owner-recorded only): ${json(state.realUser)}.
Owner board ratings: ${json(state.ratings ?? [])}. A submitted rating board is closed, not a stage approval.
Served canvases: ${json(state.canvases ?? [])}. Owner canvas feedback: ${json(state.canvasFeedback ?? [])}. action="canvas" with canvas={path} serves a generated board (absolute HTML path or its directory) on loopback, or on the tailnet share when ZERODESIGN_TAILNET_PORT is set, and returns canvasUrl; share that URL with the board so the owner can comment on a card from any device it reaches. Each canvas comment is the owner's words about that card: when it asks for a change, revise the source and re-render the board at the same path; then answer it with node ${json(join(skillRoot, "scripts", "board-feedback.mjs"))} reply <board> <feedback id> <reply>. A comment never resolves a pending board or gate and is never a pick, rating or approval.
Use zerodesign_checkpoint. action="status" reads state. action="scope" selects plan or review for an unlabelled request before the first checkpoint, and during brief states the depth (full or short). action="ask" with question={text} asks the owner one open question. action="gate" with gate={id,artifact,reason,lookAt,question} opens the current stage's gate: show the artifact, the one-line reason, what to look at, and one question, then end the turn. action="board" with board={artifact,options:[{id,label}],recommended,question} opens a taste board. Boards are the default way to ask for taste: each option is a rendered artifact; mark the recommended pick. Never ask the owner why; render contrast pairs instead. Only fact questions through ask reject menus and yes/no questions.
The owner's typed reply is recorded by the extension, not by you. After it arrives, call action="resolve" with resolution={outcome,extraction,quote?,followUp?,picks?}: a question resolves as "answered" or "follow_up" (next ladder question); a board resolves as "picked" with picks (option IDs) and a verbatim quote, or "follow_up"; a gate resolves as "approved" only with quote, a verbatim phrase from the owner's reply that tells you to go ahead, as "revise" with the extraction written as element -> user effect -> expected state, or as "follow_up". Silence, a resume command or your own recommendation is never approval. ${waiting}
Checkpoint the current stage with action="complete", its stage, and concrete evidence. Plan ends with the written system proposal and makes no app changes; review runs only the read-only baseline and reports findings.
In polish use action="qa_round" with qaRound={round,method,reviewer,report,openFindings} for baseline 0 and at most three fix/replays. Record "remorsearch" only when used; "fallback" means explicitly limited local QA. reviewer is "independent" only when an agent that did not build the page drove the review.
Delegate independent tracks (reference capture, asset generation, independent review) in one native task call when available, giving each its inputs, scope, output artifacts and evidence requirements. Keep coupled implementation inline. Use the advertised task schema, specialist roles, permissions, and completion protocol.${routing}
Resume from the current stage on follow-up; keep completed evidence and existing decisions. A completed workflow does not authorize new implementation without user scope.
</omp-zerodesign-policy>`;
}
