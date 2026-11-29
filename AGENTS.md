# Zerodesign

Zerodesign (formerly Ultradesign) is an Agent Skill and OMP extension that takes an owner who is not a designer from a brief to a shipped frontend that looks made by a skilled studio. Six stages: brief, taste, direction, system, page, polish. The owner points at rendered boards; the skill turns picks into rules, a per-project design repo and the page.

- `skills/zerodesign/SKILL.md` is the workflow source of truth. Its prompts (`prompts/01-brief.md` … `06-polish.md`), references (`asking.md`, `craft.md`, roles, catalog, visual QA, hierarchy, A2UI), templates and scripts travel with the skill.
- Taste is asked only through numbered boards of rendered options with a recommended pick; never ask the owner why. Open questions are for facts only and the adapter rejects menu/yes-no shapes there. Approval is recorded only from the owner's own words.
- `adapters/omp/` is the OMP extension (`zerodesign_checkpoint`, `/zd` owner commands); `scripts/adapters.mjs` installs thin host entry points. Stage and gate IDs in `adapters/omp/workflow.ts` and prompt file names in `skills/zerodesign/prompts/` change together.
- `docs/zerodesign-plan.md` is the design behind v0.1. `docs/lessons.md`, `docs/v0.0.60-plan.md`, `docs/designer-workflow.md`, `docs/workflow-merge.md` and `evals/` are Ultradesign history; keep their old names.
- `README.md` explains installation and invocation.

Run `bun test`, `bun run test:host`, `node tests/visual-qa-smoke.mjs`, `uv run --script tests/a2ui-tools-smoke.py`, `uv run --script tests/design-tools-smoke.py` and `uv run --script tests/v0.0.60-scripts-smoke.py` for the relevant behavior; renderers need `uv` and Playwright Chromium, `animatic` also `ffmpeg`. Validate the skill with `skills-ref validate skills/zerodesign`, run `git diff --check`, and verify relative Markdown links.
