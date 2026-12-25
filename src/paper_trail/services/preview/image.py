"""the picture shown with a shared link to a promise"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from io import BytesIO
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFont

from .promise import PromisePreview

WIDTH, HEIGHT = 1200, 630  # what sites that show previews ask for

# the design: every colour, size and font of the picture is here.
# the colours are the redesign's palette, from Radix Colors (MIT)
GROUND = "#f1f0ef"
DOT = "#d4d3d2"  # black at 12% on the ground, as on the site
INK = "#21201c"
MUTED = "#63635e"
MARKER = "#ffe629"
EVIDENCE = "#208368"
REPORTED = "#00749e"  # the council's own word gets no green
WHITE = "#ffffff"
FONT = Path(__file__).parent / "fonts" / "MonaSans.ttf"
STRETCH, WEIGHT = 100, 660  # the font's two axes
# the redesign's own logo. made from logo.svg beside it: rsvg-convert -w 220 -h 256 logo.svg
LOGO = Path(__file__).parent / "logo.png"
# in parts of the font's size: the space between letters, and the height of a line
TITLE_SPACING, SMALL_SPACING = -0.055, -0.03
TITLE_LINE, SMALL_LINE = 1.24, 1.5
STROKE_GAP = 0.08  # of a title's line, left free between two strokes

MARGIN = 64
DOT_GAP, DOT_SIZE = 28, 2
LOGO_SIZE, NAME_SIZE = (55, 64), 40
FACT_SIZE, FACT_GAP = 34, 20  # the gap between the result and the count
TITLE_SIZES = (112, 96, 84, 72, 62, 52)  # the largest that fits
TITLE_TOP, TITLE_BOTTOM = 160, 484
SLANT = 10  # how far a marker stroke's ends lean at most

SMOOTH = 4  # shapes are drawn this much larger and scaled down, Pillow's own edges are jagged


def draw_preview(preview: PromisePreview) -> bytes:
    """a png"""
    image = _desk()
    _logo(image)

    lines, face = _fit_title(preview.title)
    y = TITLE_TOP + (TITLE_BOTTOM - TITLE_TOP - face.height * len(lines)) // 2
    hand = Random(preview.id)  # the same strokes each time the promise is drawn
    for line in lines:
        _marked(image, MARGIN, y, line, face, hand)
        y += face.height

    fact = _face(FACT_SIZE, SMALL_SPACING, SMALL_LINE)
    x, y = MARGIN, HEIGHT - MARGIN - fact.height
    if preview.result:
        colour = REPORTED if preview.verdict == "reported" else EVIDENCE
        x = _label(image, x, y, preview.result, fact, colour) + FACT_GAP
    detail = _shorten(preview.detail, lambda text: fact.width(text) <= WIDTH - MARGIN - x)
    _plain(image, x, y, detail, fact, MUTED)

    png = BytesIO()
    image.save(png, "PNG", optimize=True)
    return png.getvalue()


@dataclass(frozen=True)
class _Face:
    """a font with space between its letters. Pillow only has a setting for that between lines"""
    font: ImageFont.FreeTypeFont
    spacing: float
    height: int

    @property
    def padding(self) -> int:
        return round(self.font.size * 0.35)

    def width(self, text: str) -> float:
        return self.font.getlength(text) + self.spacing * (len(text) - 1)

    def write(self, image: Image.Image, x: float, y: int, text: str, colour: str) -> None:
        """the text in a line whose top is at y"""
        draw = ImageDraw.Draw(image)
        # a little below the middle, where capitals and small letters together look centred
        baseline = y + round(self.height / 2 + self.font.size * 0.33)
        for i, letter in enumerate(text):
            # measured from the start, so that the font's kerning stays
            left = x + self.width(text[:i + 1]) - self.width(letter)
            draw.text((left, baseline), letter, colour, self.font, anchor="ls")


@lru_cache
def _face(size: int, spacing: float, line: float) -> _Face:
    # the basic layout is in every build of Pillow, so the picture is the same everywhere
    font = ImageFont.truetype(FONT, size, layout_engine=ImageFont.Layout.BASIC)
    font.set_variation_by_axes([STRETCH, WEIGHT])
    return _Face(font, spacing * size, round(line * size))


def _paint(image: Image.Image, x: int, y: int, size: tuple[int, int], colour: str,
           shape: Callable[[ImageDraw.ImageDraw], None]) -> None:
    """a shape with smooth edges. it is drawn SMOOTH times larger, from its own top left"""
    mask = Image.new("L", (size[0] * SMOOTH, size[1] * SMOOTH))
    shape(ImageDraw.Draw(mask))
    image.paste(colour, (x, y), mask.reduce(SMOOTH))


def _desk() -> Image.Image:
    """the empty ground with its dots, each in the middle of a square"""
    tile = Image.new("RGB", (DOT_GAP, DOT_GAP), GROUND)
    middle, radius = DOT_GAP * SMOOTH / 2, DOT_SIZE * SMOOTH / 2
    _paint(tile, 0, 0, tile.size, DOT, lambda draw: draw.circle((middle, middle), radius, 255))
    desk = Image.new("RGB", (WIDTH, HEIGHT))
    for x in range(0, WIDTH, DOT_GAP):
        for y in range(0, HEIGHT, DOT_GAP):
            desk.paste(tile, (x, y))
    return desk


def _logo(image: Image.Image) -> None:
    logo = Image.open(LOGO).resize(LOGO_SIZE, Image.Resampling.LANCZOS)
    image.paste(logo, (MARGIN, MARGIN), logo)
    name = _face(NAME_SIZE, SMALL_SPACING, SMALL_LINE)
    _plain(image, MARGIN + logo.width + name.padding, MARGIN + (logo.height - name.height) // 2,
           "Paper Trail", name, INK)


def _plain(image: Image.Image, x: int, y: int, text: str, face: _Face, colour: str) -> None:
    """words straight on the desk, without the dots that would be behind them"""
    # whole squares, so that no dot is cut
    top = y // DOT_GAP * DOT_GAP
    right = -(-(x + face.width(text)) // DOT_GAP) * DOT_GAP
    bottom = -(-(y + face.height) // DOT_GAP) * DOT_GAP
    ImageDraw.Draw(image).rectangle((x, top, right - 1, bottom - 1), GROUND)
    face.write(image, x, y, text, colour)


def _marked(image: Image.Image, x: int, y: int, text: str, face: _Face, hand: Random) -> None:
    """words under a stroke of the marker, its ends as slanted as the hand leaves them"""
    gap = round(face.height * STROKE_GAP)
    width, height = round(face.width(text)) + 2 * face.padding, face.height - gap
    a, b, c, d = (hand.uniform(0, SLANT) for _ in range(4))
    corners = [(a, 0), (width - b, 0), (width - c, height), (d, height)]
    _paint(image, x, y + gap // 2, (width, height), MARKER, lambda draw: draw.polygon(
        [(left * SMOOTH, top * SMOOTH) for left, top in corners], 255))
    face.write(image, x + face.padding, y, text, INK)


def _label(image: Image.Image, x: int, y: int, text: str, face: _Face, colour: str) -> int:
    """words in a rounded label; where its right edge is"""
    size = (round(face.width(text)) + 2 * face.padding, face.height)
    _paint(image, x, y, size, colour, lambda draw: draw.rounded_rectangle(
        (0, 0, size[0] * SMOOTH - 1, size[1] * SMOOTH - 1), face.padding * SMOOTH, 255))
    face.write(image, x + face.padding, y, text, WHITE)
    return x + size[0]


def _fit_title(title: str) -> tuple[list[str], _Face]:
    """its lines in the largest size it fits in, shortened when even the smallest is too large"""
    for size in TITLE_SIZES:
        face = _face(size, TITLE_SPACING, TITLE_LINE)
        if lines := _lines(title, face):
            return lines, face
    return _lines(_shorten(title, lambda text: bool(_lines(text, face))), face), face


def _lines(text: str, face: _Face) -> list[str]:
    """the text broken into lines, or none when it doesn't fit the room for the title"""
    room = WIDTH - 2 * MARGIN - 2 * face.padding
    lines: list[str] = []
    for word in text.split():
        if lines and face.width(f"{lines[-1]} {word}") <= room:
            lines[-1] += f" {word}"
        elif face.width(word) <= room:
            lines.append(word)
        else:
            return []
    return lines if len(lines) * face.height <= TITLE_BOTTOM - TITLE_TOP else []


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
