# 2 · Taste

Output: a reference board, one or more contrast-pair boards, `taste.md` ([template](../assets/templates/taste.md)), the gate `taste`. Role: Taste and direction. Needs the approved brief.

The owner cannot say what he likes; he can point at it. This stage turns pointing into rules a builder can follow. Every rule in `taste.md` cites the pick that proved it. A rule you could not prove with a pick is a hypothesis and is labelled so.

## 1 · Reference board

1. **Capture 12–20 real, shipped sites**: mostly the brief's genre done at a high level, plus 3–4 from outside the genre whose craft is obvious (a type foundry, an architecture studio, an editorial site). Sources per [catalog](../references/catalog.md). For a redesign, add the **current site** unlabelled among them.

   Find candidates with `reference-board` (galleries; the owner's logged-in Chrome over `--cdp` where needed, access stops recorded as gaps) and your own knowledge of the genre's best work. Then capture the chosen pool in one frame:

   ```sh
   scripts/taste-board --items <run>/taste/r1-items.json --out <run>/taste/r1 \
     --shuffle <seed> --number --ratings --title "R1" --question "<the board question>"
   ```

2. **Same frame for all:** `taste-board` captures the first viewport at 1440 and 390 after fonts and animations settle, shuffles, and shows numbers only; `key.json` keeps the mapping. The shared canvas supports panning, zooming, fit, numeric card navigation, moving cards and adding local notes without altering the scores. The owner reacts to the page, not the brand. Open the board yourself before showing it.
3. **Run the [craft checklist](../references/craft.md) on the board itself**: drop captures that are broken, cookie-walled or mid-animation.
4. **Board.** Use a fresh output directory. Ask the owner to rate any number of cards and submit; no explanation or minimum number of positive scores is required. Recommend one in the message, with one line on why.
   - **OMP:** Register the numbered captures together with `zerodesign_checkpoint action:"board"` and `board.ratingDirectory` set to the absolute output directory. Share the returned `ratingUrl`, not `index.html`. The owner opens it in a browser on the same computer, or on any of his tailnet devices when `ZERODESIGN_TAILNET_PORT` is set. `/zd resume` reopens a pending rating board after a restart. Submission closes that board and records scores in the current workflow; it never approves the taste gate.
   - **Other hosts:** Run `node <skill-dir>/scripts/board-serve.mjs <absolute-output-directory>` as a local background service. Share the printed URL and wait for the owner to submit. On the next turn, read that directory's `ratings.json`; its `boardId` must match `key.json`'s `ratingId`. Do not infer a submission from a missing file. No native chat message is sent.
   - **Record:** Cite `ratings.json` in `decisions.md` and `taste.md`. Ratings `4–5` suggest directions to explore, `1–2` mark what to avoid, and `3` is neutral. Unrated cards have no score. Ratings are evidence about a whole screen, not proof of a particular design rule.

## 2 · Read the picks

Compare the high and low ratings that actually exist. Work through the axes in [craft.md](../references/craft.md#axes): type, layout, image role, colour, detail, and motion. Write a [deconstruction card](../assets/templates/deconstruction-card.md) for up to three highly rated references; if none is rated highly, do not name a winner. Each inferred preference is a **hypothesis** until contrast pairs on our own content test it.

## 3 · Contrast pairs on our own content

Prove the hypotheses on the owner's real content, because a liked reference can be liked for its product, not its design.

1. Take the brief's first screen with **real copy**, in the brand's fixed palette and type. Never build a pair on an axis the brief's Brand section fixes, and never write a rule that contradicts it: a reference liked for its colour does not override the brand. For each of the 3–4 strongest hypotheses, render a pair that changes **only that axis**: same copy, same everything else. Label `1a / 1b`, `2a / 2b`, …
2. Run the craft checklist on every variant. A pair where one side is simply worse made teaches nothing; both sides must be competent.
3. One board holds all pairs (up to 9 options): `scripts/taste-board --item 1a <url> --item 1b <url> … --out <run>/taste/p1`. Question: "줄마다 더 나은 쪽 하나씩 골라 주세요. 둘 다 별로면 '둘 다 별로'라고 적어 주세요." Resolve `picked` with the chosen IDs.
4. **"둘 다 별로" or "다 별로"**: do not ask why. The axis was the wrong one, or both sides share a flaw. Render the next pair on a different axis, or a third option that removes the shared trait. Two to four rounds usually isolate it. Stop after four boards in this stage and write what you have, marking unresolved axes.

## 4 · `taste.md` and gate

1. Write `taste.md`: per axis, the rule ("Display type is a high-contrast serif at 3–4× the body size"), the evidence (board and pick IDs, thumbnails), and the opposite to avoid. Add **dislike rules** from the disliked set. Unproved hypotheses stay labelled.
2. **Gate `taste`.** Render `taste.md` with each rule beside its winning and losing thumbnails.
   - Reason: one line on what the picks consistently show.
   - Look at: the rules with their thumbnails; the dislike rules; the unproved hypotheses.
   - Question: "이 규칙대로 만든다고 생각했을 때 아닌 것 같은 줄이 있으면 번호만 짚어 주세요. 없으면 진행."
   - A flagged rule gets a new contrast pair, not an explanation request.

Done when every rule cites a pick and the owner has approved the set.
