# 4 · System: the project's design repo

Output: the repo `<project>-design` next to the site repo, its static Storybook on the share, the gate `system`. Role: System (the Lead owns `DESIGN.md`). Needs the approved direction. Plan mode writes `DESIGN.md` and this layout as a proposal and stops; no repo, no gate.

Structure follows [horon-ai/design](https://github.com/horon-ai/design) and [SEED](https://seed-design.io/llms.txt): one value source, generated outputs, components that only use tokens, **Storybook** that shows all of it, an index for agents, tests that fail on drift. The review surface is always Storybook (owner, 2026-11-28); a hand-built specimen page is not a substitute. Read their `DESIGN.md` / foundations for **structure**, never for values.

## Layout

```
<project>-design/
  AGENTS.md          what this repo owns, commands, gotchas (CLAUDE.md symlink)
  llms.txt           index for agents: read order and which file owns what
  DESIGN.md          the contract: YAML token front matter + rules (single value source)
  brief.md taste.md  copied from the run once approved; taste rules are the why behind DESIGN.md
  generated/         tokens.css, tokens.ts, catalog.json (never hand-edited)
  src/components/    React + CSS Modules, tokens only (React also for Astro/static sites: the site renders them to HTML via @astrojs/react, hydrating only interactive ones)
  src/content/       sample copy in each site language, facts from the brief only
  stories/           foundations/*.mdx (colour, type, space, motion, imagery — read generated/catalog.json), components/*.stories.tsx (every reachable state, play functions), pages/*.stories.tsx (each page of the sitemap assembled from components, at full length)
  .storybook/        from the [Storybook template](../assets/templates/storybook/README.md); viewports 390 / 768 / 1440; reduced-motion toolbar
  test/              freshness of generated/, no literals outside DESIGN.md
  package.json       exports the CSS and components; the site depends on it by path
```

Git-init it, mirror the site repo's package manager and runtime, and add `"<project>-design": "file:../<project>-design"` to the site.

## Steps

1. **`DESIGN.md`** in the [Google Labs design.md](https://github.com/google-labs-code/design.md) format, starting from the [contract template](../assets/templates/design-contract.md) and keeping its sections. Values come from the brand the brief recorded and the approved direction, never invented.
   - **Tokens:** literal colours only in `colors.palette`; every other colour is a role named by job (`primary`, `onPrimary`, `text`, `surface`, `stroke`, …) that points at the palette. Type levels carry `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` and `letterSpacing`. `components.*` binds roles to parts with `backgroundColor`/`textColor` pairs for every main surface and action, so contrast is checked, never stated.
   - **Decisions:** `### Taste rules` gives every taste and direction rule its status (`confirmed`, `superseded by <decision>`, `open`); `### Revisions` records every value an owner gate changed (date, owner's words, before → after, derivation). Copy the approval artifacts a rule cites (palette notes, animatic) into the repo so the citation resolves.
   - **Prose:** a countable claim (ratio, character count, contrast, duration) is checked or left out. Motion rows state enter and exit. `## Do's and Don'ts` names at least three refusals with what motivated each.
   - **States:** `### State matrix` is the only source of states, with a row for every component and full story IDs. Every `a11y: { test: 'todo' }` story is listed under `### Accessibility exceptions` with its reason.
2. **Generate and lint** with the installed skill's scripts:

   ```sh
   uv run --script <skill>/scripts/design-tokens DESIGN.md --out generated/tokens.css --ts generated/tokens.ts --catalog generated/catalog.generated.json
   uv run --script <skill>/scripts/design-lint DESIGN.md
   uv run --script <skill>/scripts/design-check .   # after storybook build
   ```

   Wire the same commands into `package.json` (`tokens`, `tokens:check`, `design:check`); `verify` runs `design:check` after `build-storybook`. `design-check` fails when the contract and the repo disagree: palette reach-throughs, incomplete type levels, a component pair under 4.5:1, a missing section or decision table, a state without its story, a component without a matrix row, an unlisted a11y opt-out.
3. **Components.** Only what the brief's page needs: inventory it from the direction's screens. Each takes its values from `generated/tokens.css` custom properties. Document purpose, when not to use it, content bounds, keyboard and focus. States limited to the reachable ones.
4. **Storybook.** Follow the [Storybook template](../assets/templates/storybook/README.md) (versions, addons, Vitest project). Foundations as MDX reading `generated/catalog.json`: colour roles with computed contrast, the type scale in real copy in every site language (including poster/typographic roles), space and radius, motion tokens and named behaviours, imagery rules with the current images. Components: every reachable state as its own story, hover/focus/feedback driven by `play` with real events, a stress story (long words, long Korean lines, empty values, missing image). Pages: one story per sitemap page at full length, so the owner reviews pages, not only parts.
5. **Tests**: `design-check` passes; generated files match `DESIGN.md` (`--check`); no hex/rgb/hsl, raw `px` font sizes or font-family names outside `DESIGN.md` and `generated/` (prove the check fails on a planted literal); `vitest run --project=storybook` passes render, `play` and a11y (`a11y.test: 'error'`) for every story; `storybook build` succeeds. Install the [guard](../assets/templates/guard/README.md) where its stack fits.
6. **`llms.txt`** listing read order (`AGENTS.md` → `DESIGN.md` → `taste.md` → components) and one line per file. `AGENTS.md` states that pages never define values and how to add one (edit `DESIGN.md`, regenerate, rebuild Storybook).
7. **Check** the built Storybook (foundations, component stories, page stories) with the [craft checklist](../references/craft.md) and `visual-qa.py` at 390 and 1440. Serve `storybook-static/` on the share and verify its `iframe.html` and `index.json` load there.
8. **Gate `system`.** Storybook link, page stories at phone and desktop.
   - Reason: how the system carries the approved direction, one line.
   - Look at: headings next to body text; the type in each language; the components in their states; the phone.
   - Question: "폰으로 보시고 혼자 튀거나 어색한 게 있으면 그 위치만 짚어 주세요. 없으면 진행."
   - A flagged element is fixed in `DESIGN.md` or the component, regenerated, re-rendered, and the gate reopened.

Short depth skips this stage; the brief names the approved repo and revision.

Done when Storybook shows every token, reachable state and sitemap page, `design-check` and the tests pass, and the owner approved it.
