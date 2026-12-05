---
name: zerodesign
description: Design and build a frontend that looks made by a professional, for an owner who is not a designer. The owner never has to put taste into words; he points at rendered things. Six stages, each with a gate - brief (facts), taste (numbered boards of real sites and A/B contrast pairs on our own content, turned into rules), direction (three rendered directions, one recommended), system (a per-project design repo with tokens, components, specimen and llms.txt), page (the built page with motion), polish (craft check, independent review, side-by-side with the picked references). Use for frontend design, redesign, implementation or design review.
---

# Zerodesign

<!-- omp-policy:start -->
The owner is not a designer: he points, you design. Ask taste only through numbered boards of rendered things (real sites, or our own content rendered two or three ways), mark your recommended pick, and accept a number or any words as the answer. Never ask him why or ask him to describe taste; when he dislikes something, render contrast pairs that change one thing at a time until his picks isolate the cause, then write the rule into taste.md. Ask open questions only for facts tools cannot find, one at a time. Find the brand before writing the brief (`brand-scan`): what it already fixes (palette, type, marks, the name's meaning) binds every stage and is never re-picked on a board. Work the stages in order (brief, taste, direction, system, page, polish); short depth runs brief, page, polish on an existing design repo. Run the craft checklist before showing anything. Pages take every colour, size, font and motion value from the project's design repo. Never build past an open gate the work depends on. Approval is the owner's own words saying to go ahead.
<!-- omp-policy:end -->

The owner knows what he likes when he sees it and cannot say why. That is normal: taste is tacit. Zerodesign never asks him to explain it. It shows, he points, and the skill turns the pointing into written rules, a design system and a page. The bar is that a stranger would believe a skilled studio made it.

## Modes and depth

- **Implement** (default): all stages for the depth.
- **Plan:** brief, taste, direction, system. The system ends as a written proposal (`DESIGN.md` draft and repo plan); no app or repo changes, no system gate.
- **Review:** the [polish stage](prompts/06-polish.md) as a read-only baseline. Report findings; change nothing.

Depth is stated by the skill during brief, not asked. **Full** for a brand, company, portfolio or landing site, or any project without a design repo. **Short** (`brief → page → polish`) when the project already has an approved design repo and the work is a page or screen on it; the brief names the repo and its revision.

## Stages

| # | Stage | Owner does | Artifact | Gate | Done when |
| --- | --- | --- | --- | --- | --- |
| 1 | [Brief](prompts/01-brief.md) | Answers ≤3 fact questions | `brand.json` from `brand-scan`; `brief.md`: what the brand fixes, visitors, the one thing each must do, real content, constraints, success, facts vs hypotheses | `brief` | You can say who visits, what they must do, what success looks like, and what the brand already fixes |
| 2 | [Taste](prompts/02-taste.md) | Picks on numbered boards | Reference board, contrast-pair boards, `taste.md` | `taste` | Every rule in `taste.md` points to the pick that proved it; no rule is a guess |
| 3 | [Direction](prompts/03-direction.md) | Picks one of three | Three rendered directions on the same real content, motion sketch each, one recommended | `direction` | The three differ in type, layout, image role and motion; the pick is recorded |
| 4 | [System](prompts/04-system.md) | Looks at Storybook | `<project>-design` repo: `DESIGN.md`, tokens → CSS, components with states, Storybook (foundations, states, full pages), `llms.txt`, drift tests | `system` | The specimen renders every token and reachable state; tests pass |
| 5 | [Page](prompts/05-page.md) | Uses the page in a browser; an app on his own device | Section map (site) or screen map with task flows (app), the built page or app, motion with reduced-motion version | `page` | The page passes the craft checklist at 390, 768, 1440 and between; an app's flows work in every data state |
| 6 | [Polish](prompts/06-polish.md) | Final verdict | Independent review rounds, side-by-side with the picked references, evidence ledger | `polish` | The side-by-side does not lose; completion criteria met or gaps named |

## How the owner is asked

Read [asking the owner](references/asking.md) before the first question. In short:

- **Boards for taste.** Every taste decision shows numbered renders, never text-only descriptions. The first reference board collects 1–5 ratings; later boards keep choices and words. Follow the [size and framing rules](references/asking.md#boards). Mark one as recommended and say why in one line.
- **Contrast pairs for "별로".** A dislike with no reason is a complete answer. Find the cause by rendering pairs that differ in one thing (type, size contrast, density, alignment, image role, colour temperature, motion), each on our real content. Two to four pairs usually isolate it.
- **Open questions for facts only.** Who visits, what they must do, what is true about the business. One at a time.
- **Gates show the work.** The artifact, one line on why it fits the brief, up to five things to look at, one question. Any words that say go ahead approve it.

## Quality bar

Two references set the bar and run at every stage that renders something:

- [Craft checklist](references/craft.md): the tells that make a page look amateur or AI-made, each with how to check it. Run it before any board or gate; fix what fails before the owner sees it.
- **Side-by-side.** From direction on, renders sit next to the references the owner picked, at the same width and crop. If ours looks weaker, it is not ready to show.

No single proxy decides quality: not text amount, not motion presence, not the number of sections. Each section has a job (what the visitor must understand or do there) and a visual role that does that job; the checks test the job.

## Per-project design repo

Every project gets its own design repo, `<project>-design`, next to the site repo, following the structure of [horon-ai/design](https://github.com/horon-ai/design) and [SEED](https://seed-design.io/llms.txt) (see [catalog: design systems](references/catalog.md#design-systems)). It is the only place a colour, size, font, radius, shadow or motion value is defined. The site depends on it by path. Layout and rules: [stage 4](prompts/04-system.md).

## OMP checkpoint

Use `zerodesign_checkpoint` when the OMP extension is available. "Redesign my portfolio using Zerodesign" starts a run; "How does Zerodesign work?" and requests to edit this skill do not.

- `start` opens a run from the owner's current chat request before the first stage action. Call it when the owner asks to use Zerodesign on a design task and no unfinished run exists. It uses the same workflow as `/zd`. If a run is already open, continue from its recorded stage and pending item; do not start over.
- `status` reads state. `scope` sets `mode` before the first checkpoint and `depth` during brief; once the private run folder exists, `scope` with `runDir` (absolute) binds it, and every state change is mirrored there as `zerodesign-state.json`.
- `ask` puts one fact question; nothing else may be pending. Closed and menu-shaped questions are rejected here.
- `board` opens one decision: `{ artifact, options: [{id, label}], recommended, question }`. For the first reference board, also send `ratingDirectory` as described in [Taste](prompts/02-taste.md) and share the returned `ratingUrl`. Then end the turn.
- `gate` opens the current stage's gate: `{ id, artifact, reason, lookAt, question }`. Then end the turn.
- `canvas` serves a generated board for [canvas feedback](#run-folder-and-scripts): `{ path }` (absolute HTML path or its directory) returns `canvasUrl`. Each comment arrives as a `zerodesign:canvas-feedback` message that starts a turn; answer it even while an owner reply is pending. `/zd resume` serves the run's boards again.
- The extension captures the owner's typed reply. `resolve` then records: a question as `answered` or `follow_up`; a board as `picked` with `picks` (option IDs), a verbatim `quote` and the `extraction` (the rule the pick supports); a gate as `approved` with a verbatim `quote`, `revise` with the extraction as element → user effect → expected state, or `follow_up`.
- `qa_round` records each review round in polish; `complete` closes a stage with evidence after its gate is approved.
- Owner commands: `/zd [plan|review|implement] [--short] <brief>` explicitly starts a new run; `/zd approve <gate> [words]`, `/zd revise <gate> <feedback>`, `/zd pick <ids…>`, `/zd real-user <note>`, `/zd resume [run folder]`, `/zd status`, `/zd off`. `/zerodesign` is the long form. `/zd resume` shows an unanswered checkpoint without treating it as approved. In the same session it needs no folder; from any other session, `/zd resume <run folder>` continues from `zerodesign-state.json`. A run kept only in files (another host, or begun before it was tracked) is adopted from the folder's `decisions.md`: each gate-log row whose outcome is `approved` and whose reply holds the owner's verbatim words becomes an approval marked `run-log`; mode and depth come from `progress.md`; the first stage without an imported approval is current, and its gate is opened again. Comments left on the run's boards while no session ran it are announced on resume.

**Other hosts:** keep `progress.md` in the run folder (mode and depth, current stage, pending board or gate, completed evidence, the owner's exact words) and read it on resume. Use the same local server and read the submitted `ratings.json` as [Taste](prompts/02-taste.md) describes; it does not inject a chat message. The server prints one JSON line per canvas comment; when the host cannot react to that output, list open comments at the start of each turn. Keep the brief, picks, gate log and evidence ledger in `decisions.md` ([template](assets/templates/decisions.md)).

## Run folder and scripts

Run artifacts (boards, captures, recordings, `decisions.md`) live in a private run folder outside the site repo, served on the share for the owner. `brief.md` and `taste.md` are copied into the design repo once approved.

The skill's own brief, taste (rated and contrast pairs), palette, and direction boards all use the [shared review canvas](assets/templates/board.html) rendered by `scripts/board_canvas.py`. Its fixed identity is a white `#FFFFFF` canvas with a quiet gray dot grid, the [ZeroDesign brand mark](assets/brand/mark.svg), near-black `#111111` type, bundled Noto Sans, and acid lime `#C8FF00` for review and selection. Never generate per-run board HTML/CSS or recolor the captured work. Drag blank space to pan, cards to move them, wheel/pinch to zoom; Fit and Jump recover any card. Added notes and positions live only in the browser for the same board; they do not edit Markdown, evidence or workflow decisions, and nothing is sent to an agent by adding a note. Screenshots and submitted ratings stay authoritative. Keep this identity separate from each project's design direction.

**Canvas feedback.** Serve a board with `node scripts/board-serve.mjs <board.html | board-directory>` (OMP: `action:"canvas"`) and share the printed URL instead of the file. It is loopback-only unless the machine sets `ZERODESIGN_TAILNET_PORT` to its tailnet HTTPS share port (for example `8421`); then the board is routed on that `tailscale serve` share under the same unguessable path, so the owner can comment from a phone in the tailnet, and the route is removed when the server stops. Every card then has a comment button: the owner's comment is saved beside the board (`<board>.feedback.json`) tied to that card's ID. Read open comments with `node scripts/board-feedback.mjs list <board> --open`. When a comment asks for a change, revise the source and re-render the board **at the same path**: generators keep the board's ID there, so notes, positions and comments stay attached, and the open page offers to reload the revision. Then answer each comment with `node scripts/board-feedback.mjs reply <board> <feedback-id> <reply>`; the reply appears on the comment card at once. A comment is the owner's words about one card. It never resolves a pending board or gate and is never a pick, rating or approval; picks and approvals still come only from the conversation.

`scripts/<tool>` means the installed skill's script: resolve the skill directory and call the absolute path. Do not copy scripts into the project. Tools: `brand-scan` (find the brand's existing palette, type, marks and site around the project before the brief), `reference-board` (find real sites in galleries), `taste-board` (same-frame, numbered, unlabelled pick boards for references, contrast pairs and the side-by-side; screenshot references are cropped to their screen), `palette-board`, `stylescape-board` (direction boards), `board-serve.mjs` and `board-feedback.mjs` (serve a board for ratings and comments; list and answer comments), `animatic` (record motion), `visual-qa.py` (viewport matrix), `text-only-lint`, `originality-check`, `screen-map`, `scene-qa`, `design-tokens`, `design-lint`, `design-check` (the design repo keeps every promise its `DESIGN.md` makes), `design-index` (`llms.txt` from `DESIGN.md`). A2UI (`a2ui-validate`, `hierarchy-check`, [guide](references/a2ui.md)) is for product screens only.

## Supporting skills

At a stage start, read the one or two installed skills that fit its work and record what they changed in `decisions.md`:

- Direction and page: `frontend-design` for subject-specific type, imagery and composition.
- Polish: `remorsearch-ux-qa` for browser task review; `web-design-guidelines` for interface-code and accessibility review.
- Motion-heavy pages: `hyperframes-animation` principles may inform choreography; web interaction rules here still win.

A helper does not authorize new scope, another owner interview or skipped checks. A missing skill is recorded as a gap, not claimed.

**Existing libraries first.** Before hand-building a component, interaction, motion system, chart, editor or other behaviour, look for an established library in the project's stack (official docs and repositories; maintenance, licence, size). Prefer headless or unstyled ones, so `DESIGN.md` tokens stay the only values; a library's own theme is not a second value source. Record each need with what was considered, what was chosen and why in `decisions.md` (Libraries). A few lines of code need no dependency.

## Roles

A logical division; a small job runs them in sequence. The Lead owns scope, gates, `brief.md`, `taste.md`, `DESIGN.md` and shared component APIs. Taste and direction, System, Motion, Implementation and Independent review take the stages in [role briefs](references/roles.md). In OMP they are subagents; the reviewer is one that did not build the page.

## Completion criteria

The polish gate reports each as met, not met or not done, with evidence; scope-excluded items are not applicable with the reason.

1. Visitors can do the one thing the brief says they must, on phone and desktop.
2. The page passes the craft checklist at 390, 768, 1440 and between, with real, long and empty content.
3. Every colour, size, font, radius and motion value comes from the design repo; its drift tests pass.
4. Every section has a stated job and a visual role that does it.
5. The side-by-side with the owner's picked references does not lose, and the originality check shows no layout copied from them.
6. Keyboard, focus, labels, contrast and reduced motion reviewed.
7. Shipped motion matches the approved direction sketch and spec; every motion has a reduced-motion version.
8. Media and motion do not block the main action or performance.
9. Preview and deployment differences checked; content updates and rollback exist.
10. AI evaluations and real-user evidence recorded apart; an empty real-user row is stated.

## Guides

[Asking the owner](references/asking.md), [craft checklist](references/craft.md), [role briefs](references/roles.md), [reference catalog](references/catalog.md), [visual QA](references/visual-qa.md), [hierarchy table](references/hierarchy.md), [A2UI](references/a2ui.md). Templates: [brief](assets/templates/brief.md), [taste](assets/templates/taste.md), [decisions](assets/templates/decisions.md), [deconstruction card](assets/templates/deconstruction-card.md), [DESIGN.md](assets/templates/design-contract.md), [assets.json](assets/templates/assets.json).
