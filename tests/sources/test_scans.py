"""a scanned page read by the real Docling, as ingest does it. it loads (and the first time
downloads) about 530 MB of models, so a plain run leaves it out: .github/workflows/scans.yml"""

import io

import pytest
from PIL import Image, ImageDraw, ImageFont

from paper_trail.sources.parsers import DoclingDocumentParser, PypdfDocumentParser


def _scan(line: str) -> bytes:
    """a one-page pdf that is only a picture of the text, as a scanner makes it"""
    page = Image.new("RGB", (1240, 1754), "white")  # a4 at 150 dpi
    ImageDraw.Draw(page).text((120, 200), line, "black", ImageFont.load_default(size=44))
    pdf = io.BytesIO()
    page.save(pdf, "PDF", resolution=150)
    return pdf.getvalue()


@pytest.mark.models
def test_a_scanned_page_is_read_from_its_picture():
    scan = _scan("The council planted street trees in 2025")
    assert PypdfDocumentParser().pages(scan)[0].text.strip() == ""  # no text layer to read
    # the parser itself, not the fallback the app wraps it in: that one hides a failure
    (page,) = DoclingDocumentParser().pages(scan)
    assert page.page_number == 1
    # a wrong letter here or there is normal, a missing line isn't
    found = [word for word in ("council", "planted", "street", "trees", "2025")
             if word in page.text.lower()]
    assert len(found) >= 3, page.text
