# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright==1.65.1"]
# ///
"""Exercise the shared canvas through the public generators and local rating server."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import urllib.request

from playwright.sync_api import expect, sync_playwright


TOOLS = Path(__file__).resolve().parents[1] / "skills/zerodesign/scripts"


class BoardCanvas(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="zd-canvas-")
        cls.root = Path(cls.temp.name)
        cls.playwright = sync_playwright().start()
        cls.chromium = os.environ.get("ZD_CHROMIUM_PATH") or shutil.which("google-chrome") or shutil.which("chromium")
        cls.browser = cls.playwright.chromium.launch(executable_path=cls.chromium)
        page = cls.browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_content("<body style='background:#dde5ee'><h1>Reference screenshot</h1></body>")
        page.screenshot(path=str(cls.root / "screen.png"))
        page.set_viewport_size({"width": 390, "height": 844})
        page.screenshot(path=str(cls.root / "mobile.png"))
        page.close()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.temp.cleanup()

    def cli(self, tool, *args, expected=0):
        result = subprocess.run(["uv", "run", "--script", str(TOOLS / tool), *map(str, args)],
                                capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        return result

    def brief(self, source, lang):
        """brief-board needs a brand-scan record beside brief.md; these boards have no brand sources."""
        if not (source.parent / "brand.json").exists():
            project = source.parent / "no-brand-project"
            project.mkdir()
            self.cli("brand-scan", "--project", project, "--name", "Zyxqvbrand", "--out", source.parent / "brand.json")
        return self.cli("brief-board.py", source, "--lang", lang)

    def open(self, page, url):
        page.goto(url)
        page.locator(".world.ready > .node").first.wait_for(state="visible", timeout=10000)
        self.assertEqual(page.locator(".viewport").evaluate("(n) => getComputedStyle(n).backgroundColor"), "rgb(255, 255, 255)")
        self.assertTrue(page.locator(".brand-mark").evaluate("(n) => n.complete && n.naturalWidth > 0"))

    def fit_check(self, page):
        page.locator("[data-fit]").click()
        self.assertTrue(page.evaluate("""() => [...document.querySelectorAll('.node')].every(n => {
          const r = n.getBoundingClientRect();
          return r.left >= -1 && r.right <= innerWidth+1 && r.top >= 60 && r.bottom < innerHeight-55;
        })"""))

    def add_note(self, page, title, body):
        page.locator("#add-card").click()
        page.locator("#note-editor input").fill(title)
        page.locator("#note-editor textarea").fill(body)
        page.locator("#note-editor button[type=submit]").click()
        self.assertEqual(page.locator(".note-card .frame p").text_content(), body)

    def drag(self, page, locator, dx, dy):
        box = locator.bounding_box()
        self.assertIsNotNone(box)
        x, y = box["x"]+box["width"]/2, box["y"]+box["height"]/2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x+dx, y+dy, steps=6)
        page.mouse.up()

    def test_brief_editable_canvas_and_multilingual_source(self):
        source = self.root / "brief.md"
        source.write_text("# 취향 보드\n\n레퍼런스를 비교한다.\n\n## 현재 보드\n\n"
                          '![Desktop](screen.png "데스크톱")\n\n![Mobile](mobile.png "모바일")\n\n'
                          "## 사용자\n\n**사실.** 한국어 日本語 中文 العربية.\n\n## 검증\n\n세 개를 제출한다.\n",
                          encoding="utf-8")
        self.brief(source, "ko")
        url = source.with_suffix(".html").as_uri()
        page = self.browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            self.open(page, url)
            self.assertEqual(page.locator(".node").count(), 5)
            expect(page.locator("#brand .brand-alert")).to_be_visible()
            self.assertTrue(page.locator(".media-card img").evaluate_all("(images) => images.every(i => i.naturalWidth > 0)"))
            camera = page.locator("#world").evaluate("(n) => n.style.transform")
            neighbor = page.locator("#section-2").evaluate("(n) => n.style.top")
            before = page.locator("#intro").evaluate("(n) => n.offsetLeft")
            self.drag(page, page.locator("#intro .move-handle"), 84, 40)
            self.assertGreater(page.locator("#intro").evaluate("(n) => n.offsetLeft"), before)
            self.assertEqual(page.locator("#world").evaluate("(n) => n.style.transform"), camera)
            self.assertEqual(page.locator("#section-2").evaluate("(n) => n.style.top"), neighbor)
            page.mouse.move(1200, 45)
            page.mouse.down()
            page.mouse.move(1280, 55, steps=5)
            page.mouse.up()
            self.assertNotEqual(page.locator("#world").evaluate("(n) => n.style.transform"), camera)
            self.add_note(page, "검토 메모", "추가 <tag> 내용")
            self.assertEqual(page.locator(".note-card .frame tag").count(), 0)
            page.locator(".note-edit").click()
            page.locator("#note-editor textarea").fill("수정한 내용")
            page.locator("#note-editor button[type=submit]").click()
            positions = self.positions(page)
            self.open(page, url)
            self.assertEqual(page.locator(".note-card .frame p").text_content(), "수정한 내용")
            self.assertEqual(self.positions(page), positions)
            self.fit_check(page)
            for width in (320, 390, 768, 1440):
                page.set_viewport_size({"width": width, "height": 900})
                self.assertTrue(page.evaluate("""() => {
                  const dock = document.querySelector('.dock').getBoundingClientRect();
                  const zoom = document.querySelector('.zoom-panel').getBoundingClientRect();
                  const [left,right] = [...document.querySelectorAll('.toolbar-group')].map(n=>n.getBoundingClientRect());
                  return document.documentElement.scrollWidth === innerWidth && dock.right <= zoom.left && left.right <= right.left && right.right <= innerWidth;
                }"""))
            page.locator("#jump").select_option("section-1")
            page.get_by_role("button", name="데스크톱 전체 캡처 보기").click()
            self.assertTrue(page.locator("#picture").evaluate("(d) => d.open && d.querySelector('img').naturalWidth===1440"))
            page.keyboard.press("Escape")
            self.assertFalse(page.locator("#picture").evaluate("(d) => d.open"))
            self.assertEqual(errors, [])
        finally:
            page.close()
        source.write_text("# 日本語\n\n確認\n\n## 中国語\n\n繁體字、字体。\n", encoding="utf-8")
        self.brief(source, "ja")
        self.assertIn("ZD Noto Sans JP", source.with_suffix(".html").read_text(encoding="utf-8"))

    def test_generated_rating_board_submits_three_and_preserves_skips(self):
        target = self.root / "rating"
        fixtures = []
        for index, color in enumerate(("#dae9f4", "#dbe9dc", "#f4e6da", "#ece0f3"), start=1):
            path = self.root / f"ref-{index}.html"
            path.write_text(f'<body style="background:{color};font:32px sans-serif"><h1>Reference {index}</h1></body>')
            fixtures.extend(["--item", str(index), path.as_uri()])
        args = [*fixtures, "--out", target, "--number", "--ratings", "--title", "취향 평가",
                "--question", "원하는 후보에 점수를 매겨 주세요.", "--settle", "100"]
        if self.chromium:
            args.extend(["--chromium-path", self.chromium])
        self.cli("taste-board", *args)
        server = subprocess.Popen(["node", str(TOOLS / "board-serve.mjs"), str(target)],
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            url = server.stdout.readline().strip()
            self.assertTrue(url.startswith("http://127.0.0.1:"))
            page = self.browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            try:
                self.open(page, url)
                self.assertEqual(page.locator(".candidate").count(), 4)
                self.assertEqual(page.locator("#rated-count").text_content(), "0/4")
                page.locator("#jump").select_option("o-1")
                # Scoring controls must not start a card drag or alter layout.
                before = page.locator("#o-1").evaluate("(n) => n.style.left")
                control = page.locator('input[name="1"][value="5"]')
                self.assertGreaterEqual(control.bounding_box()["width"], 44)
                control.check()
                self.assertEqual(page.locator("#o-1").evaluate("(n) => n.style.left"), before)
                self.add_note(page, "평가 메모", "제출 대상 아님")
                for candidate, rating in [(2, 2), (4, 4)]:
                    page.locator("#jump").select_option(f"o-{candidate}")
                    page.locator(f'input[name="{candidate}"][value="{rating}"]').check()
                self.assertEqual(page.locator("#rated-count").text_content(), "3/4")
                page.locator('#ratings button[type=submit]').click()
                expect(page.locator('#ratings [role=status]')).to_have_text("저장됨")
                receipt = json.loads((target / "ratings.json").read_text())
                self.assertEqual(receipt["ratings"], {"1": 5, "2": 2, "4": 4})
                self.assertEqual(receipt["boardId"], json.loads((target / "key.json").read_text())["ratingId"])
                self.open(page, url)
                expect(page.locator('#ratings [role=status]')).to_have_text("저장됨")
                self.assertEqual(page.locator("#ratings input:checked").count(), 3)
                self.assertEqual(page.locator('input[name="3"]:checked').count(), 0)
                self.assertEqual(page.locator("#ratings input:disabled").count(), 20)
                self.assertEqual(page.locator(".note-card .frame p").text_content(), "제출 대상 아님")
                self.assertEqual(errors, [])
            finally:
                page.close()
        finally:
            server.terminate()
            server.wait(timeout=5)
            server.stdout.close()
            server.stderr.close()

    def serve(self, board, share_port=None):
        env = {**os.environ, "ZERODESIGN_TAILNET_PORT": share_port} if share_port else {
            key: value for key, value in os.environ.items() if key != "ZERODESIGN_TAILNET_PORT"}
        server = subprocess.Popen(["node", str(TOOLS / "board-serve.mjs"), str(board)],
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)
        url = server.stdout.readline().strip()
        self.assertTrue(url.startswith("https://" if share_port else "http://127.0.0.1:"), server.stderr.read() if not url else url)
        return server, url

    def stop(self, server):
        server.terminate()
        server.wait(timeout=5)
        server.stdout.close()
        server.stderr.close()

    def positions(self, page):
        return dict(page.locator(".node").evaluate_all("(nodes) => nodes.map(n => [n.id,[n.style.left,n.style.top]])"))

    def post(self, url, body, origin=None):
        request = urllib.request.Request(url + "feedback", data=json.dumps(body).encode(), method="POST", headers={
            "Content-Type": "application/json", "Origin": origin or url[:url.index("/", 7)]})
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status
        except urllib.error.HTTPError as error:
            return error.code

    def test_served_board_feedback_round_trip_across_revision_and_restart(self):
        folder = self.root / "feedback"
        folder.mkdir()
        source = folder / "brief.md"
        source.write_text("# 피드백 보드\n\n카드 의견을 확인한다.\n\n## 방문자\n\n원래 문장입니다.\n\n## 성공\n\n연락한다.\n",
                          encoding="utf-8")
        self.brief(source, "ko")
        board = folder / "brief.html"
        board_id = board.read_text(encoding="utf-8").split('data-board="')[1].split('"')[0]
        server, url = self.serve(board)
        page = self.browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            self.open(page, url)
            expect(page.locator(".card-comment")).to_have_count(page.locator(".node").count())
            self.assertEqual(self.post(url, {"card": "section-1", "body": "x"}, "https://other.example"), 403)
            self.assertEqual(self.post(url, {"card": "missing", "body": "x"}), 400)
            self.assertEqual(self.post(url, {"card": "section-1", "body": "  "}), 400)
            page.locator("#jump").select_option("section-1")
            page.locator("#section-1 .card-comment").click()
            self.assertFalse(page.locator("#note-editor .title-field").is_visible())
            self.assertTrue(page.locator("#note-editor .editor-hint").is_visible())
            page.locator("#note-editor textarea").fill("이 문장을\n더 짧게")
            page.locator("#note-editor button[type=submit]").click()
            comment = page.locator(".feedback-card")
            expect(comment).to_have_count(1)
            expect(comment.locator(".move-handle")).to_have_text("의견 · 방문자")
            expect(comment.locator(".feedback-state")).to_have_text("답변 대기")
            self.assertEqual(comment.locator(".feedback-body").text_content(), "이 문장을\n더 짧게")
            event = json.loads(server.stdout.readline())
            self.assertEqual((event["event"], event["card"], event["cardLabel"]), ("feedback", "section-1", "방문자"))
            stored = json.loads((folder / "brief.feedback.json").read_text())
            self.assertEqual(stored["boardId"], board_id)
            self.assertEqual([item["id"] for item in stored["items"]], [event["id"]])
            # Switching back to a note restores the required title field.
            self.add_note(page, "내 메모", "로컬에만 남는다")
            self.drag(page, comment.locator(".move-handle"), 60, 90)

            listed = json.loads(subprocess.run(["node", str(TOOLS / "board-feedback.mjs"), "list", str(board), "--open"],
                                               capture_output=True, text=True, check=True, timeout=10).stdout)
            self.assertEqual([item["id"] for item in listed["items"]], [event["id"]])
            subprocess.run(["node", str(TOOLS / "board-feedback.mjs"), "reply", str(board), event["id"], "문장을 줄였습니다."],
                           capture_output=True, text=True, check=True, timeout=10)
            expect(comment.locator(".feedback-reply p")).to_have_text("문장을 줄였습니다.")
            expect(comment.locator(".feedback-state")).to_be_hidden()
            self.assertEqual(json.loads(subprocess.run(
                ["node", str(TOOLS / "board-feedback.mjs"), "list", str(board), "--open"],
                capture_output=True, text=True, check=True, timeout=10).stdout)["items"], [])

            # The agent revises the source and re-renders at the same path: same board, new revision.
            source.write_text(source.read_text(encoding="utf-8").replace("원래 문장입니다.", "짧게 고친 문장."), encoding="utf-8")
            self.brief(source, "ko")
            self.assertIn(f'data-board="{board_id}"', board.read_text(encoding="utf-8"))
            expect(page.locator(".revision-status")).to_be_visible()
            self.assertIn("원래 문장입니다.", page.locator("#section-1").text_content())
            positions = self.positions(page)
            camera = page.locator("#world").evaluate("(n) => n.style.transform")
            page.locator("#reload-board").click()
            page.locator(".feedback-card").wait_for(state="visible", timeout=10000)
            self.assertIn("짧게 고친 문장.", page.locator("#section-1").text_content())
            expect(page.locator(".revision-status")).to_be_hidden()
            self.assertEqual(page.locator("#world").evaluate("(n) => n.style.transform"), camera)
            self.assertEqual(self.positions(page),
                             positions)
            self.assertEqual(page.locator(".feedback-card .feedback-reply p").text_content(), "문장을 줄였습니다.")
            page.locator(".feedback-card .feedback-target").click()
            self.assertEqual(page.locator("#jump").input_value(), "section-1")

            # A restarted server keeps the board's origin, so local notes and positions come back with the comments.
            self.stop(server)
            server, reopened = self.serve(board)
            self.assertNotEqual(reopened, url)
            self.assertEqual(reopened[:reopened.index("/", 7)], url[:url.index("/", 7)])
            self.open(page, reopened)
            page.locator(".feedback-card").wait_for(state="visible", timeout=10000)
            self.assertEqual(page.locator(".note-card .frame p").text_content(), "로컬에만 남는다")
            self.assertEqual(self.positions(page),
                             positions)
            self.assertEqual(errors, [])

            # A static copy has no server: local notes only, no comment controls.
            self.open(page, board.as_uri())
            self.assertEqual(page.locator(".card-comment").count(), 0)
            self.assertEqual(page.locator(".feedback-card").count(), 0)
            self.assertTrue(page.locator(".storage-status").is_hidden())
            self.assertEqual(errors, [])
        finally:
            page.close()
            self.stop(server)

    @unittest.skipUnless(os.environ.get("ZD_TAILNET_TEST_PORT"), "set ZD_TAILNET_TEST_PORT to exercise the real tailnet share")
    def test_phone_comments_through_tailnet_share(self):
        folder = self.root / "phone"
        folder.mkdir()
        source = folder / "brief.md"
        source.write_text("# 휴대폰 보드\n\n공유 주소로 연다.\n\n## 방문자\n\n원래 문장.\n", encoding="utf-8")
        self.brief(source, "ko")
        board = folder / "brief.html"
        server, url = self.serve(board, os.environ["ZD_TAILNET_TEST_PORT"])
        route = "/" + url.rstrip("/").rsplit("/", 1)[1]
        routes = lambda: subprocess.run(["tailscale", "serve", "status", "--json"], capture_output=True, text=True,
                                        check=True).stdout
        context = self.browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            self.assertIn(route, routes())
            self.open(page, url)
            page.locator("#jump").select_option("section-1")
            page.locator("#section-1 .card-comment").tap()
            page.locator("#note-editor textarea").fill("휴대폰에서 보낸 의견")
            page.locator("#note-editor button[type=submit]").tap()
            expect(page.locator(".feedback-card .feedback-state")).to_have_text("답변 대기")
            event = json.loads(server.stdout.readline())
            self.assertEqual((event["card"], event["body"]), ("section-1", "휴대폰에서 보낸 의견"))
            subprocess.run(["node", str(TOOLS / "board-feedback.mjs"), "reply", str(board), event["id"], "반영했습니다."],
                           capture_output=True, text=True, check=True, timeout=10)
            expect(page.locator(".feedback-card .feedback-reply p")).to_have_text("반영했습니다.")
            self.assertEqual(errors, [])
        finally:
            context.close()
            self.stop(server)
        self.assertNotIn(route, routes())

    def test_palette_and_direction_use_same_canvas(self):
        palettes = self.root / "palettes.json"
        palettes.write_text(json.dumps([{"colors": ["#fff", "#123456"], "src": "Observed"}]))
        palette = self.root / "palette.html"
        self.cli("palette-board", "--input", palettes, "--out", palette)
        directions = self.root / "directions.json"
        directions.write_text(json.dumps({"recommended": "a", "directions": [
            {"id": key, "name": name, "brandRoot": "Existing mark", "reasons": ["Fits"], "coreRules": ["One focal point"],
             "tiles": ["screen.png"], "screen": "screen.png", "motion": {"excluded": "Static board"}}
            for key, name in [("a", "First"), ("b", "Second")]]}))
        direction = self.root / "direction/index.html"
        self.cli("stylescape-board", "--input", directions, "--out", direction)
        page = self.browser.new_page(viewport={"width": 1440, "height": 900})
        try:
            for path, selector, count in [(palette, ".swatch", 2), (direction, ".direction-card", 2)]:
                self.open(page, path.as_uri())
                self.assertEqual(page.locator(selector).count(), count)
                self.fit_check(page)
                self.add_note(page, "Review", "Local note")
            self.assertTrue(page.locator(".direction-card img").evaluate_all("(images) => images.every(i => i.naturalWidth > 0)"))
        finally:
            page.close()


if __name__ == "__main__":
    unittest.main()
