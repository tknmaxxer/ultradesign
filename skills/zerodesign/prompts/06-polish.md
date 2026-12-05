# 6 · Polish

Output: review rounds, the side-by-side board, the evidence ledger, the completion checklist; the gate `polish`. Roles: Independent review (read-only), Implementation (fixes), Lead. Mode `review` runs only the baseline and reports; it never edits.

In standalone review, inspect the running site and its source even without a design repo or run artifacts; name the missing evidence instead of inventing it.

1. **Reviewer.** A subagent that did not build the page drives the browser. Without one, a self-pass labelled **self**. Read `remorsearch-ux-qa` and run its `persona-qa` workflow when installed (record its revision); otherwise run [local visual QA](../references/visual-qa.md) labelled **fallback**. Add `web-design-guidelines` for code-level accessibility review.
2. **Baseline (round 0).** 3–5 concrete visitor tasks from the brief (an app: the map's flows, from their `start`, with each data state opened); desktop, tablet and phone profiles; pointer, touch and keyboard paths. Keep review types apart: visual (the [craft checklist](../references/craft.md) item by item), functional, responsive, accessibility, motion (fast scroll, repeated click, back, resize, reduced motion), performance (lab numbers labelled lab), operational (preview vs deploy, rollback, content updates; reported, not run).

   ```sh
   uv run --script scripts/visual-qa.py --url URL --out <run>/review/visual
   uv run --script scripts/text-only-lint --url URL --map composition.json --widths 390,1440 --out <run>/review/text-only
   uv run --script scripts/originality-check --url URL --reference REF1 --reference REF2 --reference REF3 --width 1440 --out <run>/review/originality
   ```

   `text-only-lint` is for sites; an app runs `hierarchy-check --hierarchy composition.json --screen <id>` per screen instead. Plus the design repo's tests. Findings as element → visitor effect → expected state, with reproduction, device and input.
3. **Fix and replay (rounds 1–3).** The builder fixes confirmed findings at their source (page, component, or `DESIGN.md` and regenerate). Replay the same scenarios. Stop when agreed findings are resolved, a finding survives two rounds, or three rounds have run. Record each round with `zerodesign_checkpoint action:"qa_round"`.
4. **Side-by-side.** Render the shipped page's first screen and one key section (an app: the first screen and the key flow's main screen) at 1440 and 390 next to the owner's liked references at the same crop, without labels, in shuffled order:

   ```sh
   uv run --script scripts/taste-board --items <run>/review/sbs-items.json --widths 1440,390 \
     --shuffle <seed> --number --stage 다듬기 --title "나란히 보기" --out <run>/review/sbs
   ```

   Our screens and URL references are `{"id", "url"}` entries. A reference that exists only as an image (store screenshot, launch post, docs) is `{"id", "image", "frame": 390, "crop": [x, y, w, h]}`: the crop is the screen content inside the device bezel and below the status bar, never the marketing background, so both sides show the same thing at the same width. Open the board and check every crop before using it. `key.json` says which numbers are ours. Then run `originality-check` against each liked reference: a URL as is, an image as its board shot (`--reference <run>/review/sbs/shots/<n>-390.png --width 390`). If you would not bet that a stranger picks ours as the work of a skilled studio, go back to step 3 with the gap written as findings.
5. **Evidence ledger** in `decisions.md`: agent task success, automated checks, owner approvals (quotes), real-user validation (only the owner fills it, with `/zd real-user <note>`; empty is stated as empty). **Completion checklist**: the criteria in [SKILL.md](../SKILL.md#completion-criteria) as met / not met / not done with evidence.
6. **Gate `polish`.** The side-by-side board, the 390 and 1440 renders, a recording of the page in use, the checklist.
   - Reason: what the evidence shows and what it does not.
   - Look at: the side-by-side; the first screen on a phone; lines marked not met or not done.
   - Question: "옆의 레퍼런스들과 나란히 놓고 봤을 때 아직 밀리는 곳이 있으면 짚어 주세요. 없으면 완료."
   - A named spot becomes a contrast-pair board, then a fix, then the gate again.
7. After approval, `complete` with evidence. A later request is a new run.

Done when agreed findings are resolved or recorded, the side-by-side does not lose, and the owner approved.
