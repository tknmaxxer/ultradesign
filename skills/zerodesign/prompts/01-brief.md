# 1 · Brief

Output: `brief.md` ([template](../assets/templates/brief.md)), the depth, the gate `brief`. Role: Lead. Asking: [asking the owner](../references/asking.md).

1. **Find the brand first.** A product's brand often lives outside the repo being designed: a website repo, its design repo, a logo folder. Run `scripts/brand-scan --project <repo> --name <product name> [--name <other spelling>] --out <run>/brand.json`. Open every `DESIGN.md`, token file, mark and site it lists. Whatever the brand already fixes (palette, type, marks and symbols, what the name means) binds every later stage; record it in the brief with its source path.
2. **Read everything else.** The site repo (`AGENTS.md`, `docs/`, copy files, git log), the live site if any, earlier run folders and decision logs. Fill every fact the material answers. Create the private run folder with `decisions.md` ([template](../assets/templates/decisions.md)); in OMP bind it with `zerodesign_checkpoint action:"scope"` and `runDir`, so `/zd resume <run folder>` continues the run from any session.
3. **Ask at most three fact questions, one at a time,** only about what the material leaves open. When `brand.json` has `"found": false`, the first question is where the brand already lives, e.g. "Cataly라는 이름으로 이미 쓰고 있는 사이트, 로고, 색, 디자인 파일이 있으면 어디 있는지 알려 주세요." Point `brand-scan` at the answer and rerun it. Other typical gaps:
   - who actually arrives (one real person or recent visitor, and what they were doing just before);
   - the one thing that visitor must do or believe before leaving;
   - facts the page needs that no file holds (offer, price stance, proof that exists).

   Do not ask about likes, dislikes, style, colours or reference sites; where an existing brand lives is a fact, not taste. Taste comes from boards at the next stage. Each question: `zerodesign_checkpoint action:"ask"`, end the turn, then `resolve` with the extraction.
4. **Write `brief.md`.** Label every line fact, inference or hypothesis. Include:
   - the visitor, the one thing they must do, and what success looks like as something you could see or count;
   - the **shape**: a site or an app ([page](05-page.md) maps sections for one and screens with task flows for the other), and for an app the target devices and how it is installed;
   - the **genre** (what a visitor takes this site for) and the conventions that genre's visitors expect, as lines the owner can correct;
   - the real content inventory (what exists and what is in it) and what is missing; missing facts never get invented into copy;
   - the **Brand** section: what the brand fixes (palette, type, marks and symbols, the name's meaning, slogan, things not to show) with source paths, and what is still open. "None" is allowed only when `brand.json` found nothing and the owner's answer is quoted;
   - for a redesign, what the current site already does right, so the redesign keeps it.
5. **State the depth** with `scope`: `full` unless an approved design repo exists and the work is a page or screen on it. Do not ask.
6. **Gate `brief`.** Run `uv run --script <skill-dir>/scripts/brief-board.py <run>/brief.md --lang <language-tag>` (e.g. `ko`, `en`, `ja`, `zh-Hant`). It refuses to render without `brand.json` beside `brief.md` and shows the brand card under the intro: the palettes, fonts, marks and sites found with their sources, or a highlighted note that nothing was found. Share the generated `brief.html`; edit `brief.md` and regenerate on revisions. The common canvas owns layout, card movement, zoom, notes, font selection and embedded local screenshots; do not write per-run HTML or CSS. Notes on the canvas are local to the browser, not edits to `brief.md` or approval of this gate.
   - Reason: one line on how the brief follows from the material and answers.
   - Look at: the brand card; the visitor and their one task; the genre line; the marked hypotheses; what is missing.
   - Question: "틀렸거나 빠진 줄이 있으면 그 줄만 고쳐 주세요. 없으면 진행이라고 해 주세요." (in the owner's language).

While the gate is open, start capturing the reference pool for taste (`reference-board`); it does not depend on the answer.

Done when the owner's reply is resolved into the brief and you can say who visits, what they must do, what success looks like, and what the brand already fixes.
