# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""Public CLI regression checks. Run: uv run --script tests/design-tools-smoke.py"""

import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "skills/zerodesign/scripts"


class DesignTools(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="zerodesign-tools-")
        self.root = Path(self.directory.name)
        self.design = self.root / "DESIGN.md"
        self.css = self.root / "tokens.css"
        self.catalog = self.root / "catalog.json"

    def tearDown(self):
        self.directory.cleanup()

    def run_cli(self, name, *args, root=TOOLS, expected=0):
        result = subprocess.run(["uv", "run", "--script", str(root / name), *map(str, args)], capture_output=True, text=True)
        self.assertEqual(result.returncode, expected, f"{result.stdout}\n{result.stderr}")
        return result

    def generate(self, body, expected=0, extra=(), root=TOOLS):
        self.design.write_text("---\nname: Regression specimen\nversion: alpha\n" + body + "\n---\n## Overview\nSource only.\n")
        return self.run_cli("design-tokens", self.design, "--out", self.css, "--catalog", self.catalog, *extra, root=root, expected=expected)

    def cataly_layout(self):
        """The 2026-12-05 Cataly run: the app repo sits two levels below the website's design repo it must follow."""
        projects = self.root / "projects"
        project = projects / "cataly-app/cs50w"
        project.mkdir(parents=True)
        (project / "package.json").write_text(json.dumps({"homepage": "https://github.com/vntrevx/CS50W"}))
        (projects / "cataly-app/backups/old").mkdir(parents=True)
        (projects / "cataly-app/backups/old/DESIGN.md").write_text("---\ncolors:\n  stale: \"#000000\"\n---\n")
        design = projects / "Cataly_Website-design"
        (design / "src/assets").mkdir(parents=True)
        (design / "public").mkdir()
        (design / "DESIGN.md").write_text('---\nname: "Cataly"\ncolors:\n  paper: "#FFF9F3"\n  ruby: "#ff5b78"\n'
                                          '  accent: "{colors.ruby}"\ntypography:\n  display:\n    fontFamily: "Bodoni Moda, serif"\n---\n')
        (design / "src/assets/bodoni-moda-latin-500.woff2").write_bytes(b"")
        (design / "public/logo.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><circle cx="2" cy="2" r="2" fill="#ff5b78"/></svg>')
        (projects / "Cataly_Website").mkdir()
        (projects / "Cataly_Website/CNAME").write_text("cataly.example\n")
        (projects / "unrelated/public").mkdir(parents=True)
        (projects / "unrelated/public/logo.svg").write_text("<svg/>")
        return projects, project

    def test_brand_scan_finds_the_sibling_brand_repo_the_cataly_brief_missed(self):
        projects, project = self.cataly_layout()
        run = self.root / "run"
        output = self.run_cli("brand-scan", "--project", project, "--name", "Cataly", "--name", "카탈리",
                              "--out", run / "brand.json").stdout
        brand = json.loads((run / "brand.json").read_text())
        self.assertTrue(brand["found"])
        self.assertIn(str(projects / "Cataly_Website-design"), brand["searched"])
        self.assertNotIn(str(projects / "cataly-app"), brand["searched"], "the project's own container is not rescanned")
        self.assertNotIn(str(projects / "unrelated"), brand["searched"])
        [design] = brand["designs"]
        self.assertEqual(design["path"], str(projects / "Cataly_Website-design/DESIGN.md"))
        self.assertEqual(design["colors"], [{"name": "paper", "value": "#fff9f3"}, {"name": "ruby", "value": "#ff5b78"}])
        self.assertEqual(design["fonts"], ["Bodoni Moda"])
        self.assertEqual([font["family"] for font in brand["fonts"]], ["Bodoni Moda"])
        self.assertEqual([mark["path"] for mark in brand["marks"]], [str(projects / "Cataly_Website-design/public/logo.svg")])
        self.assertEqual(brand["urls"], [{"value": "https://cataly.example", "source": str(projects / "Cataly_Website/CNAME")}])
        self.assertIn("ruby #ff5b78", output)

        brief = run / "brief.md"
        brief.write_text("# Cataly 앱\n\n팀을 한 화면에서 본다.\n\n## 방문자\n\nCataly 사용자.\n")
        self.run_cli("brief-board.py", brief, "--lang", "ko")
        board = (run / "brief.html").read_text()
        self.assertIn('id="brand"', board)
        self.assertIn("background-color:#ff5b78", board)
        self.assertIn("data:image/svg+xml;base64,", board)
        self.assertIn('href="https://cataly.example"', board)
        (run / "brand.json").unlink()
        self.assertIn("brand-scan", self.run_cli("brief-board.py", brief, "--lang", "ko", expected=2).stderr)

    def test_brand_scan_without_sources_marks_the_brief_for_an_owner_question(self):
        project = self.root / "work/new-site"
        project.mkdir(parents=True)
        run = self.root / "run"
        output = self.run_cli("brand-scan", "--project", project, "--name", "Zyxqv", "--out", run / "brand.json").stdout
        self.assertFalse(json.loads((run / "brand.json").read_text())["found"])
        self.assertIn("Ask the owner", output)
        (run / "brief.md").write_text("# New\n\nA first site.\n\n## Visitors\n\nPeers.\n")
        self.run_cli("brief-board.py", run / "brief.md", "--lang", "en")
        self.assertIn("brand-missing", (run / "brief.html").read_text())
        (run / "brand.json").write_text(json.dumps({**json.loads((run / "brand.json").read_text()),
                                                    "designs": [{"path": "x", "colors": [{"name": "a", "value": "red;x:y"}]}]}))
        self.run_cli("brief-board.py", run / "brief.md", "--lang", "en", expected=2)
        self.run_cli("brand-scan", "--project", project, "--name", "ab", "--out", run / "brand.json", expected=2)

    def design_repo(self):
        """A minimal design repo built from the contract template, with a built Storybook index."""
        repo = self.root / "design-repo"
        (repo / "src/components/Button").mkdir(parents=True)
        (repo / "src/components/_lib").mkdir()
        (repo / "stories/components").mkdir(parents=True)
        (repo / "storybook-static").mkdir()
        shutil.copyfile(ROOT / "skills/zerodesign/assets/templates/design-contract.md", repo / "DESIGN.md")
        (repo / "src/components/Button/Button.tsx").write_text("export function Button() { return null }\n")
        (repo / "src/components/_lib/Measure.tsx").write_text("export function Measure() { return null }\n")
        (repo / "stories/components/Button.stories.tsx").write_text("export default {}\nexport const Primary = {}\n")
        stories = ["primary", "hover", "focus", "disabled"]
        (repo / "storybook-static/index.json").write_text(json.dumps(
            {"v": 5, "entries": {f"components-button--{name}": {"id": f"components-button--{name}"} for name in stories}}))
        return repo

    def check(self, repo, expected):
        result = self.run_cli("design-check", repo, "--json", expected=expected)
        return [(item["rule"], item["message"]) for item in json.loads(result.stdout)["findings"]]

    def test_design_check_passes_the_template_and_compiles_it(self):
        repo = self.design_repo()
        self.assertEqual(self.check(repo, 0), [])
        self.run_cli("design-tokens", repo / "DESIGN.md", "--out", repo / "tokens.css", "--catalog", repo / "catalog.json")
        self.assertIn("--component-button-primary-text-color: var(--color-on-primary);", (repo / "tokens.css").read_text())

    def test_design_check_catches_the_cataly_contract_gaps(self):
        repo = self.design_repo()
        design = repo / "DESIGN.md"
        source = design.read_text()
        edits = {
            # A literal colour beside the palette, and a component reaching into the palette.
            '  error: "{colors.palette.rust}"': '  error: "{colors.palette.rust}"\n  glow: "#ff5b78"',
            '    textColor: "{colors.muted}"': '    textColor: "{colors.stroke}"',
            '    textColor: "{colors.text}"\n    rounded: "{rounded.card}"': '    textColor: "{colors.palette.ink}"\n    rounded: "{rounded.card}"',
            # A type level missing its weight, and a non-design.md key.
            "    fontSize: 0.875rem\n    fontWeight: 600": "    fontSize: 0.875rem\n    size: 14px",
            # A focus state claimed without its story, and a shorthand ID.
            "`components-button--focus`, ": "`--focus`, ",
            "| T1 | confirmed |": "| T1 | maybe |",
            "| 2026-01-01 | system: \"카드 모서리가 너무 둥글어\" | `rounded.card` 1rem → 0.75rem |": "| 2026-01-01 | system | 1rem |",
            "- Don't add a value outside this file; regenerate instead.\n": "",
            "## Shapes": "## Shape",
        }
        for old, new in edits.items():
            self.assertIn(old, source)
            source = source.replace(old, new, 1)
        design.write_text(source)
        (repo / "src/components/Card.tsx").write_text("export function Card() { return null }\n")
        (repo / "stories/components/Button.stories.tsx").write_text(
            "export default {}\nexport const Primary = {}\nexport const Flow = { parameters: { a11y: { test: 'todo' } } }\n")
        findings = self.check(repo, 1)
        rules = {rule for rule, _ in findings}
        self.assertEqual(rules, {"colors", "typography", "contrast", "sections", "taste", "revisions", "refusals", "states",
                                 "contracts", "a11y"})
        self.assertIn("Card: no `**Card** — purpose` block", "\n".join(message for _, message in findings))
        messages = "\n".join(message for _, message in findings)
        for expected in ["glow", "components.card.textColor uses {colors.palette.ink}", "typography.label uses size",
                         "typography.label lacks fontWeight", "components.page: #8a94a3 on #f7f8fa is", "## Shapes",
                         "T1: status", "'--focus' is not a full story ID", "Focus is 'yes' but no story",
                         "component Card has no State matrix row", "Flow sets a11y test todo", "names 2 refusals"]:
            self.assertIn(expected, messages)
        self.assertNotIn("Measure", messages)
        # Listing the opt-out with a reason clears it.
        design.write_text(design.read_text().replace("| --- | --- | --- | --- |\n\n## Do's",
                                                     "| --- | --- | --- | --- |\n| Button.stories.tsx | Flow | focus trap under review | 2026-02-01 |\n\n## Do's"))
        self.assertNotIn("a11y", {rule for rule, _ in self.check(repo, 1)})
        (repo / "storybook-static/index.json").unlink()
        self.assertIn("build Storybook", "\n".join(message for _, message in self.check(repo, 1)))

    def test_design_index_writes_llms_txt_from_the_contract_and_detects_drift(self):
        repo = self.design_repo()
        (repo / "AGENTS.md").write_text("# Agents\n")
        self.run_cli("design-index", repo, "--check", expected=1)
        self.run_cli("design-index", repo)
        index = (repo / "llms.txt").read_text()
        for expected in [
            "# System specimen design system",
            "- [AGENTS.md](AGENTS.md): ", "- [DESIGN.md](DESIGN.md): ",
            "- Colour roles: canvas, surface, text, muted, stroke, primary, primaryPressed, onPrimary, error. Use var(--color-<role>).",
            "Never use var(--color-palette-*)",
            "- [Button](src/components/Button/Button.tsx): the one action a region asks for",
            "Not for: navigation (use a link); toggling a setting.",
            "Stories: components-button--primary, components-button--hover",
            "- Don't reach into `colors.palette` from components; add a role.",
        ]:
            self.assertIn(expected, index)
        self.assertNotIn("Measure", index)
        self.assertNotIn("taste.md", index.split("## Tokens")[0].split("## Files")[1])
        self.assertIn("- Motion behaviours: stateChange, surfaceEnter, surfaceExit.", index)
        self.run_cli("design-index", repo, "--check")
        design = repo / "DESIGN.md"
        slow_exit = design.read_text().replace('  surfaceExit:\n    duration: "{motion.duration.short}"',
                                               '  surfaceExit:\n    duration: "{motion.duration.signature}"')
        design.write_text(slow_exit)
        self.assertIn("motion.surfaceExit lasts 700ms, longer than motion.surfaceEnter (240ms)",
                      "\n".join(message for _, message in self.check(repo, 1)))
        self.run_cli("design-tokens", design, "--out", repo / "t.css", "--catalog", repo / "c.json")
        self.assertIn("--motion-surface-exit-duration: var(--motion-duration-signature);", (repo / "t.css").read_text())
        design.write_text(slow_exit.replace('duration: "{motion.duration.signature}"', 'duration: "{motion.duration.short}"'))
        design.write_text(design.read_text().replace("- When not to use: navigation (use a link)", "- When not to use: links"))
        self.run_cli("design-index", repo, "--check", expected=1)

    def test_dark_theme_overrides_roles_and_is_checked_in_both_themes(self):
        repo = self.design_repo()
        design = repo / "DESIGN.md"
        night = {"canvas": "night", "surface": "nightRaised", "text": "moon", "muted": "moonMuted", "stroke": "moonMuted",
                 "primary": "sky", "primaryPressed": "skyDeep", "onPrimary": "night", "error": "coral"}
        palette = ('    night: "#0f141c"\n    nightRaised: "#18202b"\n    moon: "#eef2f7"\n    moonMuted: "#a9b4c2"\n'
                   '    sky: "#8ab4ff"\n    skyDeep: "#a8c7ff"\n    coral: "#ff9b8f"\n')
        dark = "  dark:\n" + "".join(f'    {role}: "{{colors.palette.{name}}}"\n' for role, name in night.items())
        source = design.read_text().replace('    rust: "#a51d2d"\n', '    rust: "#a51d2d"\n' + palette)
        source = source.replace('  error: "{colors.palette.rust}"\n', '  error: "{colors.palette.rust}"\n' + dark)
        design.write_text(source)
        self.assertEqual(self.check(repo, 0), [])
        css, catalog, ts = repo / "tokens.css", repo / "catalog.json", repo / "tokens.ts"
        self.run_cli("design-tokens", design, "--out", css, "--catalog", catalog, "--ts", ts)
        text = css.read_text()
        self.assertNotIn("--color-dark-", text)
        self.assertIn('@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n    --color-canvas: var(--color-palette-night);', text)
        self.assertIn(':root[data-theme="dark"] {\n  --color-canvas: var(--color-palette-night);', text)
        self.assertIn("--color-surface: var(--color-palette-paper);", text.split("}")[0])
        entry = next(e for e in json.loads(catalog.read_text())["colors"] if e["path"] == "colors.dark.surface")
        self.assertEqual((entry["css"], entry["resolved"], entry["theme"]), ("--color-surface", "#18202b", "dark"))
        self.assertIn('"surface": "#18202b"', ts.read_text())

        design.write_text(source.replace('    muted: "{colors.palette.moonMuted}"\n', ""))
        self.assertIn("colors.dark lacks muted", "\n".join(m for _, m in self.check(repo, 1)))
        design.write_text(source.replace('    text: "{colors.palette.moon}"\n', '    text: "{colors.palette.nightRaised}"\n'))
        self.assertIn("components.card (dark): #18202b on #18202b", "\n".join(m for _, m in self.check(repo, 1)))
        design.write_text(source.replace("  dark:\n", "  dark:\n    glow: \"{colors.palette.sky}\"\n"))
        self.assertIn("must override an existing colour role",
                      self.run_cli("design-tokens", design, "--out", css, "--catalog", catalog, expected=2).stderr)

    def test_nested_chain_composite_and_virtual_leaf_are_emitted(self):
        self.generate("""colors:
  neutral:
    "0": "#ffffff"
  field: "{colors.neutral.0}"
  on: "{colors.field}"
typography:
  body:
    fontFamily: Test Sans, sans-serif
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  alias: "{typography.body}"
components:
  button:
    typography: "{typography.alias}"
    backgroundColor: "{colors.on}"
    size: "{components.button.typography.fontSize}"
  other:
    typography: "{components.button.typography}"
""")
        css = self.css.read_text()
        self.assertIn("--color-field: var(--color-neutral-0);", css)
        self.assertIn("--color-on: var(--color-field);", css)
        self.assertIn("--component-button-typography-font-size: var(--type-alias-font-size);", css)
        self.assertIn("--component-other-typography-font-size: var(--component-button-typography-font-size);", css)
        self.assertIn("--component-button-size: var(--component-button-typography-font-size);", css)
        leaves = {token["path"]: token for group in json.loads(self.catalog.read_text()).values() for token in group}
        self.assertEqual(leaves["components.other.typography.fontSize"]["resolved"], "14px")
        self.assertEqual(leaves["typography.body.lineHeight"]["resolved"], 1.5)
        self.assertTrue(all(token["css"] + ":" in css for token in leaves.values()))

    def test_check_is_read_only_and_reports_staleness(self):
        body = 'colors:\n  primary: "#112233"'
        self.generate(body)
        before = self.css.read_bytes(), self.catalog.read_bytes()
        self.run_cli("design-tokens", self.design, "--out", self.css, "--catalog", self.catalog, "--check")
        self.assertEqual(before, (self.css.read_bytes(), self.catalog.read_bytes()))
        self.css.write_text("outdated")
        self.run_cli("design-tokens", self.design, "--out", self.css, "--catalog", self.catalog, "--check", expected=1)
        self.assertEqual(self.css.read_text(), "outdated")
        missing = self.root / "missing" / "tokens.css"
        self.run_cli("design-tokens", self.design, "--out", missing, "--catalog", self.catalog, "--check", expected=1)
        self.assertFalse(missing.parent.exists())

    def test_motion_typescript_and_freshness(self):
        ts = self.root / "tokens.ts"
        body = """colors:
  base: "#112233"
  scene: "{colors.base}"
motion:
  duration:
    instant: 70ms
    quick: 110ms
    short: 150ms
    medium: 240ms
    long: 400ms
    signature: 0.7s
  easing:
    productive:
      standard: cubic-bezier(0.2, 0, 0, 1)
    expressive:
      standard: "{motion.easing.productive.standard}"
"""
        self.generate(body, extra=("--ts", ts))
        source = ts.read_text()
        data = json.loads(source.split("export const tokens = ", 1)[1].split(" as const;", 1)[0])
        self.assertEqual(data["motion"]["duration"]["signature"], 700)
        self.assertEqual(data["motion"]["duration"]["instant"], 70)
        self.assertEqual(data["colors"]["scene"], "#112233")
        self.assertEqual(data["motion"]["easing"]["expressive"]["standard"], "cubic-bezier(0.2, 0, 0, 1)")
        self.assertIn("--motion-duration-signature: 0.7s;", self.css.read_text())
        self.generate(body, extra=("--ts", ts, "--check"))
        ts.write_text("stale")
        self.generate(body, extra=("--ts", ts, "--check"), expected=1)
        self.assertEqual(ts.read_text(), "stale")
        ts.unlink()
        self.generate(body, extra=("--ts", ts, "--check"), expected=1)
        self.assertFalse(ts.exists())
        self.generate(body, extra=("--ts", self.design), expected=2)
        for invalid in (body.replace("    quick: 110ms\n", ""), body.replace("70ms", "70"),
                        body.replace("productive:", "other:")):
            self.generate(invalid, extra=("--ts", ts), expected=2)
            self.assertFalse(ts.exists())

    def test_invalid_inputs_leave_both_outputs_untouched(self):
        bad = [
            ('colors:\n  a: "{colors.absent}"', "Missing token"),
            ('colors:\n  a: "{colors.b}"\n  b: "{colors.a}"', "Cyclic token"),
            ('colors:\n  a: "#fff"\n  a: "#000"', "Duplicate YAML"),
            ('colors:\n  a: "#fff"\n  a-b: "#000"\n  aB: "#123"', "collision"),
            ('colors:\n  a: {b: "#fff"}\n  a-b: "#000"', "collision"),
            ('colors:\n  a: "{colors.a"', "Unsafe or malformed"),
            ('colors:\n  a: "red; background: url(https://example.org)"', "Unsafe"),
            ('colors:\n  a: null', "Expected"),
            ('colors:\n  a: true', "Expected"),
            ('colors:\n  a: ["#fff"]', "Expected"),
            ('colors:\n  a: "{name.value}"', "metadata"),
            ('colors: &loop\n  nested: *loop', "Cyclic YAML"),
            ('colors:\n  primary: "#fff"\nspacing:\n  bad: .nan', "finite"),
        ]
        for body, message in bad:
            with self.subTest(body=body):
                self.css.write_text("existing css")
                self.catalog.write_text("existing catalog")
                result = self.generate(body, expected=2)
                self.assertIn(message, result.stderr)
                self.assertEqual(self.css.read_text(), "existing css")
                self.assertEqual(self.catalog.read_text(), "existing catalog")

    def test_design_cannot_be_an_output(self):
        self.design.write_text("---\nname: Source\ncolors:\n  primary: red\n---\n")
        before = self.design.read_text()
        self.run_cli("design-tokens", self.design, "--out", self.design, "--catalog", self.catalog, expected=2)
        self.assertEqual(before, self.design.read_text())

    def test_portable_copy_and_checkout_front_door_match(self):
        copied = self.root / "copied-skill" / "scripts"
        copied.mkdir(parents=True)
        shutil.copyfile(TOOLS / "design-tokens", copied / "design-tokens")
        self.generate('colors:\n  primary: "#112233"', root=copied)
        expected = self.css.read_bytes(), self.catalog.read_bytes()
        self.run_cli("design-tokens", self.design, "--out", self.css, "--catalog", self.catalog, root=ROOT / "scripts")
        self.assertEqual(expected, (self.css.read_bytes(), self.catalog.read_bytes()))

    def test_lint_preserves_upstream_findings_and_enforces_policy(self):
        binary = self.root / "designmd"
        report = {"findings": [{"severity": "warning", "path": "colors", "message": "Original upstream wording"}],
                  "summary": {"errors": 0, "warnings": 1, "infos": 0}}
        binary.write_text("#!/usr/bin/env python3\nimport json, sys\n"
                          "assert sys.argv[1:4] == ['lint', '--format', 'json']\n"
                          f"print({json.dumps(json.dumps(report))})\n")
        binary.chmod(0o755)
        self.design.write_text("# Input owned by upstream\n")
        result = self.run_cli("design-lint", self.design, "--executable", binary)
        actual = json.loads(result.stdout)
        self.assertEqual(actual["findings"], report["findings"])
        self.assertTrue(actual["zerodesign"]["policyPassed"])
        self.run_cli("design-lint", self.design, "--executable", binary, "--fail-on", "warning", expected=1)
        self.run_cli("design-lint", self.design, "--executable", str(binary) + "-missing", expected=2)
        binary.write_text("#!/usr/bin/env python3\nprint('not JSON')\n")
        self.run_cli("design-lint", self.design, "--executable", binary, expected=2)

    def test_palette_dedup_provenance_ids_and_html_boundary(self):
        path = self.root / "observed.json"
        path.write_text(json.dumps([
            {"src": "Visible palette", "colors": ["#fff", "#123456"], "url": "https://example.org/observed"},
            {"src": "</script><img src=x onerror=alert(1)>", "colors": ["#FFFFFF", "#123456"]},
            {"src": "Different order", "colors": ["#123456", "#fff"]},
        ]))
        out = self.root / "board.html"
        self.run_cli("palette-board", "--input", path, "--out", out)
        html = out.read_text()
        self.assertNotIn("<img src=x", html)
        images = re.findall(r"<img\b[^>]*>", html)
        self.assertEqual(len(images), 2)  # shared brand mark and initially empty image dialog
        self.assertIn('class="brand-mark" src="data:image/svg+xml;base64,', images[0])
        self.assertEqual(images[1], '<img alt="">')
        data = json.loads(re.search(r'id="palette-manifest">(.*?)</script>', html, re.S)[1])
        self.assertEqual(len(data["palettes"]), 2)
        self.assertEqual(len(data["palettes"][0]["sources"]), 2)
        self.assertEqual(data["palettes"][0]["colors"], ["#FFFFFF", "#123456"])
        self.assertIn("page URL not recorded", html)
        self.assertIn('href="https://example.org/observed"', html)
        ids = [palette["id"] for palette in data["palettes"]]
        path.write_text(json.dumps({"palettes": list(reversed(json.loads(path.read_text())))}))
        self.run_cli("palette-board", "--input", path, "--out", out)
        data = json.loads(re.search(r'id="palette-manifest">(.*?)</script>', out.read_text(), re.S)[1])
        self.assertEqual(set(ids), {palette["id"] for palette in data["palettes"]})
        self.assertIn("#/palettes/0", out.read_text())

    def test_palette_rejects_bad_colors_and_executable_links(self):
        path = self.root / "palettes.json"
        out = self.root / "board.html"
        for row in ({"colors": ["red"]}, {"colors": ["#fff"], "url": "javascript:alert(1)"}):
            path.write_text(json.dumps([row]))
            self.run_cli("palette-board", "--input", path, "--out", out, expected=2)
            self.assertFalse(out.exists())


if __name__ == "__main__":
    unittest.main()
