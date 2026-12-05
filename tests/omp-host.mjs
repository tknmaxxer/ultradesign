import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const temporary = await mkdtemp(join(tmpdir(), "zerodesign-omp-"));
const copied = join(temporary, "copied-package");
const work = join(temporary, "project");
const agentDir = join(temporary, "agent");
const sessionDir = join(temporary, "sessions");
const hookLog = join(temporary, "before-payload.jsonl");
const ratingDirectory = join(temporary, "rating-board");
const boardOptions = Array.from({ length: 20 }, (_, index) => ({ id: String(index + 1), label: `Reference ${index + 1}` }));
const canvasDirectory = join(temporary, "canvas-board");
const canvasPath = join(canvasDirectory, "brief.html");
const canvasComment = "Shorten the visitor line.";
// The server reads only the rendered card manifest; the generators' full canvas is covered by board-canvas-smoke.py.
const boardHtml = (id, cards) => `<!doctype html><body data-board="${id}"><script type="application/json" id="zd-board">${JSON.stringify({ board: id, cards })}</script></body>`;
const ratingId = randomUUID();
await mkdir(ratingDirectory);
await mkdir(canvasDirectory);
await writeFile(join(ratingDirectory, "key.json"), JSON.stringify({
  ratingId, items: boardOptions.map(({ id }) => ({ label: id, shots: {} })),
}));
await writeFile(join(ratingDirectory, "index.html"), boardHtml(ratingId, boardOptions.map(({ id }) => [`o-${id}`, id])));
await writeFile(canvasPath, boardHtml(randomUUID(), [["intro", "Brief"], ["section-1", "Visitors"]]));
await mkdir(work, { recursive: true });
await mkdir(agentDir, { recursive: true });
await mkdir(copied, { recursive: true });
for (const path of ["package.json", "adapters/omp", "skills"]) {
  await cp(join(root, path), join(copied, path), { recursive: true });
}
await writeFile(join(agentDir, "config.yml"), `
modelRoles:
  default: zerodesign-local/builder
  smol: zerodesign-local/reference
  slow: zerodesign-local/judge
task:
  batch: true
  steps: false
  perCallModel: on
  workerThreads: 0
  speculativeLaunch: false
async:
  enabled: false
eval:
  autoProvision: false
`);

const received = [];
let scenario = "initial";
const attempts = [];
let parallelSent = false;
let childrenInFlight = 0;
let maximumParallelChildren = 0;
let wireError;
let ratingUrl;
let canvasUrl;
let canvasRequested = false;
let adoptedCanvasServed = false;
const naturalRequest = "Zerodesign으로 이 포트폴리오 사이트를 처음부터 다시 디자인해 주세요.";
const owned = /<omp-zerodesign-policy>[\s\S]*?<\/omp-zerodesign-policy>/g;
const messageText = ({ content }) => typeof content === "string" ? content : content.map(block => block.text ?? "").join("\n");
const systemText = payload => payload.messages.filter(message => ["system", "developer"].includes(message.role))
  .map(messageText).join("\n");
const tool = args => ({ name: "zerodesign_checkpoint", arguments: args });
const checkpoint = stage => tool({ action: "complete", stage, evidence: [`${stage}.json: scripted installed-host checkpoint evidence`] });
const gate = id => tool({ action: "gate", gate: {
  id, artifact: [`https://share.example/${id}.html`], reason: `The ${id} artifact serves the brief's core task.`,
  lookAt: ["The first screen", "The contact path"],
  question: "Walk through it as your visitor: where did you stop or re-read, and what were you looking for?",
} });
const gated = (stage, mode) => ["brief", "taste", "direction", "system", "page", "polish"].includes(stage)
  && !(mode === "plan" && stage === "system");
const between = (system, key, end) => JSON.parse(system.split(`${key}: `)[1].split(end)[0]);
const server = Bun.serve({
  hostname: "127.0.0.1", port: 0,
  async fetch(request) {
    // OMP probes provider capabilities with GET; the fixture only serves chat completions.
    if (request.method === "GET") return new Response(null, { status: 404 });
    try {
      assert.equal(request.method, "POST");
      assert.equal(new URL(request.url).pathname, "/v1/chat/completions");
      const payload = await request.json();
      const system = systemText(payload);
      const child = system.includes("role=sub;");
      const last = payload.messages.at(-1);
      const policyStage = /Active stage: ([a-z]+)/.exec(system)?.[1];
      // The first turn can drive the brief from the checkpoint response before a policy is injected on the next turn.
      const opened = !policyStage && scenario === "full" && last?.role === "tool" ? JSON.parse(messageText(last)) : null;
      const stage = policyStage ?? opened?.stage;
      const mode = /Mode: ([a-z]+)/.exec(system)?.[1] ?? opened?.mode;
      const depth = /Depth: (not stated|full|short)/.exec(system)?.[1] ?? opened?.depth ?? "not stated";
      const pending = policyStage ? between(system, "Waiting for the owner", ". Owner approvals:") : opened?.pending ?? null;
      const decisions = policyStage ? between(system, "Owner approvals", ". Owner revisions:") : opened?.decisions ?? [];
      const feedback = policyStage ? between(system, "Owner revisions", ". Interview answers:") : opened?.feedback ?? [];
      const picks = policyStage ? between(system, "Owner picks", ".\nReview evidence:") : opened?.picks ?? [];
      const ratings = policyStage ? between(system, "Owner board ratings", ". A submitted rating board") : [];
      const rounds = policyStage ? between(system, "Review evidence", ". Real-user validation") : opened?.qaRounds ?? [];
      const comments = policyStage ? between(system, "Owner canvas feedback", '. action="canvas"') : [];
      if (pending?.board?.ratingId && last?.role === "tool") ratingUrl ??= JSON.parse(messageText(last)).ratingUrl;
      if (canvasRequested && !canvasUrl && last?.role === "tool") canvasUrl = JSON.parse(messageText(last)).canvasUrl;
      const rejected = last?.role === "tool" && /Error|requires|needs|pending/.test(JSON.stringify(last.content));
      received.push({ scenario, child, policyStage, stage, mode, depth, pending, decisions, feedback, picks, ratings, comments, payload });
      let call;
      let text = `Observed ${scenario}, ${stage ?? "inactive"}.`;
      const replies = pending?.exchanges.at(-1).replies ?? [];
      if (child) {
        childrenInFlight++;
        maximumParallelChildren = Math.max(maximumParallelChildren, childrenInFlight);
        await new Promise(resolve => setTimeout(resolve, 120));
        childrenInFlight--;
        text = `Independent ${payload.model} evidence: inspected the assigned read-only fixture.`;
      } else if (pending && replies.length) {
        const words = replies.map(reply => reply.text).join(" ");
        if (pending.kind === "board") {
          call = tool({ action: "resolve", resolution: { outcome: "picked", picks: [words], quote: words, extraction: "Owner selected the reference." } });
        } else if (scenario === "followup" && attempts.length === 0) {
          attempts.push("complete");
          call = checkpoint(stage);
        } else if (scenario === "followup" && attempts.length === 1) {
          attempts.push("invented-approval");
          call = tool({ action: "resolve", resolution: { outcome: "approved", extraction: "Invented approval.", quote: "go ahead" } });
        } else if (words.includes("go ahead")) {
          call = tool({ action: "resolve", resolution: { outcome: "approved", extraction: "No change requested.", quote: "go ahead" } });
        } else if (words.includes("revise")) {
          call = tool({ action: "resolve", resolution: { outcome: "revise", extraction: "Pressed state → visitor unsure the tap registered → visible pressed fill." } });
        } else {
          call = tool({ action: "resolve", resolution: { outcome: "follow_up", extraction: "No change and no go-ahead.",
            followUp: "Before we move on, is there a moment on this screen that still bothers you? Describe where." } });
        }
      } else if (!stage && scenario === "full" && last?.role === "user" && messageText(last) === naturalRequest) {
        call = tool({ action: "start" });
      } else if (stage && stage !== "done" && !pending) {
        if (mode === "implement" && stage === "brief" && depth === "not stated") {
          call = scenario === "inferred-review" ? tool({ action: "scope", mode: "review" })
            : scenario === "full" ? tool({ action: "scope", depth: "full" })
            : tool({ action: "scope", depth: "short" });
        } else if (scenario === "full" && stage === "taste" && !picks.length) {
          const first = !ratings.length;
          const options = first ? boardOptions : [{ id: "1", label: "Dense" }, { id: "2", label: "Airy" }];
          call = tool({ action: "board", board: {
            artifact: ["https://share.example/board.html"], options,
            recommended: "2", question: "Which rendered option do you pick?",
            ...(first ? { ratingDirectory } : {}),
          } });
        } else if (stage === "polish" && !rounds.length && scenario === "owner" && !parallelSent) {
          parallelSent = true;
          call = {
            name: "task",
            arguments: {
              context: "Installed-host transport check. Independent read-only reference and review evidence; no edits, commands, or tests.",
              tasks: [
                { name: "References", agent: "scout", model: "zerodesign-local/reference",
                  task: "Return reference evidence from the supplied fixture context only. Do not call tools or edit.",
                  solutionSpace: "One fixed read-only evidence response." },
                { name: "Review", agent: "reviewer", model: "zerodesign-local/judge",
                  task: "Return independent review evidence from the supplied fixture context only. Do not call tools or edit.",
                  solutionSpace: "One fixed read-only evidence response." },
              ],
            },
          };
        } else if (stage === "polish" && !rounds.length) {
          call = tool({ action: "qa_round", qaRound: { round: 0, method: "fallback", reviewer: "independent", report: "qa/baseline.md", openFindings: [] } });
        } else if (scenario === "adopted" && stage === "system" && !adoptedCanvasServed) {
          adoptedCanvasServed = true;
          call = tool({ action: "canvas", canvas: { path: canvasPath } });
        } else if (scenario === "full" && stage === "taste" && picks.length && !canvasRequested) {
          canvasRequested = true;
          call = tool({ action: "canvas", canvas: { path: canvasPath } });
        } else if (gated(stage, mode) && !decisions.some(decision => decision.id === stage) && !rejected) {
          call = gate(stage);
        } else if (!rejected) {
          call = checkpoint(stage);
        }
      }
      const id = `chatcmpl-${received.length}`;
      const chunk = delta => ({ id, object: "chat.completion.chunk", created: 1, model: payload.model,
        choices: [{ index: 0, delta, finish_reason: null }] });
      const start = call ? chunk({ role: "assistant", tool_calls: [{
        index: 0, id: `call-${received.length}`, type: "function",
        function: { name: call.name, arguments: JSON.stringify(call.arguments) },
      }] }) : chunk({ role: "assistant", content: text });
      const end = chunk({});
      end.choices[0].finish_reason = call ? "tool_calls" : "stop";
      return new Response(`data: ${JSON.stringify(start)}\n\ndata: ${JSON.stringify(end)}\n\ndata: [DONE]\n\n`,
        { headers: { "Content-Type": "text/event-stream" } });
    } catch (error) {
      wireError = error;
      return new Response(String(error), { status: 500 });
    }
  },
});
const env = {
  ...process.env,
  HOME: join(temporary, "home"),
  XDG_CONFIG_HOME: join(temporary, "config"),
  XDG_DATA_HOME: join(temporary, "data"),
  XDG_STATE_HOME: join(temporary, "state"),
  XDG_CACHE_HOME: join(temporary, "cache"),
  PI_CODING_AGENT_DIR: agentDir,
  OMP_PROFILE: "default", PI_PROFILE: "default",
  ZERODESIGN_TEST_URL: `http://127.0.0.1:${server.port}/v1`,
  ZERODESIGN_TEST_LOG: hookLog,
  ZERODESIGN_MODEL: "zerodesign-local/builder",
  ZERODESIGN_MODELS: JSON.stringify({
    taste: "zerodesign-local/reference", system: "zerodesign-local/architect", polish: "zerodesign-local/judge",
  }),
  ZERODESIGN_THINKING_LEVEL: "off",
};
const args = [
  "--mode", "rpc", "--offline", "--no-title", "--no-prewalk", "--no-lsp", "--no-judge",
  "--no-skills", "--no-rules", "--no-context-files", "--auto-approve",
  "--model", "zerodesign-local/builder",
  "--session-dir", sessionDir, "--tools", "read,task,zerodesign_checkpoint",
  "-e", join(root, "tests/fixtures/omp-provider.ts"), "-e", copied,
];
let client;
function startClient(sessionFile) {
  const cliArgs = sessionFile ? [...args, "--resume", sessionFile] : args;
  const child = spawn(process.env.OMP_BIN || "omp", cliArgs, { cwd: work, env, stdio: ["pipe", "pipe", "pipe"] });
  const events = [];
  const subscribers = new Set();
  let errors = "";
  child.stderr.on("data", data => { errors += data; });
  const lines = createInterface({ input: child.stdout });
  lines.on("line", line => {
    let event;
    try { event = JSON.parse(line); } catch { errors += `${line}\n`; return; }
    events.push(event);
    for (const listener of subscribers) listener(event);
  });
  let counter = 0;
  const wait = (predicate, from = events.length) => new Promise((resolve, reject) => {
    const existing = events.slice(from).find(predicate);
    if (existing) return resolve(existing);
    const finish = (error, value) => {
      clearTimeout(timer); subscribers.delete(listener); child.off("exit", exited);
      error ? reject(error) : resolve(value);
    };
    const listener = event => { if (predicate(event)) finish(undefined, event); };
    const exited = code => finish(new Error(`OMP exited ${code}: ${errors}`));
    const timer = setTimeout(() => finish(new Error(`OMP timeout: ${errors}\n${JSON.stringify(events.slice(-8))}`)), 90000);
    subscribers.add(listener); child.once("exit", exited);
  });
  const rpc = async (type, fields = {}) => {
    const id = String(++counter);
    const pending = wait(event => event.type === "response" && event.id === id);
    child.stdin.write(JSON.stringify({ id, type, ...fields }) + "\n");
    const result = await pending;
    assert.notEqual(result.success, false, JSON.stringify(result));
    return result.data;
  };
  return {
    events, rpc, wait,
    async prompt(message, invokesAgent = true) {
      const from = events.length;
      const result = await rpc("prompt", { message });
      if (invokesAgent) await wait(event => event.type === "agent_end", from);
      return result;
    },
    async close() {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = new Promise(resolve => child.once("exit", resolve));
      child.kill("SIGTERM");
      await exited;
    },
  };
}

try {
  client = startClient();
  const { commands } = await client.rpc("get_available_commands");
  for (const name of ["zd", "zerodesign"]) {
    assert(commands.some(command => command.name === name), `Missing ${name} in native command discovery`);
  }
  const main = () => received.filter(item => !item.child);
  const visited = name => [...new Set(main().filter(item => item.scenario === name).map(item => item.stage))];
  const goAhead = async (count, words = "Reads right to me, go ahead.") => {
    for (let index = 0; index < count; index++) await client.prompt(words);
  };
  await client.prompt("/zd Build the fixture account screen");
  assert.equal(main().at(-1).stage, "brief");
  assert.equal(main().at(-1).depth, "short");
  assert.equal(main().at(-1).pending.gate.id, "brief");
  scenario = "followup";
  await client.prompt("Continue without a selection.");
  assert.deepEqual(attempts, ["complete", "invented-approval"], "Skip and invented-approval attempts were not both made");
  assert.equal(main().at(-1).pending.gate.id, "brief");
  assert.equal(main().at(-1).decisions.length, 0, "A reply without a go-ahead must not approve the gate");
  assert.equal(main().at(-1).pending.exchanges.length, 2, "The gate should carry one open follow-up");
  assert.equal(main().at(-1).pending.exchanges[0].replies[0].text, "Continue without a selection.");
  await client.prompt("/zd status", false);
  const { sessionFile } = await client.rpc("get_state");
  assert.equal(typeof sessionFile, "string");
  await client.close();
  client = undefined;
  scenario = "owner";
  client = startClient(sessionFile);
  const beforeResume = received.length;
  await client.prompt("/zerodesign resume", false);
  assert.equal(received.length, beforeResume, "Resume at an open gate should render it without calling the model");
  await goAhead(1);
  assert.equal(main().at(-1).pending.gate.id, "page");
  assert.equal(main().at(-1).decisions[0].quote, "go ahead");
  assert.equal(main().at(-1).decisions[0].by, "owner-reply");
  assert.equal(main().at(-1).pending.gate.id, "page");
  await client.prompt("Please revise: the pressed state is unclear.");
  assert.equal(main().at(-1).pending.gate.id, "page");
  assert.equal(main().at(-1).feedback.at(-1).id, "page");
  await client.prompt("/zerodesign approve page the pressed state reads now");
  assert.equal(main().at(-1).pending.gate.id, "polish");
  await client.prompt("/zd real-user Two clinic directors completed the contact task on their phones.", false);
  await goAhead(1);
  assert.equal(main().at(-1).stage, "done");
  assert.deepEqual(visited("owner"), ["brief", "page", "polish", "done"]);
  assert(received.some(item => item.child && item.payload.model === "reference"));
  assert(received.some(item => item.child && item.payload.model === "judge"));
  assert(maximumParallelChildren >= 2, "Native task batch did not run independent children concurrently");
  for (const item of received.filter(item => item.child)) {
    assert(!systemText(item.payload).includes("<omp-zerodesign-policy>"), "Parent workflow leaked into child routing");
  }
  scenario = "plan";
  await client.prompt("/zerodesign plan Plan the fixture dashboard");
  await goAhead(3);
  assert.deepEqual(visited("plan"), ["brief", "taste", "direction", "system", "done"]);
  scenario = "review";
  await client.prompt("/zd review Audit the existing fixture without implementation");
  await goAhead(1);
  assert.deepEqual(visited("review"), ["polish", "done"]);
  scenario = "inferred-review";
  await client.prompt("/zd Tell me where the existing fixture falls short");
  await goAhead(1);
  assert.deepEqual(visited("inferred-review"), ["brief", "polish", "done"]);
  await client.prompt("/zd off", false);
  scenario = "discussion";
  await client.prompt("Zerodesign 스킬은 어떻게 작동하나요?");
  assert.equal(main().at(-1).stage, undefined);
  scenario = "full";
  await client.prompt(naturalRequest);
  assert.equal(main().at(-1).pending?.gate?.id, "brief", "A chat request should reach the brief gate without /zd");
  await goAhead(1);
  assert.equal(main().at(-1).pending?.board?.options.length, 20);
  assert.match(ratingUrl, /^http:\/\/127\.0\.0\.1:/);
  const originalRatingUrl = ratingUrl;
  await client.close();
  client = startClient(sessionFile);
  const beforeRatingResume = received.length;
  await client.prompt("/zd resume", false);
  assert.equal(received.length, beforeRatingResume, "A pending rating board reopens without asking the model");
  const { messages } = await client.rpc("get_messages");
  ratingUrl = messages.findLast(message => message.customType === "zerodesign:pending")?.details?.ratingUrl;
  assert.match(ratingUrl, /^http:\/\/127\.0\.0\.1:/);
  assert.notEqual(ratingUrl, originalRatingUrl);
  const submit = (body, origin = new URL(ratingUrl).origin) => fetch(new URL("ratings", ratingUrl), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await submit({ 20: 1 }, "https://other.example")).status, 403);
  assert.equal((await submit({ 20: 6 })).status, 400);
  assert.equal((await submit({ 21: 1 })).status, 400);
  const ratingResponse = await submit({ 20: 1, 1: 1 });
  assert.equal(ratingResponse.status, 200);
  const receipt = await ratingResponse.json();
  assert.deepEqual(receipt.ratings, { 1: 1, 20: 1 });
  assert.deepEqual(await (await submit({ 1: 1, 20: 1 })).json(), receipt);
  assert.equal((await submit({ 20: 2 })).status, 409);
  assert.deepEqual(JSON.parse(await readFile(join(ratingDirectory, "ratings.json"), "utf8")), receipt);
  await client.close();
  client = startClient(sessionFile);
  await client.prompt("/zd resume");
  const reopened = (await client.rpc("get_messages")).messages.findLast(message => message.customType === "zerodesign:canvases");
  assert.equal(reopened?.details?.length, 1, "Resume should serve the run's boards again");
  const reopenedUrl = reopened.details[0].slice(`Canvas ${join(ratingDirectory, "index.html")}: `.length);
  assert.match(reopenedUrl, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]{36}\/$/, reopened.details[0]);
  const reopenedReceipt = await fetch(new URL("ratings", reopenedUrl));
  assert.deepEqual(await reopenedReceipt.json(), receipt, "A submitted rating board reopens bound to its receipt");
  assert.equal(main().at(-1).stage, "taste", "A rating submission does not approve taste");
  assert.equal(main().at(-1).ratings.length, 1, "Retry must not duplicate the restored receipt");
  assert.deepEqual(main().at(-1).ratings[0].ratings, { 1: 1, 20: 1 });
  assert.equal(main().at(-1).pending.kind, "board");
  await client.prompt("/zd pick 1 2");
  assert.deepEqual(main().at(-1).picks[0].picks, ["1", "2"]);
  assert.equal(main().at(-1).picks[0].by, "owner-command");
  assert.match(canvasUrl, /^http:\/\/127\.0\.0\.1:/);
  assert.equal(main().at(-1).pending.gate.id, "taste");
  const comment = (body, origin = new URL(canvasUrl).origin) => fetch(new URL("feedback", canvasUrl), {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await comment({ card: "section-1", body: canvasComment }, "https://other.example")).status, 403);
  assert.equal((await comment({ card: "nope", body: canvasComment })).status, 400);
  const beforeComment = received.length;
  const fromComment = client.events.length;
  const commentResponse = await comment({ card: "section-1", body: canvasComment });
  assert.equal(commentResponse.status, 200);
  const saved = await commentResponse.json();
  await client.wait(event => event.type === "agent_end", fromComment);
  assert(received.length > beforeComment, "A canvas comment should start an agent turn");
  const woken = main().at(-1);
  assert.deepEqual(woken.comments.map(item => [item.id, item.card, item.cardLabel, item.body, item.path]),
    [[saved.id, "section-1", "Visitors", canvasComment, canvasPath]]);
  assert(JSON.stringify(woken.payload.messages).includes(canvasComment), "The comment should reach the model");
  assert.equal(woken.picks.length, 1, "A comment is not a pick");
  assert.equal(woken.pending.gate.id, "taste", "A comment leaves the pending gate open");
  assert.deepEqual(woken.pending.exchanges.at(-1).replies, [], "A comment is not an owner reply");
  assert.equal(woken.decisions.filter(decision => decision.id === "taste").length, 0, "A comment never approves");
  assert.deepEqual(JSON.parse(await readFile(join(canvasDirectory, "brief.feedback.json"), "utf8")).items.map(item => item.id), [saved.id]);
  await goAhead(5);
  assert.deepEqual(visited("full"),
    [undefined, "brief", "taste", "direction", "system", "page", "polish", "done"]);
  await client.prompt("/zd off", false);
  scenario = "off";
  await client.prompt("Return ordinary session output.");
  assert(!systemText(received.at(-1).payload).includes("<omp-zerodesign-policy>"));

  // A run kept only in files (another host) is adopted in a fresh session, then continued from its mirror in another.
  scenario = "adopted";
  const adoptedRun = join(temporary, "adopted-run");
  const mirrorFile = join(adoptedRun, "zerodesign-state.json");
  await mkdir(adoptedRun);
  await writeFile(join(adoptedRun, "progress.md"), "# Progress\n\n- Workflow: zerodesign, mode implement, depth full.\n");
  await writeFile(join(adoptedRun, "brief.md"), "# Fixture app brief\n");
  await writeFile(join(adoptedRun, "decisions.md"), [
    "# Decisions and evidence", "", "## Gate log", "",
    "| Gate | Opened | Artifact | Reason | Reply (verbatim) | Outcome | Revision |", "| --- | --- | --- | --- | --- | --- | --- |",
    '| brief | 2026-12-05 | brief.md | Facts | "진행." | approved: "진행." | |',
    '| taste | 2026-12-05 | taste.md | Boards | "진행" | approved: "진행" | |',
    '| direction | 2026-12-05 | dir/m/gate.html | Merge | "좋아 이걸로 진행해" | approved | |',
    '| system | 2026-12-05 | system/storybook/ | Tokens | "일단 여기까지 하고 업데이트 해." | paused, not approved | |', "",
  ].join("\n"));
  await client.close();
  client = startClient();
  await client.prompt(`/zd resume ${adoptedRun}`);
  assert.equal(main().at(-1).pending?.gate?.id, "system", "The adopted run should reopen its open system gate");
  assert.deepEqual(main().at(-1).decisions.map(item => [item.id, item.by]),
    [["brief", "run-log"], ["taste", "run-log"], ["direction", "run-log"]]);
  assert.equal(JSON.parse(await readFile(mirrorFile, "utf8")).pending.gate.id, "system", "The state should be mirrored into the run folder");
  await client.close();
  // While no session runs the workflow, the owner comments through a standalone board server.
  const offlineComment = "Comment left while no session was running.";
  const standalone = spawn("node", [join(copied, "skills/zerodesign/scripts/board-serve.mjs"), canvasPath], { stdio: ["ignore", "pipe", "inherit"] });
  const standaloneUrl = await new Promise(resolve => createInterface({ input: standalone.stdout }).once("line", resolve));
  const offline = await fetch(new URL("feedback", standaloneUrl), { method: "POST",
    headers: { Origin: new URL(standaloneUrl).origin, "Content-Type": "application/json" },
    body: JSON.stringify({ card: "intro", body: offlineComment }) });
  assert.equal(offline.status, 200);
  const offlineId = (await offline.json()).id;
  const stopped = new Promise(resolve => standalone.once("exit", resolve));
  standalone.kill("SIGTERM");
  await stopped;
  client = startClient();
  const beforeMirror = received.length;
  await client.prompt(`/zd resume ${adoptedRun}`, false);
  assert.equal(received.length, beforeMirror, "A fresh session shows the mirrored pending gate without calling the model");
  const resumed = (await client.rpc("get_messages")).messages.findLast(message => message.customType === "zerodesign:pending");
  assert(JSON.stringify(resumed?.content ?? "").includes(offlineComment), "Resume should announce a comment saved while no session ran the run");
  assert(JSON.parse(await readFile(mirrorFile, "utf8")).canvasFeedback.some(item => item.id === offlineId));
  await goAhead(1);
  const continued = JSON.parse(await readFile(mirrorFile, "utf8"));
  assert.equal(continued.decisions.find(item => item.id === "system")?.by, "owner-reply");
  assert.equal(continued.pending?.gate?.id, "page");
  assert.deepEqual(visited("adopted"), ["system", "page"]);
  await client.prompt("/zd off", false);
  assert.equal(JSON.parse(await readFile(mirrorFile, "utf8")).active, false);
  assert(!wireError, String(wireError));

  const before = (await readFile(hookLog, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.equal(before.length, received.length, "Every transport request should pass the real provider hook");
  let refreshed = false;
  const scrub = value => JSON.parse(JSON.stringify(value).replace(owned, "<owned-policy>"));
  for (let index = 0; index < before.length; index++) {
    // JSON escaping does not escape the policy tags, so scrubbing removes only our block.
    assert.deepEqual(scrub(before[index].payload), scrub(received[index].payload), "Adapter changed non-owned provider payload");
    assert.deepEqual(before[index].payload.tools, received[index].payload.tools, "Native tool schema changed");
    if (systemText(before[index].payload) !== systemText(received[index].payload)) refreshed = true;
  }
  assert(refreshed, "No mid-turn state refresh was observed");
  for (const item of main().filter(item => item.policyStage)) {
    const expected = { taste: "reference", system: "architect", polish: "judge" }[item.stage] ?? (item.stage === "done" ? undefined : "builder");
    if (expected) assert.equal(item.payload.model, expected, `Wrong native model route for ${item.stage}`);
    assert(systemText(item.payload).includes(join(copied, "skills/zerodesign/SKILL.md")));
    assert.equal((systemText(item.payload).match(/<omp-zerodesign-policy>/g) || []).length, 1);
  }
  const entries = (await readFile(sessionFile, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  const states = entries.filter(entry => entry.type === "custom" && entry.customType === "zerodesign:state").map(entry => entry.data);
  assert(states.every(state => state.version === 4));
  assert(states.some(state => state.pending?.gate?.id === "brief" && state.pending.exchanges[0].replies[0]?.source === "rpc" && !state.decisions.length));
  assert(!states.some(state => state.pending?.exchanges.some(exchange => exchange.replies.some(reply => reply.text.startsWith("/")))),
    "Slash commands must never be recorded as owner replies");
  assert(states.some(state => state.decisions.some(decision => decision.id === "page" && decision.by === "owner-command" && decision.quote === "the pressed state reads now")));
  assert(states.some(state => state.realUser[0]?.note.startsWith("Two clinic directors")));
  assert(states.some(state => state.checkpoints.length === 3 && state.stage === "done" && state.depth === "short"));
  assert(states.some(state => state.depth === "full" && state.checkpoints.length === 6 && state.stage === "done"));
  assert(states.some(state => state.canvasFeedback?.[0]?.body === canvasComment && state.canvases?.some(canvas => canvas.path === canvasPath)),
    "The canvas comment and its served board should persist in the run");
  assert(states.some(state => state.brief === naturalRequest && state.ratings?.[0].ratings["20"] === 1),
    "The original chat brief and its large-board ratings should persist in the resumed run");
  assert.equal(states.at(-1).active, false);
  console.log(`OMP installed-host checks passed: chat start, 20-option rating board across restart, canvas comment waking a turn, file-only run adoption and cross-session resume from the run folder, aliases, owner replies, gate approval, follow-up, revise, read-only modes, model routes, native parallel task, and payload refresh. Evidence: ${temporary}`);
} finally {
  if (client) await client.close();
  server.stop(true);
}
