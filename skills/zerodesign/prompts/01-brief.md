# 1 · Brief

Output: `brief.md` ([template](../assets/templates/brief.md)), the depth, the gate `brief`. Role: Lead. Asking: [asking the owner](../references/asking.md).

1. **Read everything first.** The site repo (`AGENTS.md`, `docs/`, copy files, git log), the live site if any, the brand repo or assets, earlier run folders and decision logs. Fill every fact the material answers. Create the private run folder with `decisions.md` ([template](../assets/templates/decisions.md)).
2. **Ask at most three fact questions, one at a time,** only about what the material leaves open. Typical gaps:
   - who actually arrives (one real person or recent visitor, and what they were doing just before);
   - the one thing that visitor must do or believe before leaving;
   - facts the page needs that no file holds (offer, price stance, proof that exists).

   Do not ask about likes, dislikes, style, colours or reference sites. Taste comes from boards at the next stage. Each question: `zerodesign_checkpoint action:"ask"`, end the turn, then `resolve` with the extraction.
3. **Write `brief.md`.** Label every line fact, inference or hypothesis. Include:
   - the visitor, the one thing they must do, and what success looks like as something you could see or count;
   - the **genre** (what a visitor takes this site for) and the conventions that genre's visitors expect, as lines the owner can correct;
   - the real content inventory (what exists and what is in it) and what is missing; missing facts never get invented into copy;
   - fixed brand constraints (name, fonts, colours, slogan, things not to show) with their source;
   - for a redesign, what the current site already does right, so the redesign keeps it.
4. **State the depth** with `scope`: `full` unless an approved design repo exists and the work is a page or screen on it. Do not ask.
5. **Gate `brief`.** Run `uv run --script <skill-dir>/scripts/brief-board.py <run>/brief.md --lang <language-tag>` (e.g. `ko`, `en`, `ja`, `zh-Hant`). Share the generated `brief.html`; edit `brief.md` and regenerate on revisions. The common canvas owns layout, card movement, zoom, notes, font selection and embedded local screenshots; do not write per-run HTML or CSS. Notes on the canvas are local to the browser, not edits to `brief.md` or approval of this gate.
   - Reason: one line on how the brief follows from the material and answers.
   - Look at: the visitor and their one task; the genre line; the marked hypotheses; what is missing.
   - Question: "틀렸거나 빠진 줄이 있으면 그 줄만 고쳐 주세요. 없으면 진행이라고 해 주세요." (in the owner's language).

While the gate is open, start capturing the reference pool for taste (`reference-board`); it does not depend on the answer.

Done when the owner's reply is resolved into the brief and you can say who visits, what they must do, and what success looks like.
