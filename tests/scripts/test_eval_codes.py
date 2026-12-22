import importlib.util
from pathlib import Path

from paper_trail.domain.models import DocumentPage
from paper_trail.ml.extraction import LLMExtractor, _Item, _Reply
from tests.profiles import HU

_spec = importlib.util.spec_from_file_location(
    "eval_codes", Path(__file__).resolve().parents[2] / "scripts" / "ml" / "eval_codes.py")
eval_codes = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(eval_codes)

PAGES = [
    DocumentPage(page_number=1, text="1.2 Einleitung\nEU 2030 ist das Ziel"),
    DocumentPage(page_number=2, text="BS 1.3 Dämmung der Schulen\nMOB 5 Neue Radwege"),
    DocumentPage(page_number=3, text="MOB 5 Neue Radwege, Fortsetzung"),
]


def test_printed_codes_skip_chapters_and_years_and_keep_the_first_page():
    assert eval_codes.printed_codes(PAGES) == {"BS1.3": 2, "MOB5": 2}


def test_score_counts_codes_and_unread_pages():
    extractor = LLMExtractor(None, "fake", HU, window=1)

    def ask(window):
        page = window[0].page_number
        if page == 1:
            return _Reply(items=[])
        if page == 3:
            return None  # one line, can't be split: an unusable answer
        return _Reply(items=[_Item(type="measure", normalized_title="BS 1.3 Dämmung",
                                   text="Dämmung der Schulen", page=2,
                                   excerpt="Dämmung der Schulen")])
    extractor._ask = ask
    out = eval_codes.score(extractor, PAGES)
    assert (out["printed"], out["found"], out["code_recall"]) == (2, 1, 0.5)
    assert (out["candidates"], out["pages"], out["unread"]) == (1, 3, 1)
    assert out["missed"] == {"MOB5": 2}
