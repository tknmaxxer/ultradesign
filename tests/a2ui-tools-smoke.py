# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""A2UI validator, hierarchy check and screen-map regressions. Run: uv run --script tests/a2ui-tools-smoke.py
hierarchy-check needs Playwright Chromium (uv run --script skills/zerodesign/scripts/visual-qa.py --install-browser)."""

import copy
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "skills/zerodesign/scripts"
CATALOG_ID = "https://example.test/a2ui/handoff/v1/catalog.json"
BOUND = {"$ref": "#/$defs/BoundText"}
ROLE = lambda role: {"extensions": {"zd_role": role}}

CATALOG = {
    "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": CATALOG_ID, "catalogId": CATALOG_ID,
    "protocolVersion": "1.0", "title": "Handoff fixture",
    "components": {
        "Frame": {"type": "object", "allowedParents": ["Surface"], "metadata": ROLE("frame"),
                  "properties": {"component": {"const": "Frame"}, "layout": {"enum": ["stack", "lead_aside"]},
                                 "children": {"$ref": "common_types.json#/$defs/ChildList"}},
                  "required": ["component", "layout", "children"]},
        "Line": {"type": "object", "allowedParents": ["Frame"], "metadata": ROLE("content"),
                 "properties": {"component": {"const": "Line"}, "text": BOUND, "emphasis": {"enum": ["p1", "p2", "p3"]},
                                "at": {"oneOf": [{"type": "string", "format": "date-time"}, {"$ref": "common_types.json#/$defs/DataBinding"}]}},
                 "required": ["component", "text", "emphasis"]},
        "Button": {"type": "object", "allowedParents": ["Frame"], "metadata": ROLE("action"),
                   "properties": {"component": {"const": "Button"}, "label": BOUND,
                                  "emphasis": {"enum": ["primary", "secondary"]},
                                  "action": {"$ref": "common_types.json#/$defs/Action"}},
                   "required": ["component", "label", "emphasis", "action"]},
    },
    "functions": {},
    "$defs": {
        "anyComponent": {"oneOf": [{"$ref": "#/components/Frame"}, {"$ref": "#/components/Line"}, {"$ref": "#/components/Button"}]},
        "anyFunction": {"not": {}},
        "BoundText": {"oneOf": [{"type": "string"}, {"$ref": "common_types.json#/$defs/DataBinding"}]},
    },
}
SCREEN = {"version": "1.0", "createSurface": {
    "surfaceId": "handoff", "catalogId": CATALOG_ID,
    "components": [
        {"id": "root", "component": "Frame", "layout": "stack", "children": ["title", "retry", "confirm"]},
        {"id": "title", "component": "Line", "text": "Night handoff", "emphasis": "p3"},
        {"id": "retry", "component": "Line", "text": {"@path": "/retry"}, "emphasis": "p1"},
        {"id": "confirm", "component": "Button", "label": "Confirm", "emphasis": "primary",
         "action": {"event": {"name": "confirm", "context": {}}}},
    ],
    "dataModel": {"retry": "Recheck 2 queue-replay retries at 22:00 KST"},
}}
TABLE = {"screen": "handoff", "frame": "stack", "primaryAction": "confirm", "items": [
    {"id": "retry", "priority": 1, "says": "Retry recheck at 22:00", "words": 10},
    {"id": "title", "priority": 3, "says": "Screen name", "words": 3},
    {"id": "confirm", "priority": "action", "says": "Confirm handoff", "words": 2},
]}
PAGE = """<!doctype html><meta charset="utf-8"><style>body{{margin:0;font-family:sans-serif}}
.p1{{font-size:{p1}px}}.p3{{font-size:13px}}button{{font-size:15px;margin-top:{gap}px}}</style>
<header>Product</header><main data-zd-surface="handoff">
<p data-zd-id="title" data-zd-component="Line" data-zd-emphasis="p3" class="p3">Night handoff</p>
<p data-zd-id="retry" data-zd-component="Line" data-zd-emphasis="p1" class="p1">Recheck 2 retries at 22:00 KST</p>
<button data-zd-id="confirm" data-zd-component="Button" data-zd-emphasis="{button}">Confirm</button></main>"""


class A2uiTools(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="zerodesign-a2ui-")
        self.root = Path(self.directory.name)

    def tearDown(self):
        self.directory.cleanup()

    def write(self, name, value):
        path = self.root / name
        path.write_text(value if isinstance(value, str) else json.dumps(value, ensure_ascii=False), encoding="utf-8")
        return path

    def run_cli(self, name, *args, expected=0):
        result = subprocess.run(["uv", "run", "--script", str(TOOLS / name), *map(str, args)], capture_output=True, text=True)
        self.assertEqual(result.returncode, expected, f"{result.stdout}\n{result.stderr}")
        return result.stdout

    def validate(self, screen=SCREEN, table=TABLE, catalog=CATALOG, expected=0):
        args = ["--catalog", self.write("catalog.json", catalog), "--screen", self.write("screen.json", screen), "--json"]
        if table is not None:
            args += ["--hierarchy", self.write("hierarchy.json", table)]
        return json.loads(self.run_cli("a2ui-validate", *args, expected=expected))["findings"]

    def mutate(self, change):
        screen = copy.deepcopy(SCREEN)
        change(screen["createSurface"])
        return screen

    def test_valid_screen_and_table_pass(self):
        self.assertEqual(self.validate(), [])

    def test_renderer_identifier_rule_rejects_hyphenated_ids_the_schema_allows(self):
        def hyphen(surface):
            surface["components"][2]["id"] = "queue-replay"
            surface["components"][0]["children"][1] = "queue-replay"
        findings = self.validate(self.mutate(hyphen), table=None, expected=1)
        self.assertEqual([f["kind"] for f in findings], ["identifier"])

    def test_schema_structure_and_binding_findings(self):
        cases = {
            "screen-schema": lambda s: s["components"][1].update(color="#f00"),
            "binding": lambda s: s["components"][2].update(text={"@path": "/missing"}),
            "structure": lambda s: s["components"][0]["children"].append("absent"),
        }
        renderer_rules = {
            "a data path written as text": lambda s: s["components"][1].update(text="@/title"),
            "is not a 'date-time'": lambda s: s["components"][1].update(at="20:42 KST"),
            "not a valid date-time": lambda s: (s["components"][1].update(at={"@path": "/at"}), s["dataModel"].update(at="21:00")),
            "Line has no property 'size'": lambda s: s["components"][1].update(size=99),
        }
        for message, change in renderer_rules.items():
            with self.subTest(message):
                self.assertIn(message, json.dumps(self.validate(self.mutate(change), table=None, expected=1)))
        self.assertEqual(self.validate(self.mutate(lambda s: s["components"][1].update(at="2026-11-24T21:00:00+09:00")), table=None), [])
        for kind, change in cases.items():
            with self.subTest(kind):
                self.assertIn(kind, {f["kind"] for f in self.validate(self.mutate(change), table=None, expected=1)})
        unknown = self.validate(self.mutate(lambda s: s["components"][1].update(component="Html")), table=None, expected=1)
        self.assertIn("Unknown component 'Html'", json.dumps(unknown))

    def test_hierarchy_table_enforces_emphasis_primary_frame_and_copy(self):
        cases = [
            (lambda s: s["components"][1].update(emphasis="p1"), "Emphasis 'p1' should be 'p3'"),
            (lambda s: s["components"][3].update(emphasis="secondary"), "should be 'primary'"),
            (lambda s: s["components"][0].update(layout="lead_aside"), "approved frame"),
            (lambda s: s["dataModel"].update(retry="one two three four five six seven eight nine ten eleven"), "budget of 10"),
            (lambda s: (s["components"].append({"id": "extra", "component": "Line", "text": "x", "emphasis": "p2"}),
                        s["components"][0]["children"].append("extra")), "not in the approved hierarchy table"),
        ]
        for change, message in cases:
            with self.subTest(message):
                self.assertIn(message, json.dumps(self.validate(self.mutate(change), expected=1)))
        two_p1 = copy.deepcopy(TABLE)
        two_p1["items"][1]["priority"] = 1
        self.assertIn("exactly one P1", json.dumps(self.validate(table=two_p1, expected=1)))

    def test_catalog_conventions(self):
        catalog = copy.deepcopy(CATALOG)
        catalog["components"]["Line"]["properties"]["fontSize"] = {"type": "number"}
        del catalog["components"]["Button"]["metadata"]
        catalog["components"]["Frame"]["properties"]["href"] = {"type": "string"}
        catalog["components"]["Frame"]["properties"]["children"] = {"type": "array", "items": {"type": "string"}}
        findings = json.dumps(self.validate(catalog=catalog, table=None, expected=1))
        for message in ("Style lives in the renderer", "zd_role", "enum of approved targets", "ChildList"):
            self.assertIn(message, findings)

    def test_screen_map_board(self):
        table = {**TABLE, "id": "handoff", "order": 2, "title": "Handoff",
                 "asset": "handoff-preview", "motion": "None", "visualRole": "product-ui",
                 "states": ["normal", "failure"], "responsive": "Stack below 768px",
                 "principles": ["Lead with the next action"]}
        sheet = {**table, "id": "confirm_sheet", "order": 3, "title": "Confirm sheet"}
        settings = {**table, "id": "settings", "order": 4, "title": "Settings"}
        flow = {"id": "handoff", "task": "Take over the night shift", "start": "Handoff push", "maxActions": 2,
                "steps": [{"screen": "handoff", "action": "Open the retry"}, {"screen": "confirm_sheet", "action": "Confirm"}]}
        app = {"page": "product", "sections": [table, sheet, settings], "flows": [flow]}
        board = self.root / "map" / "index.html"
        out = self.run_cli("screen-map", self.write("handoff.json", app), "--out", board)
        self.assertIn("no task flow reaches settings", out)
        text = board.read_text()
        self.assertIn("P1", text)
        self.assertIn("Recheck", json.dumps(SCREEN))
        self.assertIn("handoff-preview", text)
        self.assertIn("Stack below 768px", text)
        for shown in ("Task flows", "Take over the night shift", "Starts from: Handoff push", "2 action(s) of 2 allowed",
                      '<a href="#s2">Confirm sheet</a>: Confirm', "No task flow reaches: Settings"):
            self.assertIn(shown, text)
        self.assertEqual(json.loads((board.parent / "composition.json").read_text())["flows"], [flow])
        broken = {
            "needs flows": {"flows": []},
            "steps on unknown screen 'gone'": {"flows": [{**flow, "steps": [{"screen": "gone", "action": "Tap"}]}]},
            "takes 3 actions; the brief allows 2": {"flows": [{**flow, "steps": flow["steps"] + flow["steps"][:1]}]},
            "every step needs a screen and an action": {"flows": [{**flow, "steps": [{"screen": "handoff"}]}]},
        }
        for message, change in broken.items():
            with self.subTest(message):
                result = subprocess.run(["uv", "run", "--script", str(TOOLS / "screen-map"),
                                         str(self.write("broken.json", {**app, **change})), "--out", str(board)],
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                self.assertIn(message, result.stderr)

    def test_hierarchy_check_on_render(self):
        table = self.write("hierarchy.json", TABLE)
        good = self.write("good.html", PAGE.format(p1=40, gap=16, button="primary"))
        self.run_cli("hierarchy-check", "--url", good.as_uri(), "--hierarchy", table, "--out", self.root / "good",
                     "--width", 390, "--width", 1440)
        cases = {
            "does not dominate": PAGE.format(p1=12, gap=16, button="primary"),
            "outside the first viewport": PAGE.format(p1=40, gap=1200, button="primary"),
            "exactly one primary action": PAGE.format(p1=40, gap=16, button="secondary"),
        }
        for message, page in cases.items():
            with self.subTest(message):
                out = self.run_cli("hierarchy-check", "--url", self.write("bad.html", page).as_uri(), "--hierarchy", table,
                                   "--out", self.root / "bad", "--width", 390, expected=1)
                self.assertIn(message, out)

    def test_hierarchy_check_finds_hand_built_items_by_role_and_test_id(self):
        screen = {"id": "inbox", "primaryAction": "open_item", "items": [
            {"id": "waiting", "priority": 1, "says": "2 approvals waiting", "words": 4, "locate": {"testId": "waiting-count"}},
            {"id": "title", "priority": 3, "says": "Screen name", "words": 1, "locate": {"role": "heading", "name": "받은함"}},
            {"id": "open_item", "priority": "action", "says": "Open", "words": 1, "locate": {"role": "button", "name": "열기"}},
        ]}
        page = ("<!doctype html><meta charset='utf-8'><style>body{{margin:0;font-family:sans-serif}}h1{{font-size:14px}}"
                ".count{{font-size:{p1}px}}button{{font-size:15px}}</style><{root}><h1>받은함</h1>"
                "<p class='count' data-testid='waiting-count'>2 approvals waiting</p>{extra}<button>열기</button></{root}>")
        table = self.write("located.json", screen)
        good = self.write("located.html", page.format(p1=40, root="main", extra=""))
        self.run_cli("hierarchy-check", "--url", good.as_uri(), "--hierarchy", table, "--out", self.root / "located", "--width", 390)
        components = json.loads((self.root / "located/hierarchy.json").read_text())["viewports"][0]["components"]
        self.assertEqual({c["id"]: c["emphasis"] for c in components}, {"waiting": "p1", "title": "p3", "open_item": "primary"})
        self.assertIn('button "열기"', (self.root / "located/aria-390.yml").read_text())
        cases = {
            'Expected one surface {"role": "main"}, found 0': page.format(p1=40, root="div", extra=""),
            "does not dominate": page.format(p1=12, root="main", extra=""),
            "matches 2 elements": page.format(p1=40, root="main", extra="<p data-testid='waiting-count'>again</p>"),
        }
        for message, html in cases.items():
            with self.subTest(message):
                out = self.run_cli("hierarchy-check", "--url", self.write("located-bad.html", html).as_uri(), "--hierarchy", table,
                                   "--out", self.root / "located-bad", "--width", 390, "--timeout", 2000, expected=1)
                self.assertIn(message, out)
        renamed = {**screen, "items": [*screen["items"][:2], {**screen["items"][2], "locate": {"role": "button", "name": "보기"}}]}
        out = self.run_cli("hierarchy-check", "--url", good.as_uri(), "--hierarchy", self.write("renamed.json", renamed),
                           "--out", self.root / "renamed", "--width", 390, expected=1)
        self.assertIn("Approved item 'open_item' is not visible", out)
        sheet = {**screen, "surface": {"role": "dialog", "name": "결정"}}
        dialog = self.write("dialog.html", page.format(p1=40, root="main", extra="").replace("<main>", "<main><div role='dialog' aria-label='결정'>")
                            .replace("</main>", "</div></main>"))
        self.run_cli("hierarchy-check", "--url", dialog.as_uri(), "--hierarchy", self.write("sheet.json", sheet),
                     "--out", self.root / "sheet", "--width", 390)
        unlocated = {k: v for k, v in screen["items"][2].items() if k != "locate"}
        for broken, message in (({**screen, "items": [*screen["items"][:2], unlocated]}, "every hierarchy item a locate"),
                                ({**screen, "surface": {"css": "main"}}, "must be")):
            with self.subTest(message):
                result = subprocess.run(["uv", "run", "--script", str(TOOLS / "hierarchy-check"), "--url", good.as_uri(),
                                         "--hierarchy", str(self.write("broken.json", broken)), "--out", str(self.root / "b")],
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                self.assertIn(message, result.stderr)

    def test_hierarchy_check_reads_a_screen_from_the_map(self):
        screen = {**TABLE, "id": "handoff", "order": 1, "title": "Handoff", "asset": "list", "motion": "None",
                  "visualRole": "product-ui", "states": ["normal"], "responsive": "One column", "principles": []}
        other = {**screen, "id": "other", "primaryAction": "retry"}
        composition = self.write("composition.json", {"page": "product", "sections": [other, screen]})
        page = self.write("good.html", PAGE.format(p1=40, gap=16, button="primary")).as_uri()
        self.run_cli("hierarchy-check", "--url", page, "--hierarchy", composition, "--screen", "handoff",
                     "--out", self.root / "screen", "--width", 390)
        self.assertEqual(json.loads((self.root / "screen/hierarchy.json").read_text())["screen"], "handoff")
        out = self.run_cli("hierarchy-check", "--url", page, "--hierarchy", composition, "--screen", "other",
                           "--out", self.root / "other", "--width", 390, expected=1)
        self.assertIn("approved 'retry'", out)
        for extra, message in ((["--screen", "gone"], "no section 'gone'"), ([], "name the section with --screen")):
            with self.subTest(message):
                result = subprocess.run(["uv", "run", "--script", str(TOOLS / "hierarchy-check"), "--url", page,
                                         "--hierarchy", str(composition), *extra, "--out", str(self.root / "x")],
                                        capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(message, result.stderr)


if __name__ == "__main__":
    unittest.main()
