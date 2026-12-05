# 5 · Page

Output: a map (sections for a site, screens and task flows for an app), the built page(s) or app in the site repo, motion with its reduced-motion version; the gate `page`. Roles: Implementation, Motion. Needs the approved system (or, at short depth, the named design repo).

The brief's **shape** picks the path. A **site** is read top to bottom by visitors who arrive and leave: brand, company, portfolio, landing, docs. An **app** is a set of screens a user returns to and moves between to get tasks done: tabs, lists, chats, sheets, settings. A site with a logged-in tool inside it maps the tool as an app.

1. **Map** (`composition.json`, rendered with `screen-map`). Fields: [hierarchy](../references/hierarchy.md#composition-map-fields).
   - **Site:** `page` is `expressive` or `reading`; one entry per section:
     - **job**: what the visitor must understand or do here, in one line, traced to the brief;
     - **P1** (the one thing seen first), P2/P3, the one action if any ([hierarchy guide](../references/hierarchy.md));
     - **visual role** that does the job: `image`, `product-ui`, `illustration`, `data`, `typographic`, `scene`. A typographic section is fine when type *is* the visual (a poster line, a large figure); a paragraph under a heading is not a visual role;
     - **motion beat** from `DESIGN.md` (most sections: productive or none; one or two signature moments per page);
     - **responsive rule** at 390 / 768 / 1440 as a rule, not three pictures;
     - the copy keys it reads.

     Vary the section frames: the same "heading → paragraph → three boxes" rhythm twice in a row is a [craft](../references/craft.md) failure. For a brand or company site at full depth, the map also covers the **sitemap** (separate pages, each long enough to carry its content; the home page is not the whole site), an **intro loading screen**, **typographic** treatment (key lines composed as type, not body text) and **motion graphics** for plates and transitions (owner, 2026-11-28). These go into `DESIGN.md` and Storybook page stories before the build.
   - **App:** `page` is `product`; one entry per screen and per overlay (sheet, dialog) with its hierarchy table: the task it serves, P1/P2/P3, the one primary action, `frame`, `visualRole` (usually `product-ui`), the enter and exit motion, and `states` from the `DESIGN.md` state matrix. Data states are states: first load, refresh, empty, error, offline or reconnecting, long content, and content that arrives while the user reads (a streaming reply, a new item). `responsive` covers the brief's device widths and what changes at tablet and desktop.
     - **`flows`**: each of the brief's core tasks as the steps a user takes, one action per step, with `start` where the user actually begins (app open, a push notification, a link). A success criterion that counts actions ("two taps") becomes `maxActions`; `screen-map` fails a flow over it. A screen no flow reaches is listed on the board: keep it only if the brief needs it.
   - Show the map as a **board** only when it changes the story from the brief; otherwise it goes with the page gate.
2. **Build the first screen and the brief's key task first,** end to end in the real site or app with the design repo's components and tokens, real copy and real states (empty, long, error where reachable). Then the rest.
   - Pages and screens define no colour, size, font or easing; a missing value goes into `DESIGN.md`, regenerated, Storybook updated.
   - Routing, data fetching, offline caching, motion engines and other app plumbing come from established libraries in the stack, looked up before writing any ([existing libraries first](../SKILL.md#supporting-skills)); record them under Libraries in `decisions.md`.
   - Motion: one owner per element (CSS or one JS engine), interruption defined, everything gated on `prefers-reduced-motion: no-preference` with the substitute written in `DESIGN.md`.
   - **App:** build the shell first (navigation, safe-area insets, dynamic viewport units, the on-screen keyboard over inputs), then the first flow against the real backend. Every state in the map opens from a link (a development-only fixture switch behind the same data interface), so the checks and the owner reach it without breaking the backend. System and browser back close the top overlay before leaving the screen; tab switches keep scroll position and drafts; a notification or link lands on its item. An installable app (PWA) ships its manifest, icons and theme colour and is served over HTTPS (the tailnet share) for install.
3. **Check it yourself** before the owner sees it: the full [craft checklist](../references/craft.md) at 390, 768, 1440 and a few widths between; `visual-qa.py`; `animatic` recording of the signature moment; side-by-side of the first screen with the top liked reference. Fix, then recheck.
   - **Site:** `text-only-lint` against the map.
   - **App:** `hierarchy-check --url <screen state link> --hierarchy composition.json --screen <id>` for every screen and overlay at the brief's device widths, with each table item's `locate` (role and accessible name, or `data-testid`) and the screen's `surface` landmark ([hierarchy](../references/hierarchy.md#what-the-checks-enforce)). `visual-qa.py --width` adds the brief's device widths. Drive every flow by touch emulation and by keyboard, opening each data state on the way; check the [mobile constraints](../references/visual-qa.md) (insets, keyboard over the input, orientation, thumb reach). Emulation is labelled lab, never device.
4. **Gate `page`.** The running page or app link (share), 390 and 1440 full-page renders (an app: every screen at the main device width), the motion recording.
   - Reason: how the page or app answers the brief's task, one line.
   - Look at: the first screen on a phone; the key task start to finish; the motion once; one section or screen you are least sure of, named.
   - Question (site): "실제 방문자처럼 한 번 써 보시고, 걸리는 곳이 있으면 위치만 짚어 주세요. '여기 별로'면 충분합니다. 없으면 진행."
   - **App:** the owner uses it on his own device: the share link, installed to the home screen when it is installable. Decisions taste held for a device test (`decisions.md`) are settled here: their variants as live links on one board before the gate. Question: "폰에 설치해서 평소처럼 한 번 써 보시고, 걸리는 곳이 있으면 화면과 위치만 짚어 주세요. '여기 별로'면 충분합니다. 없으면 진행." His run on the device is recorded as owner device evidence, apart from lab checks.
   - "여기 별로" with a location: render a contrast pair for that spot (two or three variants on one axis), as a board, then apply the pick and reopen the gate.

Done when the page passes the craft checklist at all widths, the key task works in every reachable state (an app: every flow, by touch and keyboard, with every data state opened), and the owner approved it.
