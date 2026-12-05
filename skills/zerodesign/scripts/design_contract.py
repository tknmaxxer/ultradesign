"""Read a ZeroDesign DESIGN.md: front matter, sections, tables and component contracts.

Shared by design-check (the repo keeps the contract) and design-index (llms.txt from the contract).
"""

from pathlib import Path
import re

import yaml

COMPONENT = re.compile(r"^\*\*([A-Z][A-Za-z0-9]*)\*\*\s*[—–-]\s*(.+?)\s*$")


class Unreadable(Exception):
    pass


def norm(text):
    return re.sub(r"[^a-z0-9&']+", " ", text.lower().replace("’", "'")).strip()


def front_matter(text):
    """(mapping, number of lines it spans)."""
    match = re.match(r"\A---\r?\n(.*?)\r?\n---(?:\r?\n|\Z)", text, re.S)
    if not match:
        raise Unreadable("DESIGN.md must begin with --- delimited YAML front matter.")
    data = yaml.safe_load(match[1])
    if not isinstance(data, dict):
        raise Unreadable("DESIGN.md front matter must be a mapping.")
    return data, match[0].count("\n")


def leaves(value, prefix):
    if isinstance(value, dict):
        for key, child in value.items():
            yield from leaves(child, f"{prefix}.{key}")
    else:
        yield prefix, value


def headings(lines):
    """[(level, title, line number)] outside fenced code."""
    found, fenced = [], False
    for number, line in enumerate(lines, 1):
        if line.startswith("```"):
            fenced = not fenced
        match = None if fenced else re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", line)
        if match:
            found.append((len(match[1]), match[2], number))
    return found


def section(lines, marks, title, level):
    """(heading line number, body lines) up to the next heading at the same or a higher level, or (None, None)."""
    for index, (depth, name, number) in enumerate(marks):
        if depth == level and norm(name) == norm(title):
            end = next((n for d, _, n in marks[index + 1:] if d <= level), len(lines) + 1)
            return number, lines[number:end - 1]
    return None, None


def table(body):
    """(header cells, [(offset, cells)]) of the first Markdown table in body, or (None, [])."""
    rows, header = [], None
    for offset, line in enumerate(body):
        if line.strip().startswith("|"):
            cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
            if header is None:
                header = cells
            elif not all(re.fullmatch(r":?-{3,}:?", cell) for cell in cells):
                rows.append((offset, cells))
        elif header is not None:
            break
    return header, rows


def contracts(body):
    """{name: {"purpose", "use", "avoid", "offset"}} from `**Name** — purpose` blocks and their bullets."""
    found, current = {}, None
    for offset, line in enumerate(body or []):
        match = COMPONENT.match(line.strip())
        if match:
            current = found[match[1]] = {"purpose": match[2], "use": "", "avoid": "", "offset": offset}
            continue
        bullet = re.match(r"^\s*[-*]\s+When (not )?to use\s*:\s*(.*)$", line, re.I)
        if current and bullet:
            current["avoid" if bullet[1] else "use"] = bullet[2].strip()
    return found


class Contract:
    """A parsed DESIGN.md with its repo."""

    def __init__(self, repo: Path):
        self.repo = repo
        self.path = repo / "DESIGN.md"
        if not self.path.is_file():
            raise Unreadable(f"{self.path} does not exist.")
        self.text = self.path.read_text(encoding="utf-8")
        self.data, self.body_start = front_matter(self.text)
        self.lines = self.text.splitlines()
        self.marks = headings(self.lines)

    def section(self, title, level):
        return section(self.lines, self.marks, title, level)

    def state_rows(self):
        """{component cell: story IDs} from the State matrix."""
        _, body = self.section("State matrix", 3)
        _, rows = table(body or [])
        return {re.sub(r"[`*]", "", cells[0]): re.findall(r"`([^`]+)`", cells[-1]) for _, cells in rows}

    def components(self):
        """{name: path} of public components in src/components (folders starting with _ are private)."""
        sources = self.repo / "src" / "components"
        found = {}
        for path in sorted(sources.rglob("*.tsx")) if sources.is_dir() else []:
            if (re.match(r"^[A-Z][A-Za-z0-9]*$", path.stem) and not path.name.endswith((".stories.tsx", ".test.tsx"))
                    and not any(part.startswith("_") for part in path.relative_to(sources).parts)):
                found.setdefault(path.stem, path)
        return found
