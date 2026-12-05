"""Shared, standalone review-canvas renderer; board tools supply the content."""

from base64 import b64encode
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import re
from string import Template
from uuid import uuid4

from fontTools import subset
from fontTools.ttLib import TTFont

ASSETS = Path(__file__).resolve().parents[1] / "assets"
TEMPLATES = ASSETS / "templates"
FONTS = {
    "sans": "Noto Sans",
    "sanskr": "Noto Sans KR",
    "sansarabic": "Noto Sans Arabic",
    "sansdevanagari": "Noto Sans Devanagari",
    "sansthai": "Noto Sans Thai",
    "sanshebrew": "Noto Sans Hebrew",
}
CJK_FONTS = {"jp": "Noto Sans JP", "sc": "Noto Sans SC", "tc": "Noto Sans TC"}
RTL_LANGUAGES = {"ar", "ckb", "dv", "fa", "he", "ps", "sd", "ug", "ur", "yi"}
RTL_SCRIPTS = {"adlm", "arab", "hebr", "nkoo", "nko", "syrc", "thaa"}

COPY = {
    "ko": {
        "canvas_label": "브리프 무한 캔버스", "add_card": "카드 추가", "edit_card": "카드 수정",
        "edit": "수정", "move": "카드 이동", "drag": "드래그 또는 방향키로 이동",
        "hint": "빈 공간: 캔버스 이동 · 카드: 위치 변경 · 휠: 확대/축소",
        "nav_label": "캔버스 이동", "overview": "전체", "jump_label": "보드 영역으로 이동",
        "jump_text": "영역 이동", "zoom_label": "확대 및 축소", "zoom_out": "축소", "zoom_in": "확대",
        "close": "닫기", "note_title": "제목", "note_body": "내용", "cancel": "취소", "save": "저장",
        "save_error": "브라우저 저장 공간을 사용할 수 없습니다. 새로고침하면 변경 내용이 사라질 수 있습니다.",
        "read_error": "저장된 배치를 읽을 수 없습니다. 기본 배치를 사용합니다.",
        "picture": "전체 캡처 보기",
        "feedback": "의견", "feedback_title": "의견 보내기", "send": "보내기", "sending": "보내는 중…",
        "feedback_hint": "이 카드에 대한 의견이 에이전트에게 전달됩니다. 선택이나 승인으로 기록되지는 않습니다.",
        "send_error": "보내지 못했습니다. 다시 시도해 주세요.", "waiting": "답변 대기", "replied": "답변",
        "go_to_card": "원래 카드로 이동", "revision": "수정본이 준비됐습니다.", "reload": "다시 불러오기",
        "disconnected": "로컬 연결이 끊겼습니다. 보드를 다시 열어 주세요.",
    },
    "en": {
        "canvas_label": "Infinite review canvas", "add_card": "Add card", "edit_card": "Edit card",
        "edit": "Edit", "move": "Move card", "drag": "Drag or use arrow keys to move",
        "hint": "Drag space to pan · Drag cards to move · Wheel to zoom",
        "nav_label": "Canvas navigation", "overview": "Fit", "jump_label": "Jump to card",
        "jump_text": "Jump to", "zoom_label": "Zoom controls", "zoom_out": "Zoom out", "zoom_in": "Zoom in",
        "close": "Close", "note_title": "Title", "note_body": "Content", "cancel": "Cancel", "save": "Save",
        "save_error": "Browser storage is unavailable. Changes may be lost on reload.",
        "read_error": "Could not read the saved layout. Showing the default layout.",
        "picture": "View full capture",
        "feedback": "Comment", "feedback_title": "Send a comment", "send": "Send", "sending": "Sending…",
        "feedback_hint": "The agent receives this comment about the card. It is not recorded as a pick or an approval.",
        "send_error": "Could not send. Try again.", "waiting": "Awaiting reply", "replied": "Reply",
        "go_to_card": "Go to the card", "revision": "A revised board is ready.", "reload": "Reload",
        "disconnected": "The local connection was lost. Reopen the board.",
    },
}


def board_identity(path):
    """Reuse the ID of a board already rendered at this path so notes and feedback stay attached to a revision."""
    try:
        found = re.search(r'<body data-board="([0-9a-f-]{36})"', Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        found = None
    return found.group(1) if found else str(uuid4())


def ui_copy(lang):
    return COPY.get(lang.lower().split("-")[0], COPY["en"])


def font_css(text, lang):
    """Subset the bundled Noto families to the actual board and its controls."""
    used = {ord(char) for char in text} | set(range(32, 127))
    remaining = used.copy()
    faces, families = [], []
    primary, *subtags = lang.lower().split("-")
    if primary == "zh":
        cjk = "tc" if {"hant", "tw", "hk", "mo"}.intersection(subtags) and "hans" not in subtags else "sc"
    else:
        cjk = "jp" if primary == "ja" or any(0x3040 <= code <= 0x30FF for code in used) else "sc"
    for slug, family in (*FONTS.items(), (f"sans{cjk}", CJK_FONTS[cjk])):
        with TTFont(ASSETS / f"fonts/noto-{slug}.woff2", recalcTimestamp=False) as font:
            cmap = font.getBestCmap()
            if not remaining.intersection(cmap):
                continue
            remaining.difference_update(cmap)
            options = subset.Options()
            options.layout_features = ["*"]
            subsetter = subset.Subsetter(options=options)
            subsetter.populate(unicodes=used.intersection(cmap))
            subsetter.subset(font)
            output = BytesIO()
            font.save(output)
        family = f"'ZD {family}'"
        families.append(family)
        data = b64encode(output.getvalue()).decode("ascii")
        faces.append(
            f"@font-face {{ font-family: {family}; src: url(data:font/woff2;base64,{data}) format('woff2'); "
            "font-style: normal; font-weight: 100 900; font-display: swap; }"
        )
    return "\n    ".join(faces), ", ".join(families)


class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        self.parts.extend(value for name, value in attrs if name in {"aria-label", "alt", "title"} and value)


def card(key, label, body, *, lang="en", kind="", caption="", attributes=""):
    copy = ui_copy(lang)
    key, label = escape(key), escape(label)
    return (
        f'<section class="node {escape(kind)}" id="{key}" dir="auto" aria-labelledby="{key}-title"{attributes}>'
        f'<div class="node-label"><button class="move-handle" type="button" id="{key}-title" '
        f'aria-label="{label} {escape(copy["move"])}" title="{escape(copy["drag"])}">{label}</button>'
        f'{f"<span>{escape(caption)}</span>" if caption else ""}</div><div class="frame">{body}</div></section>'
    )


def screen(src, caption, *, alt="", lang="en", image_class="", width=None):
    label = f"{caption} {ui_copy(lang)['picture']}"
    return (
        f'<figure class="screen"><button type="button" class="image-view" aria-label="{escape(label)}" '
        f'data-caption="{escape(caption)}"><img draggable="false" src="{escape(src)}" '
        f'alt="{escape(alt)}" class="{escape(image_class)}"{f" width={width}" if width else ""}></button>'
        f'<figcaption>{escape(caption)}</figcaption></figure>'
    )


def render_board(title, stage, content, options, *, board_key, lang="en", layout="cards",
                 actions="", rated=False, extra=""):
    """`options` lists every card as (id, label); the local server accepts feedback only for these cards."""
    copy = ui_copy(lang)
    parser = VisibleText()
    parser.feed(content + actions)
    text = " ".join([title, stage, *copy.values(), *parser.parts, *(label for _, label in options)])
    # Include rating states that appear only after an API response.
    if rated:
        text += " 저장됨 저장 중… 이 보드는 더 이상 제출할 수 없거나 이미 저장됐습니다. 저장하지 못했습니다. 다시 시도해 주세요. 로컬 연결이 끊겼습니다. 보드를 다시 열어 주세요. 제출하려면 로컬 제출 주소로 이 보드를 열어 주세요."
    faces, stack = font_css(text, lang)
    primary, *subtags = lang.lower().split("-")
    script_tag = next((part for part in subtags if len(part) == 4 and part.isalpha()), "")
    direction = "rtl" if (script_tag in RTL_SCRIPTS if script_tag else primary in RTL_LANGUAGES) else "ltr"
    script = (TEMPLATES / "board-canvas.js").read_bytes().decode("utf-8")
    digest = b64encode(sha256(script.encode("utf-8")).digest()).decode("ascii")
    policy = (
        f"default-src 'none'; img-src 'self' data: file:; font-src data:; media-src 'self' file:; "
        f"style-src 'unsafe-inline'; script-src 'sha256-{digest}'" + (" 'self'" if rated else "")
        + "; connect-src 'self'; base-uri 'none'; form-action 'none'"
    )
    manifest = json.dumps({"board": board_key, "cards": [[key, label] for key, label in options]}, ensure_ascii=False)
    # An application/json script is data, never executable; escape its HTML boundary.
    manifest = manifest.replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e")
    mark = b64encode((ASSETS / "brand/mark.svg").read_bytes()).decode("ascii")
    return Template((TEMPLATES / "board.html").read_text(encoding="utf-8")).substitute(
        **{key: escape(value) for key, value in copy.items()},
        lang=escape(lang), direction=direction, title=escape(title), stage=escape(stage),
        content=content, actions=actions, layout=layout, board_key=escape(board_key),
        rated="true" if rated else "false", i18n=escape(json.dumps(copy, ensure_ascii=False)),
        options="".join(f'<option value="{escape(key)}">{escape(label)}</option>' for key, label in options),
        policy=escape(policy), font_faces=faces, font_stack=stack,
        css=(TEMPLATES / "board-canvas.css").read_text(encoding="utf-8"),
        script=script, brand_mark=f"data:image/svg+xml;base64,{mark}",
        font_license=(ASSETS / "fonts/OFL.txt").read_text(encoding="utf-8"),
        form_open='<form id="ratings">' if rated else "", form_close="</form>" if rated else "",
        rating_script='<script type="module" src="ratings.js"></script>' if rated else "",
        extra=extra, manifest=manifest,
    )
