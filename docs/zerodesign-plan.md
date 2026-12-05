# Zerodesign v0.1 — plan

Ultradesign (v0.0.10–v0.0.60) becomes **Zerodesign** (`/zd`). This file is the design behind the rename and the rewrite; [lessons.md](lessons.md) keeps the history under the old name.

## Why the rewrite

The owner is not a designer and not a frontend developer. v0.0.60 asked him to do the part he cannot: describe taste in open questions ("never offer menus") and judge twelve stage artifacts. Its own lessons say the opposite worked:

- "One question per turn with numbered evidence and a stated pick; the owner answers with a number." (lessons.md, What worked)
- Model-picked taste came out generic; screens improved once the owner picked from real things.

The owner's own description of the problem (2026-11-28, about noahcha.kr): he dislikes it but cannot say why; it looks AI-made and made by someone without skill; text is not the problem by itself, no text is not the fix; no motion is flat, but adding motion does not fix it. Taste is tacit. A workflow that needs it said in words fails him. A workflow that shows him things side by side and lets him point does not.

v0.0.40 dropped a "five-axis numbered interview" because short multiple-choice answers carried no specifics (lessons.md). Those options were **text**: "warm or cool?" asks for words in disguise. Zerodesign boards are **rendered**: the owner reacts to the thing, and the specifics come from what differs between the renders, which the agent controls.

## Principles

1. **Show, then point.** Every owner decision is made on rendered things: numbered boards of real sites, A/B pairs of our own content, a page in the browser. The owner answers with a number, a pick, or any words he likes. Numbered choices are the default form; each option is a rendered artifact, never a text description of one. The agent marks its recommended pick.
2. **Never ask why.** "별로야" is a complete answer. The agent finds the cause itself: it renders contrast pairs that change one thing at a time (type, density, image role, rhythm, motion) until the pick isolates it, then writes the rule into `taste.md`.
3. **Facts are asked, taste is picked.** Open questions remain only for facts tools cannot find (who visits, what they must do, what is true about the business), one at a time.
4. **The system is a repo, the page is cheap.** Each project gets its own design repo (`<project>-design`), shaped like [horon-ai/design](https://github.com/horon-ai/design) and [SEED](https://seed-design.io/llms.txt): one value source (`DESIGN.md` front matter), generated CSS, components with states, Storybook as the review surface, `llms.txt` for agents, drift tests. Pages consume it; they never define a colour, size or font.
5. **The bar is "made by a professional".** A craft checklist of amateur tells ([craft.md](../skills/zerodesign/references/craft.md)) runs before anything is shown. The final judgement is a side-by-side with the references the owner picked: if ours looks weaker, it is not done.
6. **No single rule decides quality.** Text amount, motion presence and section counts are not pass/fail rules on their own. Each section has a job (what it must make the visitor understand or do) and a visual role that does that job; checks test the job, not a proxy.

## Stages

| # | Stage | Owner does | Artifact | Gate |
| --- | --- | --- | --- | --- |
| 1 | `brief` | Answers fact questions (≤3, one at a time) | `brand.json` (`brand-scan`); `brief.md`: what the brand fixes, visitors, the one thing each must do, real content inventory, constraints, success; facts vs hypotheses | `brief` |
| 2 | `taste` | Rates any of 12–20 real sites from 1–5, then picks A/B pairs on our content | Rated reference board, `ratings.json`, contrast-pair boards, `taste.md` (each rule → the pick that proved it) | `taste` |
| 3 | `direction` | Picks one of three rendered directions | Three directions on the same real content: hero + one key section at 1440 and 390, a 5–8 s motion recording each, one recommended | `direction` |
| 4 | `system` | Looks at Storybook | `<project>-design` repo: `DESIGN.md`, tokens → `tokens.css`, React components with states, Storybook (foundations, states, full pages), `llms.txt`, drift tests | `system` |
| 5 | `page` | Uses the built page in the browser; an app on his own device | Section map (job + visual role + motion beat per section) for a site, or screen map with task flows for an app; the full page or app built from the system, motion with reduced-motion version | `page` |
| 6 | `polish` | Final verdict on the side-by-side | Craft check, independent browser review rounds, side-by-side with picked references at 1440 and 390, evidence ledger | `polish` |

Short depth (an existing design repo or a small screen): `brief → page → polish`; the brief names the design repo it builds on. Plan mode: `brief → taste → direction → system` with the system as a written proposal. Review mode: `polish` only, read-only.

## Owner interface

- `/zd [plan|review|implement] [--full|--short] <brief>`, `/zd approve <gate> [words]`, `/zd revise <gate> <feedback>`, `/zd pick <ids…>`, `/zd real-user <note>`, `/zd resume [run folder]`, `/zd status`, `/zd off`. `/zerodesign` is the long form.
- Tool `zerodesign_checkpoint`: `status`, `start`, `scope`, `ask`, `board`, `gate`, `resolve`, `qa_round`, `complete`, `canvas`.
  - `canvas` — `{ path }` serves a generated board for card comments and returns `canvasUrl`. Comments are recorded and start a turn; they do not touch the pending item.
  - `start` — open a new run from the owner's ordinary chat request. It never replaces an unfinished run; `/zd <brief>` explicitly starts a new one.
  - `ask` — one fact question. Closed and menu shapes stay rejected here: facts are described.
  - `board` — `{ artifact[], options: [{ id, label }], recommended, question }`. For the first reference board, include `ratingDirectory` and share the returned `ratingUrl`; submitting ratings records evidence and closes the board, without approving the gate. Later boards resolve as `picked` with the owner's verbatim reply and extracted option IDs, or `follow_up`. See [the taste procedure](../skills/zerodesign/prompts/02-taste.md).
  - `gate` — show the artifact, a one-line reason, ≤5 things to look at, one question. Any words that say go ahead approve it; the quote is still verbatim.
- State version 4; v3 states (Ultradesign) are not restored.

## Current development checkpoint

Implementation baseline: commit `5303b06` on `main` (2026-12-05). The owner approved the shared review canvas after rejecting document-style layouts and warm backgrounds. The skill is a local, cross-host tool; the review canvas is its own interface, not the project site's design system.

- **Shared surface:** [canonical workflow](../skills/zerodesign/SKILL.md#run-folder-and-scripts), [canvas renderer](../skills/zerodesign/scripts/board_canvas.py) and [template](../skills/zerodesign/assets/templates/board.html). Canvas, font, brand and card behavior are bundled; brief, rated/contrast, palette and direction generators supply content only.
- **Evidence and decisions:** [rating procedure](../skills/zerodesign/prompts/02-taste.md). The local board server saves `ratings.json`; OMP can record and resume the receipt, other hosts can read the file. Browser-local notes and card positions are not submitted feedback. Markdown, capture manifests and gate decisions remain authoritative.
- **Verified:** [browser smoke](../tests/board-canvas-smoke.py) (three integration cases), palette provenance/escape regressions, all 25 adapter tests, installed OMP host checks (including 20 options across restart), three explicit ratings out of four captured previous designs with one skip, unscored contrast board, desktop and touch interaction. Test ratings are not owner taste evidence. Native iOS Safari and cross-device note sync were not tested.
- **Canvas feedback (implemented after `5303b06`):** [`board-serve.mjs`](../skills/zerodesign/scripts/board-serve.mjs) serves any canvas board, not only the rating board. Each card takes an owner comment tied to its rendered card ID; the server saves it in `<board>.feedback.json`, and the agent answers with [`board-feedback.mjs`](../skills/zerodesign/scripts/board-feedback.mjs) into `<board>.replies.json`, one writer per file. Generators reuse the board ID already at the output path, so a re-render keeps comments, notes and positions; open pages receive changes over server-sent events, show replies at once and offer to reload a revision with the camera kept. A stable per-board loopback port keeps browser-local notes across server restarts when the port is free. OMP adds `action:"canvas"`, records each comment and starts a turn; `/zd resume` serves the run's boards again. Comments never resolve a pending item and are never picks, ratings or approvals. Verified by a fourth [browser smoke](../tests/board-canvas-smoke.py) case (comment → CLI reply shown live → same-path re-render → reload with camera, positions and reply kept → server restart on the same origin → static copy without controls) and the installed OMP host run (a comment wakes a turn while the taste gate stays pending; resume serves the submitted rating board bound to its receipt).
- **Phone access:** with `ZERODESIGN_TAILNET_PORT` set, `board-serve.mjs` routes each board on the tailnet `tailscale serve` share under its unguessable path and removes the route on stop; Host and Origin must match the entry point used. Covered by [share unit tests](../tests/board-serve.test.mjs) and an opt-in real-share smoke case (`ZD_TAILNET_TEST_PORT`).
- **Not covered:** a server killed without a signal leaves its share route. Feedback on an inactive OMP run stays in the file until the run is resumed (see Run folder resume below). No real owner session has used canvas comments yet; test comments are not owner evidence.

- **Brand grounding (after `ca81053`):** the 2026-12-05 Cataly run designed an app inside `cataly-app/cs50w` while the brand lived in the sibling `Cataly_Website-design`; the brief recorded the brand as empty, taste proved a blue accent, three directions invented palettes, and the owner had to reimpose the website palette and ask what fits the name. Now `brand-scan` searches brand-named repos around the project, `brief-board.py` refuses to render without `brand.json` and shows a brand card (palettes with sources, fonts, marks, sites, or a highlighted "nothing found"), a missing brand becomes the first fact question, taste never pairs on a brand-fixed axis, and each direction carries a `brandRoot` on the stylescape board. The [regression case](../tests/design-tools-smoke.py) rebuilds that layout and requires the sibling palette, font, mark and site with sources.
- **Design contract (after `19f6f3a`):** an audit of `cataly-app-design` found the contract unchecked: five components claimed focus states with no story, seven stories silenced a11y (including the question sheet flows), state-matrix IDs were `--shorthand`, prose numbers were wrong ("≥1.17×" over a 1.13× step), owner gate changes (84px, 32px, 88%) had no record and superseded taste rules were still cited. The [template](../skills/zerodesign/assets/templates/design-contract.md) now uses design.md's sections and `components` tokens with a palette → role colour layer, complete type levels, Taste rules and Revisions tables; [`design-check`](../skills/zerodesign/scripts/design-check) fails the repo when it breaks them. On `cataly-app-design` it reports every gap above.
- **Design system follow-through (after `1226cf8`):** the [guard](../skills/zerodesign/assets/templates/guard/README.md) rejects `--color-palette-*` in CSS, JSX paint and JS, and literal spacing, radius, duration, shadow, opacity and stroke-width values (on `cataly-app-design` it flags the GemFace and question-sheet literals and leaves the sub-millisecond reduced-motion reset alone); `storySources` puts stories under the product rules. `design-tokens` emits `colors.dark` as the same role properties under `prefers-color-scheme: dark` and `[data-theme="dark"]`, and `design-check` requires every role in the dark map and checks contrast in both themes. The template gains purpose-named motion behaviours, and `design-check` fails an `…Exit` that outlasts its `…Enter`. [`design-index`](../skills/zerodesign/scripts/design-index) writes `llms.txt` from the contract; `--check` catches drift.
- **App page path (after `e69fc23`):** no run has reached page or polish yet; the Cataly run paused at the system gate with an app (PWA, four tabs, chat, question sheet, hub connection) next, while the page stage only knew sections, visitors and sitemaps. The brief now records the **shape** (site or app). For an app, [page](../skills/zerodesign/prompts/05-page.md) maps screens and overlays with their data states plus `flows` (the brief's tasks as actions across screens, `start`, `maxActions`); [`screen-map`](../skills/zerodesign/scripts/screen-map) requires flows on a `product` map, fails a step on an unknown screen or a flow over its budget, and lists screens no flow reaches. Build order is shell, then the first flow on the real backend, every state opened from a link; `hierarchy-check --hierarchy composition.json --screen <id>` checks each screen; the owner uses the app on his own device at the gate, which also settles taste picks held for a device test. Not covered: no app run has used it yet, and real-device evidence stays owner-run.
- **Image references (after `f450faf`):** the Cataly references were store and announcement images (phones in bezels on marketing backgrounds), so `originality-check` "measures nothing meaningful here" and the direction side-by-side was hand-made with framed references next to unframed renders. `taste-board` items may now be `{"id", "image", "frame", "crop"}`: the crop is the screen content, scaled to the frame width and cut to the capture height, shown at that width only, with `--stage` for the polish board. `originality-check` takes such a board shot as `--reference`; both sides then get block rectangles from the same XY cut of their edge maps (gap 10 px, bordered boxes peeled), so colour and copy never count. Calibration: the same list layout recoloured and retitled scores 0.88, a different layout 0.06; on the real run, direction M against the cropped ChatGPT Home and Grok Bot roster scores 0.07 and 0.15. `originality-check` now waits for finite entrance animations like `taste-board` (shared `SETTLE`). Not covered: crops are declared by the agent and checked by eye on the board; a page that fetches data must be served over http, not `file://`.
- **Run folder resume (after `0d629be`):** OMP state lived only in session entries, so a run continued only by reopening the same session, and the 2026-12-05 Cataly run, begun before chat `start` existed, kept its state in `progress.md`/`decisions.md` that OMP could not read; its system gate is still open there. `scope` now binds `runDir`, and every persist mirrors the state to `<run>/zerodesign-state.json`; `/zd resume <run folder>` loads it in any session (reopening a run turned off). Without a mirror it adopts the folder: mode and depth from `progress.md`, approvals only from gate-log rows marked approved with the owner's verbatim reply, recorded `by: "run-log"`; the first stage without one is current and its gate is reopened by the agent. Resume also records and lists comments saved on the run's boards while no session ran it. Not covered: revisions, picks and answers stay in the files rather than state; a run open in another live session is not locked against a second one.

The manual self-test of the skill's board design finished its template implementation, not an entire six-stage site design. Its private run and exact owner decisions are recorded outside this repo. Start the next development task only after the owner requests it.

## Design repo contract

```
<project>-design/
  AGENTS.md        what the repo owns, commands
  DESIGN.md        YAML token front matter (single value source) + rules: experience · foundations · typography & assets · components & states · layout · content & locales · motion · governance
  taste.md         owner picks → rules, each with the board and pick that proved it
  generated/       tokens.css, tokens.ts, catalog.generated.json from DESIGN.md (design-tokens)
  components/      in the site's framework (Astro components for Astro sites), tokens only
  stories/         Storybook: foundations MDX, component state stories, full-page stories
  llms.txt         index for agents: what to read first, which files own what
  test/            theme.css matches the generator; no colour/size/font literals outside tokens
```

The site depends on it by path (`file:../<project>-design`) until it needs publishing. Changing a value means editing `DESIGN.md`, regenerating, and rebuilding Storybook. Horon keeps its source in TypeScript because Figma feeds it; here the existing `design-tokens`/`design-lint` tooling and the Google Labs design.md format already own that job (lessons.md).

## What carries over

Kept as tools: reference board and capture, palette board, stylescape board, visual QA matrix, animatic recorder, originality check, text-only lint, screen map, design lint. A2UI and the hierarchy check stay in the repo for product screens but are not part of the marketing-site path. Storybook stays the system surface for every project (v0.1.0 briefly replaced it with a hand-built specimen page for static sites; the owner reversed that on 2026-11-28). Components are React so Storybook works for Astro sites too.

## Migration

- `skills/ultradesign` → `skills/zerodesign`; repo folder `projects/ultradesign` → `projects/zerodesign`; installed links under `~/.agents/skills` and `~/.omp/agent/extensions` move with it.
- Env: `ZERODESIGN_MODEL`, `ZERODESIGN_MODELS`, `ZERODESIGN_THINKING_LEVEL`.
- The GitHub repository `tknmaxxer/ultradesign` keeps its name until the owner renames it.
