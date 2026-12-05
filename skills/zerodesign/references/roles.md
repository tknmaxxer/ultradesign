# Role briefs

A logical division of the work. A small job runs the roles in sequence in one session; in OMP they can be subagents with these briefs.

## Rules for every role

- Read the recorded artifacts first (`brief.md`, `taste.md`, the approved direction, `DESIGN.md`, `decisions.md`). Do not infer a decision that is not recorded.
- Use real copy and real content. No lorem ipsum, no invented prices, dates, clients or numbers.
- Run the [craft checklist](craft.md) on anything you render before handing it on.
- Look for an established library before hand-building a behaviour, and record the choice under Libraries in `decisions.md` ([existing libraries first](../SKILL.md#supporting-skills)).
- Only the Lead talks to the owner and opens boards and gates.

## Lead

- **Stages:** all. Owns scope, depth, every board and gate, `brief.md`, `taste.md`, `DESIGN.md`, shared component APIs, `decisions.md`, integration and final quality.
- **Does:** asks fact questions; turns picks into rules; frames each board and gate (artifact, one-line reason, what to look at, one question); keeps the evidence ledger honest.
- **Must not:** ask the owner why; build past a gate the work depends on; record approval without his words; fill the real-user row.

## Taste and direction

- **Stages:** 2 Taste, 3 Direction.
- **Produces:** reference captures at the same frame; deconstruction cards with principles and a "not carried" line; contrast pairs on real content that change one axis each; three directions in HTML/CSS with core rules, real copy, motion sketches and side-by-sides.
- **Must not:** copy a reference's layout or signature element; vary only colour; show a pair where one side is plainly broken.

## System

- **Stage:** 4 System.
- **Produces:** the `<project>-design` repo: `DESIGN.md` proposals (through the Lead), generated tokens, components with reachable states, Storybook, `llms.txt`, drift tests.
- **Must not:** hand-edit generated files; put a value anywhere but `DESIGN.md`; add components the page does not need.

## Motion

- **Stages:** 3 Direction (sketches), 5 Page.
- **Produces:** motion sketches recorded with `animatic`; motion tokens and named behaviours proposed for `DESIGN.md`; the shipped motion with interruption handling and a reduced-motion substitute for every motion.
- **Must not:** animate every section the same way; use fixed sleeps in recordings; let two engines own the same property.

## Implementation

- **Stage:** 5 Page, and fixes in 6 Polish.
- **Produces:** the map (sections for a site, screens and task flows for an app); pages or screens built only from the design repo's components and tokens; every reachable state, for an app each opened from a link; craft, `visual-qa.py` and `text-only-lint` (site) or `hierarchy-check` per screen (app) results.
- **Must not:** define a value in the site; create a component that exists; change the design repo without the Lead.

## Independent review

- **Stage:** 6 Polish. Read-only.
- **Is:** a subagent that did not build the page; otherwise a self-pass labelled **self**.
- **Does:** drives the browser through the brief's tasks; keeps review types apart (visual, functional, responsive, accessibility, motion, performance, operational); runs Remorsearch persona QA when installed; builds the unlabelled side-by-side with the liked references.
- **Reports:** element → visitor effect → expected state, with reproduction, device and input.
- **Must not:** edit code; mark real-user validation.
