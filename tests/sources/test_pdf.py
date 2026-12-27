"""reading a pdf's text"""

from paper_trail.sources.pdf import read_pages
from tests.sources.pdfs import make_pdf


def test_a_word_drawn_in_two_pieces_stays_whole():
    """Word ends a run in the middle of a word and starts the next where it stopped. pypdf before
    7.1 lost count of the gaps in a justified line and read "m easure" """
    # the widths of "a " and "m" in Helvetica, and the gap of 218 the justified line adds
    stopped_at = 72 + (556 + 278 + 218 + 833) * 12 / 1000
    page = make_pdf([], drawn=f"[(a ) -218 (m)] TJ 1 0 0 1 {stopped_at} 720 Tm (easure) Tj")
    assert read_pages(page)[0].text.strip() == "a measure"
