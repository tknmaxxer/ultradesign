#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["Markdown==3.10.2", "fonttools[woff]==4.66.0"]
# ///
"""Render brief.md into a self-contained Zerodesign review board."""

import argparse
from base64 import b64encode
from pathlib import Path
from re import fullmatch
from urllib.parse import unquote, urlsplit
from xml.etree.ElementTree import Element, SubElement

from markdown import Markdown
from markdown.treeprocessors import Treeprocessor
from board_canvas import board_identity, render_board, ui_copy

IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
COPY = {
    "ko": ("브리프", "맞으면 채팅에 ‘진행’, 아니면 바꿀 항목만 알려 주세요."),
    "en": ("Brief", "Point out anything missing or incorrect in the conversation, or reply ‘go ahead’."),
}


class BriefError(ValueError):
    """The source cannot produce a review board."""


class BriefLayout(Treeprocessor):
    def __init__(self, markdown: Markdown, directory: Path, lang: str, stage: str, review: str) -> None:
        super().__init__(markdown)
        self.directory = directory
        self.title = ""
        self.stage = stage
        self.review = review
        self.lang = lang
        self.copy = ui_copy(lang)
        self.options = []

    def panel(self, key: str, title: str, kind: str = "") -> tuple[Element, Element]:
        self.options.append((key, title))
        node = Element("section", {"class": f"node {kind}", "id": key, "dir": "auto", "aria-labelledby": f"{key}-title"})
        label = SubElement(node, "div", {"class": "node-label"})
        handle = SubElement(label, "button", {
            "type": "button", "class": "move-handle", "id": f"{key}-title",
            "aria-label": f"{title} {self.copy['move']}", "title": self.copy["drag"],
        })
        handle.text = title
        return node, SubElement(node, "div", {"class": "frame"})

    def embed_image(self, image: Element) -> None:
        url = urlsplit(image.attrib["src"])
        path = Path(unquote(url.path))
        local = (self.directory / path).resolve()
        mime = IMAGE_TYPES.get(local.suffix.lower())
        if url.scheme or url.netloc or path.is_absolute() or not local.is_relative_to(self.directory) or not mime:
            raise BriefError("Brief images must be local PNG, JPEG, or WebP files inside the brief folder.")
        image.set("src", f"data:{mime};base64,{b64encode(local.read_bytes()).decode('ascii')}")

    def run(self, root: Element) -> Element:
        nodes = list(root)
        if not nodes or nodes[0].tag != "h1" or not any(node.tag == "h2" for node in nodes):
            raise BriefError("Start the brief with one # title and at least one ## section.")
        if any(node.tag == "h1" for node in nodes[1:]):
            raise BriefError("The brief must have only one # title.")
        self.title = "".join(nodes[0].itertext())
        for link in root.iter("a"):
            href = link.get("href", "")
            if urlsplit(href).scheme not in {"https", "http"} and not href.startswith("#"):
                link.attrib.pop("href", None)
        for image in root.iter("img"):
            self.embed_image(image)
        for tag in ("h1", "h2", "h3", "p", "li", "td", "th"):
            for node in root.iter(tag):
                node.set("dir", "auto")

        intro, intro_frame = self.panel("intro", self.stage, "intro")
        intro_frame.append(nodes[0])
        lead = SubElement(intro_frame, "div", {"class": "summary", "dir": "auto"})
        panel = lead
        current = None
        sections = []
        frames: Element | None = None
        for node in nodes[1:]:
            if node.tag == "h2":
                current, panel = self.panel(f"section-{len(sections)+1}", "".join(node.itertext()))
                sections.append(current)
                frames = None
            elif panel is not lead and node.tag == "p" and not (node.text or "").strip() and len(node) and all(
                child.tag == "img" and not (child.tail or "").strip() for child in node
            ):
                if frames is None:
                    frames = SubElement(panel, "div", {"class": "frames"})
                    current.set("class", "node media-card")
                for image in node:
                    figure = SubElement(frames, "figure", {"class": "screen"})
                    caption = image.attrib.pop("title", "") or image.get("alt", "")
                    button = SubElement(figure, "button", {
                        "type": "button", "class": "image-view", "data-caption": caption,
                        "aria-label": f"{caption} {self.copy['picture']}",
                    })
                    image.set("draggable", "false")
                    button.append(image)
                    if caption:
                        SubElement(figure, "figcaption").text = caption
                frames.set("class", "frames frames--paired" if len(frames) == 2 else "frames")
            else:
                frames = None
                target = SubElement(panel, "div", {"class": "table-scroll", "tabindex": "0"}) if node.tag == "table" else panel
                target.append(node)
        if not len(lead):
            intro_frame.remove(lead)
        reply = SubElement(intro_frame, "div", {"class": "reply"})
        SubElement(reply, "strong").text = "검토 요청" if self.lang.lower().split("-")[0] == "ko" else "Review"
        SubElement(reply, "p").text = self.review
        result = Element(self.md.doc_tag)
        left, middle, right = (SubElement(result, "div", {"class": "column"}) for _ in range(3))
        left.append(intro)
        text_panels = [node for node in sections if "media-card" not in node.get("class", "")]
        media_panels = [node for node in sections if "media-card" in node.get("class", "")]
        for node in media_panels:
            middle.append(node)
        for index, node in enumerate(text_panels):
            (left if index == 0 else middle if index == 1 or index % 3 == 2 and not media_panels else right).append(node)
        return result


def render(source: Path, lang: str, board_key: str) -> str:
    """Keep Markdown as the content source and use the shared HTML layout."""
    markdown = Markdown(extensions=["tables", "fenced_code"], output_format="html")
    markdown.preprocessors.deregister("html_block")
    markdown.inlinePatterns.deregister("html")
    stage, review = COPY.get(lang.lower().split("-")[0], COPY["en"])
    layout = BriefLayout(markdown, source.parent, lang, stage, review)
    markdown.treeprocessors.register(layout, "brief_layout", 0)
    content = markdown.convert(source.read_text(encoding="utf-8"))
    return render_board(layout.title, stage, content, layout.options, lang=lang, layout="brief", board_key=board_key)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="brief.md, with one # title and ## sections")
    parser.add_argument("--out", type=Path, help="output HTML (default: brief.html beside source)")
    parser.add_argument("--lang", default="ko", help="document language tag (e.g. ko, en, ja, zh-Hant, ar)")
    args = parser.parse_args()
    if not fullmatch(r"[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*", args.lang):
        parser.error("Use a document language tag such as ko, en, or zh-Hant.")
    source = args.source.resolve()
    target = args.out or source.with_suffix(".html")
    if target.resolve() == source:
        parser.error("Output must not overwrite the brief source.")
    try:
        html = render(source, args.lang, board_identity(target))
        target.write_text(html, encoding="utf-8")
    except (BriefError, OSError) as error:
        parser.error(str(error))
    print(target)


if __name__ == "__main__":
    main()
