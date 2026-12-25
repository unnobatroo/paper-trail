"""what a shared link shows: the words, the page's tags, and a picture nothing runs out of"""

from io import BytesIO
from types import SimpleNamespace

import pytest
from lxml import html
from PIL import Image, ImageChops

from paper_trail.domain.enums import CandidateType, RelationshipType, ReviewStatus
from paper_trail.domain.models import PolicyCandidate, SourceDocument
from paper_trail.services.preview import image
from paper_trail.services.preview.page import with_preview
from paper_trail.services.preview.promise import PromisePreview, preview_of
from paper_trail.services.workspace_service import Row

DOCUMENTS = {1: SourceDocument(id=1, title="Klímastratégia", publisher="P")}
PAGE = ('<!doctype html>\r\n<html lang="en">\n  <head>\n    <title>Paper Trail</title>\n'
        '    <meta name="description" content="The site." />\n'
        '    <script>const a = "<b>"</script>\n  </head>\n  <body></body>\n</html>\n')


def mention(id=1, title="Fák", page=12, code=None, status=ReviewStatus.ACCEPTED,
            quote="500 fát ültetünk."):
    return PolicyCandidate(id=id, document_id=1, suggested_type=CandidateType.MEASURE, text=title,
                           normalized_title=title, source_page=page, source_excerpt=quote,
                           code=code, review_status=status)


def preview(title="Fák", verdict=None, evidence=0, unrelated=0, group=None, **about):
    trail = SimpleNamespace(relationships=[RelationshipType.UNRELATED] * unrelated
                            + [RelationshipType.DIRECT_IMPLEMENTATION] * evidence)
    return preview_of(Row(id=7, title=title, kind="measure", verdict=verdict, trail=[trail],
                          evidence=evidence + unrelated,
                          group=group or [mention(title=title, **about)]), DOCUMENTS)


@pytest.mark.parametrize("verdict, evidence, summary", [
    ("done", 1, "Evidence it’s done. 1 confirmed source."),
    ("progress", 3, "Evidence found. 3 confirmed sources."),
    ("reported", 1, "Council reports progress. 1 confirmed source."),
    # confirmed sources that show no progress don't make the result ours to spread either
    ("gap", 2, "Page 12 of Klímastratégia."),
    ("gap", 0, "Page 12 of Klímastratégia."),
    ("unsearched", 0, "Page 12 of Klímastratégia."),
    ("review", 0, "Page 12 of Klímastratégia."),
    (None, 0, "Page 12 of Klímastratégia."),
])
def test_only_a_result_that_confirmed_sources_back_is_shown(verdict, evidence, summary):
    shown = preview(verdict=verdict, evidence=evidence)
    assert shown.summary == summary
    tags = with_preview(PAGE, shown, "https://s.example")
    for silent in ("no progress", "0 confirmed", "Searched"):
        assert silent not in tags
    assert (shown.result is None) == (verdict not in ("done", "progress", "reported"))


def test_sources_confirmed_as_unrelated_are_not_counted():
    shown = preview(verdict="progress", evidence=1, unrelated=4)
    assert shown.summary == "Evidence found. 1 confirmed source."


def test_the_page_named_is_that_of_the_mention_a_person_confirmed():
    group = [mention(1, page=3, status=ReviewStatus.REJECTED), mention(2, page=40)]
    assert preview(group=group).detail == "Page 40 of Klímastratégia"


@pytest.mark.parametrize("status", [ReviewStatus.UNREVIEWED, ReviewStatus.REJECTED])
def test_a_promise_nobody_confirmed_has_no_preview(status):
    assert preview(group=[mention(1, status=status), mention(2, status=status)]) is None


def test_a_promise_without_words_has_no_preview():
    assert preview("** **", quote=" ") is None


@pytest.mark.parametrize("title, about, shown", [
    ("**M1.1.1 Fák**", {"code": "M1.1.1"}, "Fák"),
    ("2.1. Fák", {}, "Fák"),
    ("CO2 kibocsátás", {}, "CO2 kibocsátás"),
    ("M1.2.2", {"quote": "500 fát ültetünk."}, "500 fát ültetünk"),
])
def test_the_title_reads_as_it_does_in_the_app(title, about, shown):
    assert preview(title, **about).title == shown


def test_the_page_changes_only_in_its_title_and_the_added_tags():
    made = with_preview(PAGE, preview(verdict="done", evidence=2), "https://s.example")
    before, after = PAGE.split('<title>Paper Trail</title>\n    '
                               '<meta name="description" content="The site." />')
    assert made.startswith(before) and made.endswith(after)
    head = html.fromstring(made).find("head")
    tags = {m.get("property") or m.get("name"): m.get("content") for m in head.findall("meta")}
    assert head.findtext("title") == "Fák · Paper Trail"
    assert tags["description"] == tags["og:description"] and made.count('"description"') == 1
    assert head.find("link").get("href") == tags["og:url"] == "https://s.example/promises/7"
    assert tags["og:image"] == "https://s.example/api/promises/7/preview.png"
    assert (tags["og:image:width"], tags["og:image:height"]) == ("1200", "630")
    assert tags["og:image:alt"] == "Fák. Evidence it’s done. 2 confirmed sources."
    assert tags["twitter:card"] == "summary_large_image"


def test_a_title_cannot_add_markup_or_break_the_replacement():
    nasty = '"><script>x</script> \\1 \\g<0> & \'Fák\''
    made = with_preview(PAGE, PromisePreview(7, nasty, None, 'Page 1 of "S" <b>'), "https://s")
    assert "<script>x" not in made and "<b>." not in made
    head = html.fromstring(made).find("head")
    assert head.findtext("title") == f"{nasty} · Paper Trail"
    assert head.find("meta[@property='og:title']").get("content") == nasty


LONG = ("Az önkormányzati fenntartású intézmények épületenergetikai korszerűsítése, hőszigetelése "
        "és a tetőfelületek napelemes rendszerekkel történő ellátása ") * 4


def drawn_box(picture):
    """where something other than the ground is. a dot of the ground may be there or left out"""
    ground = Image.new("RGB", picture.size, image.GROUND)
    difference = ImageChops.difference(picture, ground)
    dots = ImageChops.difference(image._desk(), ground).convert("L").point(lambda n: 255 * (n > 0))
    difference.paste("black", mask=dots)
    return difference.getbbox()


def test_the_empty_desk_counts_as_nothing_drawn():
    assert drawn_box(image._desk()) is None


@pytest.mark.parametrize("title", ["Fák", LONG, "Megszentségteleníthetetlenség" * 4,
                                   "a " * 200, "Zöldítés " + "ű" * 90 + " vége"])
@pytest.mark.parametrize("verdict, detail", [("done", "12 confirmed sources"),
                                             (None, "Page 3 of " + LONG)])
def test_nothing_runs_out_of_the_picture(title, verdict, detail):
    drawn = Image.open(BytesIO(image.draw_preview(PromisePreview(1, title, verdict, detail))))
    assert (drawn.format, drawn.size) == ("PNG", (1200, 630))
    left, top, right, bottom = drawn_box(drawn)
    margin = image.MARGIN
    # letters may lean a pixel or two out of their box
    assert left >= margin and top >= margin
    assert right <= image.WIDTH - margin + 2 and bottom <= image.HEIGHT - margin


def test_a_long_title_is_shortened_at_a_word():
    lines, _ = image._fit_title(LONG)
    words = " ".join(lines).removesuffix("…").split()
    assert lines[-1].endswith("…") and LONG.split()[:len(words) - 1] == words[:-1]
    assert LONG.split()[len(words) - 1].startswith(words[-1])
    assert image._fit_title("Fák")[0] == ["Fák"]


def test_a_promise_looks_the_same_each_time_it_is_drawn():
    first, again, other = (image.draw_preview(PromisePreview(id, "Fák", None, "Page 1 of S"))
                           for id in (1, 1, 2))
    assert first == again != other


def test_the_letters_stand_closer_than_the_font_sets_them_and_keep_to_their_width():
    face = image._face(100, image.TITLE_SPACING, image.TITLE_LINE)
    assert face.width("Fák") == pytest.approx(face.font.getlength("Fák") - 2 * 5.5)
    picture = Image.new("RGB", (400, 200), image.GROUND)
    face.write(picture, 50, 20, "Fák", image.INK)
    left, _, right, _ = ImageChops.difference(
        picture, Image.new("RGB", picture.size, image.GROUND)).getbbox()
    assert 50 <= left < 65 and 50 + face.width("Fák") - 15 < right <= 50 + face.width("Fák") + 2


def test_the_font_has_the_letters_of_the_strategies():
    font = image._face(60, 0, 1).font
    missing = bytes(font.getmask("\U0001f333"))  # what the font draws for a letter it hasn't got
    for letter in "őűŐŰáéíóöúüßäÄÖÜẞ–…“”„":
        assert bytes(font.getmask(letter)) != missing, letter


def test_the_colours_have_enough_contrast():
    def light(colour):
        parts = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b

    def contrast(one, other):
        dark, bright = sorted([light(one), light(other)])
        return (bright + 0.05) / (dark + 0.05)

    assert contrast(image.INK, image.MARKER) >= 7  # the title
    for text, ground in [(image.INK, image.GROUND), (image.MUTED, image.GROUND),
                         (image.WHITE, image.EVIDENCE), (image.WHITE, image.REPORTED)]:
        assert contrast(text, ground) >= 4.5, (text, ground)
