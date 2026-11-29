# 5 · Page

Output: a section map, the built page(s) in the site repo, motion with its reduced-motion version; the gate `page`. Roles: Implementation, Motion. Needs the approved system (or, at short depth, the named design repo).

1. **Section map** (`composition.json`, rendered with `screen-map`). Per section:
   - **job**: what the visitor must understand or do here, in one line, traced to the brief;
   - **P1** (the one thing seen first), P2/P3, the one action if any ([hierarchy guide](../references/hierarchy.md));
   - **visual role** that does the job: `image`, `product-ui`, `illustration`, `data`, `typographic`, `scene`. A typographic section is fine when type *is* the visual (a poster line, a large figure); a paragraph under a heading is not a visual role;
   - **motion beat** from `DESIGN.md` (most sections: productive or none; one or two signature moments per page);
   - **responsive rule** at 390 / 768 / 1440 as a rule, not three pictures;
   - the copy keys it reads.

   Vary the section frames: the same "heading → paragraph → three boxes" rhythm twice in a row is a [craft](../references/craft.md) failure. Show the map as a **board** only when it changes the page's story from the brief; otherwise it goes with the page gate.
   For a brand or company site at full depth, the map also covers the **sitemap** (separate pages, each long enough to carry its content; the home page is not the whole site), an **intro loading screen**, **typographic** treatment (key lines composed as type, not body text) and **motion graphics** for plates and transitions (owner, 2026-11-28). These go into `DESIGN.md` and Storybook page stories before the build.
2. **Build the first screen and the brief's key task first,** end to end in the real site with the design repo's components and tokens, real copy and real states (empty, long, error where reachable). Then the remaining sections.
   - Pages define no colour, size, font or easing; a missing value goes into `DESIGN.md`, regenerated, Storybook updated.
   - Motion: one owner per element (CSS or one JS engine), interruption defined, everything gated on `prefers-reduced-motion: no-preference` with the substitute written in `DESIGN.md`.
3. **Check it yourself** before the owner sees it: the full [craft checklist](../references/craft.md) at 390, 768, 1440 and a few widths between; `visual-qa.py`; `text-only-lint` against the map; `animatic` recording of the signature moment; side-by-side of the first screen with the top liked reference. Fix, then recheck.
4. **Gate `page`.** The running page link (share), 390 and 1440 full-page renders, the motion recording.
   - Reason: how the page answers the brief's visitor task, one line.
   - Look at: the first screen on a phone; the key task start to finish; the motion once; one section you are least sure of, named.
   - Question: "실제 방문자처럼 한 번 써 보시고, 걸리는 곳이 있으면 위치만 짚어 주세요. '여기 별로'면 충분합니다. 없으면 진행."
   - "여기 별로" with a location: render a contrast pair for that spot (two or three variants on one axis), as a board, then apply the pick and reopen the gate.

Done when the page passes the craft checklist at all widths, the key task works in every reachable state, and the owner approved it.
