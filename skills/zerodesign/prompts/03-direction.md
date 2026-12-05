# 3 · Direction

Output: three rendered directions on the same real content, one recommended, on a stylescape board; the gate `direction`. Roles: Taste and direction, Motion. Needs the approved brief and `taste.md`.

1. **Three directions inside `taste.md`, far apart within it.** Every direction obeys the proven rules; they differ on what the rules leave open: type pairing, layout system, image role, motion register. Not on colour alone. Read and apply `frontend-design` when installed; record what it changed. None copies a reference's layout or signature element. Name each in plain words ("신문 1면", "설계 도면", "조용한 갤러리").
   - **Grow each from the brand.** Give every direction a `brandRoot`: one line on what it grows from in the brief's Brand section (the name's meaning, an existing mark or symbol, the fixed palette or type). Directions differ in how they express the brand, never in whether they keep it; the palette and type the brand fixes are used as they are.
2. **Per direction, build in HTML/CSS (the real medium, not a picture of a page):**
   - **Core rules**, 5–8 lines: type roles, colour roles, grid and density, image role, motion register.
   - **The first screen and one key section** from the brief, with real copy read from the copy source, at 1440 and 390. Real assets where they exist; generated imagery (`generate_image`) only as marked stand-ins, logged in `assets.json`.
   - **Motion sketch, 5–8 s**: the first screen's entrance and one interaction, on a page exposing `window.zdAnimatic = { duration, play(): Promise<void>, settle() }`. Record:

     ```sh
     uv run --script scripts/animatic --url http://127.0.0.1:PORT/a.html --out <run>/dir/a/motion --widths 1440,390
     ```

   - **Palette** from a palette site, not invented (`palette-board`), unless the brand fixes it.
3. **Check before showing.** For each direction: the [craft checklist](../references/craft.md) at both widths; `text-only-lint` with a `composition.json` (`page`, and a `visualRole` per `[data-zd-section]`); `originality-check` against the three liked references; a **side-by-side** of the first screen next to the top liked reference at the same width. Image-only references go through `taste-board` with a crop to their screen, as in [polish](06-polish.md), and their board shots are the `originality-check` references. A direction that looks weaker than the reference beside it is reworked, not shown.
4. **Board.** `directions.json` (with each `brandRoot`, shown first on its card) → `stylescape-board` → board link. `zerodesign_checkpoint action:"board"` with options `a`, `b`, `c` and your recommended one, with the reason tied to `taste.md` in one line. Question: "셋 중 하나를 골라 주세요. 다른 것에서 가져오고 싶은 부분이 있으면 그것도 적어 주세요."
   - A pick plus "b의 글자" → merge, re-render, and show the merged direction alone as a gate.
   - "다 별로" → contrast pairs between the directions on single axes (see [taste](02-taste.md#3--contrast-pairs-on-our-own-content)) before making new ones.
5. **Gate `direction`.** The picked (or merged) direction at 1440 and 390, its motion sketch and its core rules.
   - Look at: what you see first; the type; the motion, played twice; the phone.
   - Question: "이 방향으로 전체를 만들면 됩니까, 아니면 바꿀 곳이 있나요?" Any go-ahead words approve.

Short depth skips this stage: the design repo already carries the direction.

Done when the three directions differ in type, layout, image role and motion, each passes its checks, and the owner's pick is recorded and approved.
