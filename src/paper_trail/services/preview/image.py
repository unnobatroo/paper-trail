"""the picture shown with a shared link to a promise"""

from __future__ import annotations

from collections.abc import Callable
from functools import lru_cache
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from PIL.ImageText import Text

from .promise import PromisePreview

WIDTH, HEIGHT = 1200, 630  # what sites that show previews ask for

# the design: every colour and font of the picture is here
GROUND = "#0e3227"
DARK = "#0b1f18"
WHITE = "#ffffff"
MARKER = "#f6e84f"
PROGRESS = "#57c1f7"
RESULT_COLOUR = {"done": MARKER, "progress": PROGRESS}
FONT = Path(__file__).parent / "fonts" / "Archivo.ttf"
WEIGHT, STRETCH = 850, 118  # the font's two axes

MARGIN = 64
LOGO_SIZE = 38
FACT_SIZE = 34
TITLE_SIZES = (88, 76, 64, 54, 46)  # the largest that fits
TITLE_TOP, TITLE_BOTTOM = 158, 480


def draw_preview(preview: PromisePreview) -> bytes:
    """a png"""
    image = Image.new("RGB", (WIDTH, HEIGHT), GROUND)
    draw = ImageDraw.Draw(image)
    logo = _font(LOGO_SIZE)
    x = _block(draw, MARGIN, MARGIN, "Paper", logo, WHITE, DARK)
    _block(draw, x, MARGIN, "Trail", logo, DARK, MARKER)

    lines, font = _fit_title(preview.title)
    height = _block_height(font)
    y = TITLE_TOP + (TITLE_BOTTOM - TITLE_TOP - height * len(lines)) // 2
    for line in lines:
        _block(draw, MARGIN, y, line, font, WHITE, DARK)
        y += height

    fact = _font(FACT_SIZE)
    x, y = MARGIN, HEIGHT - MARGIN - _block_height(fact)
    if preview.result:
        x = _block(draw, x, y, preview.result, fact, DARK, RESULT_COLOUR[preview.verdict])
        x += _padding(fact)
    detail = _shorten(preview.detail, lambda text: fact.getlength(text) <= WIDTH - MARGIN - x)
    draw.text((x, y + _baseline(fact)), detail, WHITE, fact, anchor="ls")

    png = BytesIO()
    image.save(png, "PNG", optimize=True)
    return png.getvalue()


@lru_cache
def _font(size: int) -> ImageFont.FreeTypeFont:
    # the basic layout is in every build of Pillow, so the picture is the same everywhere
    font = ImageFont.truetype(FONT, size, layout_engine=ImageFont.Layout.BASIC)
    font.set_variation_by_axes([WEIGHT, STRETCH])
    return font


def _padding(font: ImageFont.FreeTypeFont) -> int:
    return round(font.size * 0.3)


def _block_height(font: ImageFont.FreeTypeFont) -> int:
    return sum(font.getmetrics()) + round(font.size * 0.1)


def _baseline(font: ImageFont.FreeTypeFont) -> int:
    """where the letters stand, from the top of their block"""
    return font.getmetrics()[0] + round(font.size * 0.05)


def _block(draw: ImageDraw.ImageDraw, x: int, y: int, text: str, font: ImageFont.FreeTypeFont,
           colour: str, ground: str) -> int:
    """words in a solid block; where its right edge is"""
    right = x + round(font.getlength(text)) + 2 * _padding(font)
    draw.rectangle((x, y, right - 1, y + _block_height(font) - 1), ground)
    draw.text((x + _padding(font), y + _baseline(font)), text, colour, font, anchor="ls")
    return right


def _fit_title(title: str) -> tuple[list[str], ImageFont.FreeTypeFont]:
    """its lines in the largest size it fits in, shortened when even the smallest is too large"""
    for size in TITLE_SIZES:
        font = _font(size)
        if lines := _lines(title, font):
            return lines, font
    return _lines(_shorten(title, lambda text: bool(_lines(text, font))), font), font


def _lines(text: str, font: ImageFont.FreeTypeFont) -> list[str]:
    """the text broken into lines, or none when it doesn't fit the room for the title"""
    wrapped = Text(text, font)
    try:
        wrapped.wrap(WIDTH - 2 * MARGIN - 2 * _padding(font))
    except ValueError:  # a word longer than a line
        return []
    lines = wrapped.text.split("\n")
    return lines if len(lines) * _block_height(font) <= TITLE_BOTTOM - TITLE_TOP else []


def _shorten(text: str, fits: Callable[[str], bool]) -> str:
    """the text, or as many of its first words as fit and an ellipsis. only a first word that is
    too long by itself is cut"""
    if fits(text):
        return text
    words = text.split()
    while len(words) > 1:
        words.pop()
        short = " ".join(words).rstrip(".,;:–-") + "…"
        if fits(short):
            return short
    word = words[0]
    while len(word) > 1 and not fits(word + "…"):
        word = word[:-1]
    return word + "…"
