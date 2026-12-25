"""extraction + receipt invariants"""

import pytest
from pydantic import ValidationError

from paper_trail.domain.models import DocumentPage, PolicyCandidate
from paper_trail.ml.extraction import NoExtractor
from tests.profiles import HU


def test_candidate_requires_page_and_excerpt():
    with pytest.raises(ValidationError):
        PolicyCandidate(document_id=1, text="t", normalized_title="t",
                        source_page=0, source_excerpt="x")
    with pytest.raises(ValidationError):
        PolicyCandidate(document_id=1, text="t", normalized_title="t",
                        source_page=3, source_excerpt="")


@pytest.mark.parametrize("model,thinking_off", [("Qwen/Qwen3-4B-AWQ", True), ("gemma3", False)])
def test_llm_turns_off_qwen3_thinking_and_keeps_only_verbatim_receipts(
        monkeypatch, model, thinking_off):
    from types import SimpleNamespace

    from paper_trail.domain.models import DocumentPage
    from paper_trail.ml.extraction import LLMExtractor
    sent = {}
    reply = ('{"items": ['
             '{"page": 1, "type": "target", "text": "t", "normalized_title": "t",'
             ' "excerpt": "2030-ra 40%-kal csökken"},'
             '{"page": 1, "type": "target", "text": "x", "normalized_title": "x",'
             ' "excerpt": "nincs az oldalon"}]}')

    def create(extra_body=None, **request):
        sent.update(request, **(extra_body or {}))
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=reply))])
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    page = DocumentPage(page_number=1, text="A kibocsátás 2030-ra 40%-kal csökken.")
    found = LLMExtractor(client, model, HU, window=1).extract([page])
    assert ("chat_template_kwargs" in sent) is thinking_off
    assert [c.source_excerpt for c in found] == ["2030-ra 40%-kal csökken"]


def test_lead_code_comes_off_the_title():
    from paper_trail.ml.section_codes import lead_code
    assert [lead_code(t) for t in ("M1.1.2 Távhő", "Ks1: szabályok", "Má-1 ÜHG", "Ms-3",
                                   "2030-ra csökken", "Távhő fejlesztése", "A1. cél",
                                   "1.01 Carbon roadmap", "2030 target",
                                   "1.5 million trees planted")] == [
        "M1.1.2", "Ks1", "Má-1", "Ms-3", None, None, "A1", "1.01", None, None]


def test_profile_roundtrips_and_no_llm_finds_nothing():
    from paper_trail.ml.lang import LanguageProfile
    assert LanguageProfile.from_dict(HU.to_dict()) == HU
    page = DocumentPage(page_number=1, text="M1.2 Zöld középületek")
    assert list(NoExtractor().extract_windows([page])) == [([page], [])]


def test_dense_page_that_blows_the_token_budget_gets_asked_in_halves():
    from paper_trail.domain.models import DocumentPage
    from paper_trail.ml.asking import _Item, _Reply
    from paper_trail.ml.extraction import LLMExtractor
    page = DocumentPage(page_number=7, text="Fák ültetése a parkban.\nNapelemek az iskolákon.")
    asked = []

    def ask(pages):
        asked.append(pages[0].text)
        if "\n" in pages[0].text:
            return None  # whole page: json cut off at max_tokens
        line = pages[0].text.rstrip(".")
        return _Reply(items=[_Item(type="measure", normalized_title=line, text=line,
                                   page=7, excerpt=line)])
    ex = LLMExtractor(None, "fake", HU, window=1)
    ex._ask = ask
    found = ex.extract([page])
    assert asked == [page.text, "Fák ültetése a parkban.", "Napelemek az iskolákon."]
    # receipts checked against the full page, both halves count
    assert [c.source_excerpt for c in found] == ["Fák ültetése a parkban", "Napelemek az iskolákon"]


def test_receipt_survives_pdf_spaces_inside_words():
    from paper_trail.ml.quotes import source_excerpt
    page = "a fejlesztések bizonyít ékalapú \ntervezése érdekében, létr e hozza"
    # the model quotes the clean words, the page keeps its broken ones
    assert source_excerpt(page, "bizonyítékalapú tervezése") == "bizonyít ékalapú \ntervezése"
    assert source_excerpt(page, "létre hozza") == "létr e hozza"
    assert source_excerpt(page, "napelemek") is None and source_excerpt(page, "  ") is None


def test_receipt_survives_a_word_split_at_the_end_of_a_line():
    from paper_trail.ml.quotes import source_excerpt
    page = "Klima-\nschutzkon- \n  zept für die Stadt, Rad\u00adwege und E-\nBikes"
    # a hyphen that only splits the word, one that is the word's own, a soft one
    assert source_excerpt(page, "Klimaschutzkonzept für") == "Klima-\nschutzkon- \n  zept für"
    assert source_excerpt(page, "Klima-schutzkonzept") == "Klima-\nschutzkon- \n  zept"
    assert source_excerpt(page, "Radwege und E-Bikes") == "Rad\u00adwege und E-\nBikes"
    assert source_excerpt("Radwege", "Rad\u00adwege") == "Radwege"
    assert source_excerpt("Rad\u00ad\u00adwege", "Radwege") == "Rad\u00ad\u00adwege"
    # inside a line, and between numbers, a hyphen still counts, and a soft one isn't one
    assert source_excerpt("Rad\u00adwege", "Rad-wege") is None
    assert source_excerpt("E-Bikes", "EBikes") is None
    assert source_excerpt("EBikes", "E-Bikes") is None
    assert source_excerpt("2021-\n2030", "20212030") is None
    assert source_excerpt("2021-\n2030", "2021-2030") == "2021-\n2030"
    # no text makes the search run away
    assert source_excerpt("\u00ad" * 60 + "-" * 60 + "y", "-" * 40 + "x") is None


def test_split_words_and_page_numbers_in_an_answer():
    from paper_trail.domain.models import DocumentPage
    from paper_trail.ml.asking import Answer, ReadReport, _Item, _Reply
    from paper_trail.ml.checking import AnswerChecker

    def answer(page, text, *quotes):
        return Answer([DocumentPage(page_number=page, text=text)], _Reply(items=[
            _Item(type="measure", normalized_title="t", text="t", page=named, excerpt=quote)
            for named, quote in quotes]))
    report = ReadReport()
    found = AnswerChecker(HU).candidates([
        # a split label is still a fact sheet's row, a split word that begins like one isn't
        answer(7, "Idő-\ntáv 2021-2030\nForrás-\nokat biztosít a fák ültetésére.",
               (7, "Időtáv 2021-2030"), (7, "Időtáv2021-2030"), (7, "Idő-táv 2021-2030"),
               (7, "Időtáv: 2021-2030"),  # not word for word, but still only a row
               (7, "Forrás-okat biztosít a fák ültetésére.")),
        # page 7 wasn't in this question, so nobody is sent there
        answer(8, "Fák", (7, "Napelemek"), (8, "Napelemek"))], report)
    assert [c.source_excerpt for c in found] == ["Forrás-\nokat biztosít a fák ültetésére."]
    assert report.missing_quotes == {8: 1}


def test_title_code_must_be_on_the_page():
    from paper_trail.ml.section_codes import grounded_title
    page = "1.01 Carbon neutral roadmap for the city. Develop pathways."
    # invented prefix: code goes, the name stays
    assert grounded_title("M1.01 Carbon neutral roadmap", "t", page) == (
        "Carbon neutral roadmap", None)
    # bare made-up code, nothing left: fall back to the text
    assert grounded_title("M1.01", "Develop pathways for the city", page) == (
        "Develop pathways for the city", None)
    assert grounded_title("1.01 Carbon neutral roadmap", "t", page) == (
        "1.01 Carbon neutral roadmap", "1.01")
    assert grounded_title("Roadmap", "t", page) == ("Roadmap", None)
    # a longer code on the page doesn't vouch for a shorter one; its spacing doesn't matter
    longer = "M12 Trees. 11.2 Parks. 1.2.3 Roofs. M 3 Shade in 2030"
    assert [grounded_title(t, "t", longer)[1] for t in ("M1 Trees", "1.2 Parks", "M12 Trees",
                                                        "M3 Shade")] == [None, None, "M12", "M3"]


def _cand(page, quote, title="t"):
    from paper_trail.domain.enums import CandidateType
    from paper_trail.domain.models import PolicyCandidate
    return PolicyCandidate(document_id=0, suggested_type=CandidateType.MEASURE, text="t",
                           normalized_title=title, source_page=page, source_excerpt=quote,
                           excerpt_on_page=True)


def test_dedupe_drops_the_same_passage_twice_on_a_page():
    from paper_trail.ml.quotes import dedupe
    a = _cand(1, "Install green roofs on four primary schools by 2027.")
    again = _cand(1, "green roofs on four primary schools by 2027", title="other")
    elsewhere = _cand(2, "Install green roofs on four primary schools by 2027.")
    different = _cand(1, "Plant 500 street trees in the district.")
    # same wording, other numbers: two commitments, both go to review
    two = _cand(1, "Plant 200 street trees in the district by 2027.")
    five = _cand(1, "Plant 500 street trees in the district by 2027.")
    assert dedupe([a, again, elsewhere, different]) == [a, elsewhere, different]
    assert dedupe([two, five]) == [two, five]
    # a shorter quote of the same passage still merges
    assert dedupe([two, _cand(1, "Plant 200 street trees")]) == [two]
    # a number-free quote doesn't swallow the one that carries the quantity
    roofs = _cand(1, "Install green roofs on primary schools.")
    both = _cand(1, "Install green roofs on primary schools by 2027 and plant 200 trees.")
    assert dedupe([roofs, both]) == [roofs, both]


def test_fact_sheet_rows_are_not_commitments():
    from paper_trail.ml.quotes import form_row
    labels = HU.form_labels
    assert labels, "hu profile should carry its fact-sheet labels"
    for junk in ("Időtáv 2021-2030", "Felelős: Önkormányzat, helyi civil szervezetek",
                 "Mitigációs célkitűzés kódja Adaptációs célkitűzés kódja Ms-1.3 As-1.2",
                 "• Lehetséges forrás VMOP, ZIKOP, TOP Plusz"):
        assert form_row(junk, labels), junk
    for real in ("Zöldtető alkalmazására pilot projektet kell tervezni 2025-ig.",
                 "Forrásokat biztosít az önkormányzat a fák ültetésére.",
                 "Az önkormányzat felelős a fasorok gondozásáért és bővítéséért."):
        assert not form_row(real, labels), real
    # no labels in the profile = rule off
    assert not form_row("Időtáv 2021-2030", ())


def _fake(replies):
    """an extractor whose model answers come from `replies`: page text -> reply, or raises"""
    from paper_trail.ml.extraction import LLMExtractor

    def ask(pages):
        out = replies(pages[0].text if len(pages) == 1 else None)
        if isinstance(out, Exception):
            raise out
        return out
    ex = LLMExtractor(None, "fake", HU, window=1)
    ex._ask = ask
    return ex


def test_a_page_with_a_failed_half_is_left_unfinished_so_it_is_retried():
    import openai

    from paper_trail.domain.models import DocumentPage
    from paper_trail.ml.asking import _Item, _Reply
    lines = ["Fák ültetése.", "Napelemek az iskolákon."]
    page = DocumentPage(page_number=3, text=chr(10).join(lines))

    def replies(text):
        if text is not None and chr(10) in text:
            return None  # cut off json, retry in halves
        if text.startswith("Fák"):
            return openai.APIConnectionError(request=None)
        return _Reply(items=[_Item(type="measure", normalized_title="Napelemek", text=text,
                                   page=3, excerpt="Napelemek az iskolákon")])
    # one half couldn't be read: the page isn't finished, so ingest won't checkpoint it
    assert list(_fake(replies).extract_windows([page])) == []


def test_unusable_json_leaves_the_page_unfinished_but_an_empty_answer_finishes_it():
    from paper_trail.domain.models import DocumentPage
    from paper_trail.ml.asking import _Reply
    bad = DocumentPage(page_number=1, text="Egy sor.")
    empty = DocumentPage(page_number=2, text="Másik sor.")
    ex = _fake(lambda text: None if text == "Egy sor." else _Reply(items=[]))
    done = [([p.page_number for p in pages], cands)
            for pages, cands in ex.extract_windows([bad, empty])]
    assert done == [([2], [])]


def test_a_code_may_use_the_letters_of_any_language():
    from paper_trail.ml.section_codes import lead_code

    assert lead_code("Ü-3 Grünflächen") == "Ü-3"
    assert lead_code("Ł1.2 Zieleń miejska") == "Ł1.2"
    assert lead_code("1.01 Ökostrom für alle") == "1.01"
    # a quantity, a small letter or an all-capital word isn't a code
    assert lead_code("1.5 million trees") is None
    assert lead_code("ma1 nothing") is None
    # spaced codes, as Münster writes them; a year, a phrase or a pollutant isn't one
    assert [lead_code(t) for t in ("BS 1.3: Förderprogramm", "MOB 5 Integriertes ÖPNV",
                                   "AuW 4 Dienstleistungen", "EU 2030 Ziele",
                                   "Ab 3 Jahren", "CO2 sparen", "KP5 Prüfung")] == [
        "BS 1.3", "MOB 5", "AuW 4", None, None, None, None]


def test_a_code_in_any_script_with_its_digits_and_a_stem_that_stays_a_prefix():
    from paper_trail.ml.queries import stemmer_for
    from paper_trail.ml.section_codes import lead_code
    # non-ascii digits and a script without case
    assert lead_code("M١ title") == "M١"
    assert lead_code("Má١ title") == "Má١"
    assert lead_code("中1.2 城市绿化") == "中1.2"
    assert lead_code("MÁ1 x") is None and lead_code("ma1 x") is None
    assert lead_code("1.5 万棵树") is None
    # snowball's "polici" isn't in "policy": what the two share is
    stem = stemmer_for("snowball", "english")
    assert stem("policy") == "polic" and "policy".startswith(stem("policy"))
    assert stem("Cities") == "citi"


def test_one_snowball_stemmer_is_safe_across_threads():
    from concurrent.futures import ThreadPoolExecutor

    from paper_trail.ml.queries import stemmer_for
    stem = stemmer_for("snowball", "english")
    words = ["policy", "cities", "planting", "trees", "renovation"] * 400
    with ThreadPoolExecutor(8) as pool:
        stems = list(pool.map(stem, words))
    alone = {w: stemmer_for("snowball", "english")(w) for w in set(words)}
    assert stems == [alone[w] for w in words]
