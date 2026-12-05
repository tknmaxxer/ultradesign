# Zerodesign v0.1.0

[한국어](#한국어) · [English](#english)

Formerly Ultradesign (v0.0.10–v0.0.60). Why it changed: [docs/zerodesign-plan.md](docs/zerodesign-plan.md).

## 한국어

디자이너가 아닌 사람이 "실력 있는 스튜디오가 만든 것 같은" 사이트를 얻는 워크플로우입니다. 취향을 말로 설명하라고 하지 않습니다. 에이전트가 실제 사이트와 우리 콘텐츠로 만든 시안을 번호 붙여 보여 주면, 사용자는 번호로 고릅니다. "별로"라고만 해도 됩니다. 에이전트가 한 가지씩만 다른 비교 시안을 만들어 원인을 찾고, 고른 결과를 규칙으로 적습니다.

### 시작하기

작업할 프로젝트에서 설치한 뒤 하네스를 다시 열어 주세요.

```sh
node /path/to/zerodesign/scripts/adapters.mjs install omp --scope project
```

`omp` 대신 `claude`, `codex`, `antigravity`, `opencode`, `cursor`, `gemini`를 쓸 수 있습니다. `--scope user`는 사용자 범위입니다. 한 OMP 세션에서만 쓰려면 `omp -e /path/to/zerodesign`.

```text
Zerodesign으로 itsachar.com 회사 사이트를 디자인해줘. 카피는 src/copy에 있어.
```

OMP에서는 위처럼 말로 요청하면 시작합니다. 진행 중인 실행은 같은 세션에서 이어가고, `/zd resume`으로 대기 중인 질문이나 보드를 다시 볼 수 있습니다. 다른 세션에서는 `/zd resume <실행 폴더>`로 이어갑니다. 다른 호스트에서 파일로만 진행한 실행도 그 폴더의 `decisions.md` 승인 기록과 `progress.md`로 이어받습니다. 명령으로 새 실행을 열려면 `/zd <요청>`을 씁니다(Codex는 `$zd`). `계획만`은 브리프·취향·방향·시스템 제안까지, `리뷰`는 현재 사이트의 검토 결과만 냅니다. `--short`는 이미 승인된 디자인 레포 위에서 페이지만 만들 때 씁니다.

### 진행 순서

1. **브리프.** 자료를 먼저 다 읽고, 도구로 알 수 없는 사실만 최대 세 번 묻습니다. 취향은 묻지 않습니다.
2. **취향.** 실제 사이트 12–20곳을 같은 크기로 캡처한 보드에서 원하는 카드만 1–5점으로 평가하고 로컬에서 제출합니다. 이어서 우리 콘텐츠로 한 가지씩만 다른 시안 쌍(글꼴, 정렬, 이미지 역할, 모션 …)을 고릅니다. 결과는 근거가 붙은 규칙 `taste.md`.
3. **방향.** 규칙 안에서 서로 다른 세 방향을 실제 HTML로 만들고 하나를 추천합니다. 하나를 고르거나 섞습니다.
4. **시스템.** 프로젝트마다 `<project>-design` 레포: `DESIGN.md`(값의 유일한 출처) → 생성된 토큰, React 컴포넌트, Storybook(기초·상태·페이지 전체), `llms.txt`, 드리프트 테스트. [horon-ai/design](https://github.com/horon-ai/design)과 [SEED](https://seed-design.io/llms.txt) 구조를 따릅니다.
5. **페이지.** 사이트맵의 페이지를 각각 따로, 충분한 길이로 만듭니다. 섹션마다 할 일과 시각 역할이 있고, 디자인 레포의 토큰·컴포넌트만 씁니다. 회사·브랜드 사이트는 인트로 로딩, 타이포그래피 연출, 모션그래픽을 반드시 다룹니다. 모션 줄이기 버전 포함.
6. **폴리시.** 만들지 않은 검토 에이전트의 브라우저 검토, 그리고 고른 레퍼런스와 라벨 없이 나란히 놓은 비교. 밀리면 끝나지 않습니다.

무엇이든 보여 주기 전에 [크래프트 체크리스트](skills/zerodesign/references/craft.md)(아마추어·AI 티)를 먼저 통과시킵니다.

### 답하는 법

보드에는 번호로, 게이트에는 아무 말로 답하면 됩니다. "진행", "좋아"는 승인이고, "여기 별로"는 위치만 짚으면 됩니다.

브리프·취향 평가·A/B 비교·팔레트·방향 보드는 동일한 흰색 무한 캔버스를 사용합니다. 빈 곳을 드래그해 화면을 이동하고 카드를 드래그해 배치를 바꾸거나 메모 카드를 추가합니다. 위치와 메모는 같은 브라우저의 같은 보드에 저장되며 에이전트에 전달되지 않습니다. 취향 보드의 평가 제출만 `ratings.json`에 기록되고, OMP는 해당 점수를 현재 체크포인트에도 기록합니다. 평가 제출은 게이트 승인이 아닙니다.

에이전트가 준 보드 주소로 열면 카드마다 "의견" 버튼이 생깁니다. 보낸 의견은 해당 카드에 연결되어 에이전트에게 전달되고, 답변은 같은 의견 카드에 바로 표시됩니다. 에이전트가 보드를 수정하면 "다시 불러오기" 버튼이 나타나며, 배치와 메모와 의견은 그대로 유지됩니다. 의견은 선택이나 승인으로 기록되지 않습니다. 진행이나 선택은 지금처럼 채팅으로 답합니다. `ZERODESIGN_TAILNET_PORT`(예: `8421`)를 설정하면 보드 주소가 tailnet 공유 주소가 되어 휴대폰에서도 의견과 평가를 보낼 수 있습니다.

```text
/zd pick 3 7 12
/zd approve direction 이걸로 가자
/zd revise page 첫 화면 제목이 너무 약해
/zd real-user 거래처 두 곳이 메일로 문의함
/zd status · /zd resume · /zd resume ~/dev/projects/app/design-runs/app-20261205 · /zd off
```

## English

A workflow for an owner who is not a designer to get a site that looks made by a skilled studio. He is never asked to describe taste. The agent shows numbered boards of real sites and of our own content rendered different ways; he points. "I don't like it" is a full answer: the agent renders pairs that change one thing at a time until his picks isolate the cause, and writes it down as a rule.

Install as above; use `/zd` or `/zerodesign` (`$zd` in Codex). Stages: **brief** (facts only) → **taste** (reference board, contrast pairs, `taste.md`) → **direction** (three rendered directions, one picked) → **system** (a per-project design repo: `DESIGN.md`, generated tokens, React components, Storybook with foundations, states and full pages, `llms.txt`, drift tests) → **page** (built only from the design repo, with motion) → **polish** (independent browser review and an unlabelled side-by-side with the picked references). `plan` stops at a written system proposal; `review` runs a read-only polish baseline; `--short` builds a page on an existing design repo.

OMP: a plain chat request to use Zerodesign starts the workflow through `zerodesign_checkpoint` (`status`, `start`, `scope`, `ask`, `board`, `gate`, `resolve`, `qa_round`, `complete`). `/zd resume` shows the pending checkpoint in the same session; `/zd resume <run folder>` continues from any session through the folder's `zerodesign-state.json`, or adopts a run kept only in files from its `decisions.md` gate log and `progress.md`. Owner commands: `/zd pick <ids>`, `/zd approve <gate> [words]`, `/zd revise <gate> <feedback>`, `/zd real-user <note>`, `/zd resume [run folder]`, `/zd status`, `/zd off`. Gates: `brief`, `taste`, `direction`, `system`, `page`, `polish`. Stage routing: `ZERODESIGN_MODEL`, `ZERODESIGN_THINKING_LEVEL`, `ZERODESIGN_MODELS='{"polish":{"model":"provider/judge","thinkingLevel":"high"}}'`. Without them the session's model is kept. Ultradesign sessions are not restored; start a new run.

## Tools

Run from the checkout, or from the installed skill's `scripts/` with `uv run --script`.

```sh
skills/zerodesign/scripts/brand-scan --project ~/dev/projects/app --name Cataly --out /path/to/run/brand.json
uv run --script skills/zerodesign/scripts/brief-board.py /path/to/run/brief.md  # needs brand.json beside it
scripts/reference-board 'company site studio' --kind mood --platform web --screenshot
skills/zerodesign/scripts/taste-board --items refs.json --out taste/r1 --shuffle 7 --number --ratings
scripts/palette-board --input palettes.json --out palette.html
scripts/stylescape-board --input directions.json --out board/index.html
scripts/animatic --url http://127.0.0.1:4321/a.html --out out/animatic --widths 1440,390
scripts/design-tokens DESIGN.md --out generated/tokens.css --ts generated/tokens.ts --catalog generated/catalog.generated.json
scripts/design-lint DESIGN.md
skills/zerodesign/scripts/design-check path/to/project-design   # after storybook build
skills/zerodesign/scripts/design-index path/to/project-design    # writes llms.txt; --check in verify
scripts/screen-map composition.json --out map/index.html   # app maps (page product) also need task flows
scripts/hierarchy-check --url 'http://127.0.0.1:5173/inbox?state=empty' --hierarchy composition.json --screen inbox --width 390 --out qa/inbox-empty
scripts/text-only-lint --url http://127.0.0.1:4321/ --map composition.json --widths 390,1440 --out qa/text-only
scripts/originality-check --url http://127.0.0.1:4321/ --reference https://example.org/ --width 1440 --out qa/originality
scripts/taste-board --items sbs-items.json --widths 1440,390 --shuffle 3 --number --stage 다듬기 --out review/sbs   # image refs: {"id","image","frame":390,"crop":[x,y,w,h]}
scripts/originality-check --url http://127.0.0.1:5173/ --reference review/sbs/shots/2-390.png --width 390 --out qa/originality-image
```

The Storybook template (`skills/zerodesign/assets/templates/storybook`) is the system stage's review surface. A2UI (`a2ui-validate`, `hierarchy-check`) remains for product screens. `animatic` and `scene-qa` need Playwright Chromium; `animatic` also needs `ffmpeg`. With the owner's permission, `reference-board --cdp http://127.0.0.1:9222` uses his logged-in Chrome; access stops are recorded, not bypassed. Keep boards and captures private.

For OMP, pass the generated output directory as `board.ratingDirectory` and open the returned `ratingUrl`. Other hosts, including Codex, Antigravity and Claude Code, can run `node <skill-dir>/scripts/board-serve.mjs <board-directory>` and open its printed URL. Both are loopback-only unless `ZERODESIGN_TAILNET_PORT` is set (below), and save `ratings.json`; OMP also records the submission in the active checkpoint. Other hosts read the receipt on the next turn rather than receiving a chat message. Keep the local URL private. A submission is not a taste-stage approval.

Any canvas board can collect comments the same way. Serve it with `node <skill-dir>/scripts/board-serve.mjs <board.html | board-directory>` (OMP: `zerodesign_checkpoint action:"canvas"` with `canvas.path`, which returns `canvasUrl`). Each card gets a comment button; a comment is saved in `<board>.feedback.json` with the card's ID. OMP records it and starts an agent turn; other hosts watch the server's JSON output lines or run `node <skill-dir>/scripts/board-feedback.mjs list <board> --open`. The agent re-renders the board at the same path and answers with `board-feedback.mjs reply <board> <feedback-id> <reply>`, which writes `<board>.replies.json`. The open page shows the reply at once and offers to reload the revised board, keeping positions, notes and comments. Comments are not picks, ratings or approvals.

To review from a phone, set `ZERODESIGN_TAILNET_PORT` to the HTTPS port of this machine's tailnet share (`tailscale serve`, tailnet only, never Funnel), for example `export ZERODESIGN_TAILNET_PORT=8421` in the environment OMP or the server starts from. Each served board is then routed on `https://<machine>.<tailnet>.ts.net:8421/<unguessable-id>/`, the returned URL points there, and the route is removed when the server stops. The server accepts a request only with the Host and Origin of the entry point it came through. A server killed without a signal (SIGKILL) leaves its route behind; remove it with `tailscale serve --https=<port> --set-path=/<id> off`.

Brief, taste/contrast, palette and direction boards render from one [canvas template](skills/zerodesign/assets/templates/board.html). Each uses the same white dotted canvas, dark type, movable cards, image enlargement, fit and jump controls, and editable note cards. Drag empty space to pan; wheel or pinch to zoom. Card positions and notes persist in the same browser for the same board, including after it is re-rendered at the same path or served again, not across devices or in the Markdown/JSON source. Only the taste board's explicit rating submission writes `ratings.json`, and only a sent comment writes `<board>.feedback.json`; notes do not submit or approve anything. The renderer embeds its style, interaction code, mark and the needed glyphs from Noto Sans for Latin, Greek, Cyrillic, Korean, Japanese, simplified and traditional Chinese, Arabic, Devanagari, Thai, and Hebrew. Set `brief-board.py --lang` to the document language so it chooses the appropriate shared CJK glyphs. Unbundled glyphs, including newly typed ones, use the browser's fallback. Fonts come from the [pinned Google Fonts source](https://github.com/google/fonts/tree/4662aa00aa3cbe69de11428b65ead922c2ab9683/ofl) and ship with their [SIL Open Font License](skills/zerodesign/assets/fonts/OFL.txt).

Details: [workflow](skills/zerodesign/SKILL.md) · [asking the owner](skills/zerodesign/references/asking.md) · [craft checklist](skills/zerodesign/references/craft.md) · [role briefs](skills/zerodesign/references/roles.md) · [source catalog](skills/zerodesign/references/catalog.md) · [lessons from Ultradesign](docs/lessons.md).

## Verification

```sh
bun test
bun run test:host
node tests/visual-qa-smoke.mjs
uv run --script tests/a2ui-tools-smoke.py
uv run --script tests/board-canvas-smoke.py
uvx --from skills-ref agentskills validate skills/zerodesign
git diff --check
```

The [historical evals](evals/README.md) measure Ultradesign v0.0.10–v0.0.50, not Zerodesign.
