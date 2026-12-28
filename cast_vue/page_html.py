"""Adjusts the rendered HTML of a post body to the page it is shown on.

The body comes from the editor and from django-cast's block templates, which
know neither the heading above it nor its place on the page.
"""

import re
from html import escape

_HEADING = re.compile(r"<(/?)h([1-6])(?=[\s>])", re.IGNORECASE)
_IMAGE = re.compile(r"<img(?=\s)([^>]*)>", re.IGNORECASE)
_FRAME = re.compile(r"<(iframe|video)(?=\s)([^>]*)>", re.IGNORECASE)
# An image after more text than this is below the first screen.
_OPENING_CHARACTERS = 300
_TAG = re.compile(r"<[^>]*>")
_SIDES = re.compile(r'\s(width|height)="(\d+)"')
_CODE = re.compile(r"<pre(?=[\s>])(?![^>]*\stabindex)", re.IGNORECASE)
# django-cast takes 555 pixels for the width of a picture on phones.
_PHONE_WIDTH = re.compile(r'(?<=\ssizes=")\(max-width: 600px\) \d+px')
_LINK = re.compile(r"<a(?=\s)((?:[^>\"']|\"[^\"]*\"|'[^']*')*)>(.*?)</a>", re.IGNORECASE | re.DOTALL)
_NAME = re.compile(r"\s(?:aria-label|aria-labelledby|title)\s*=", re.IGNORECASE)
_ALTERNATIVE_TEXT = re.compile(r"\salt\s*=\s*(?:\"\s*[^\"\s]|'\s*[^'\s]|[^\"'\s>])", re.IGNORECASE)
_LOADING = re.compile(r"\s(?:loading|fetchpriority)\s*=", re.IGNORECASE)


def nest_headings(html: str, level: int) -> str:
    """Put the headings below a heading of ``level - 1`` without skipping a level.

    Editors choose headings by size: a post may begin with an ``h3`` or contain
    an ``h1``. The highest heading of the body gets ``level``, the others keep
    their distance as far as no level is left out.
    """
    used = sorted({int(number) for slash, number in _HEADING.findall(html) if not slash})
    if not used:
        return html
    shift = level - used[0]
    previous = level - 1
    open_levels: list[int] = []

    def replace(match: re.Match[str]) -> str:
        nonlocal previous
        slash, number = match.group(1), int(match.group(2))
        if slash:
            return f"</h{open_levels.pop() if open_levels else min(number + shift, 6)}"
        new = min(number + shift, previous + 1, 6)
        previous = new
        open_levels.append(new)
        return f"<h{new}"

    return _HEADING.sub(replace, html)


def _ratio(attributes: str) -> str:
    """The shape of an image for the stylesheet, which limits its height without moving the text below."""
    sides = dict(_SIDES.findall(attributes))
    if " style=" in attributes or not int(sides.get("width", 0)) or not int(sides.get("height", 0)):
        return ""
    return f' style="--cv-ratio: {int(sides["width"]) / int(sides["height"]):.4f}"'


def load_images(html: str, *, first_is_prominent: bool) -> str:
    """Load images, frames and videos with their posters when they come into view.

    With ``first_is_prominent`` an image at the start of the text is what the
    reader sees first: it is loaded at once and before other files.
    """
    # The text column of the theme is 100vw - 3.5rem. Three quarters of it are enough for photos: very sharp
    # screens still take the large file, the others the small one, which weighs less than half.
    html = _PHONE_WIDTH.sub("(max-width: 600px) calc(75vw - 2.625rem)", html)
    first = _IMAGE.search(html) if first_is_prominent else None
    if first and len(_TAG.sub("", html[: first.start()]).strip()) > _OPENING_CHARACTERS:
        first = None

    def image(match: re.Match[str]) -> str:
        attributes = match.group(1)
        if _LOADING.search(attributes):
            return match.group(0)
        if first and match.start() == first.start():
            return f'<img fetchpriority="high"{_ratio(attributes)}{attributes}>'
        return f'<img loading="lazy" decoding="async"{attributes}>'

    def frame(match: re.Match[str]) -> str:
        tag, attributes = match.groups()
        return match.group(0) if _LOADING.search(attributes) else f'<{tag} loading="lazy"{attributes}>'

    return _FRAME.sub(frame, _IMAGE.sub(image, html))


def name_image_links(html: str, name: str) -> str:
    """Give a link a name that holds only an image without an alternative text."""

    def link(match: re.Match[str]) -> str:
        attributes, inner = match.groups()
        if not _IMAGE.search(inner) or _NAME.search(attributes) or _NAME.search(inner):
            return match.group(0)
        if _ALTERNATIVE_TEXT.search(inner) or _TAG.sub("", inner).strip():
            return match.group(0)
        return f'<a aria-label="{escape(name)}"{attributes}>{inner}</a>'

    return _LINK.sub(link, html)


def scrollable_code(html: str) -> str:
    """Make code blocks reachable by keyboard: long lines scroll sideways."""
    return _CODE.sub('<pre tabindex="0"', html)
