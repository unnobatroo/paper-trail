"""deterministic money, years, status"""

from paper_trail.domain.enums import BudgetKind, Status
from paper_trail.ml import entities
from tests.profiles import EN, HU


def test_money_kinds_stay_distinct():
    est = entities.extract_money(
        "A beruházás becsült költsége 120 millió Ft.", HU)
    assert est[0].kind == BudgetKind.ESTIMATED_COST
    assert est[0].amount_huf == 120_000_000

    alloc = entities.extract_money(
        "A projekt 2,5 milliárd Ft vissza nem térítendő támogatást nyert.",
        HU)
    assert alloc[0].kind == BudgetKind.INITIAL_APPROPRIATION
    assert alloc[0].amount_huf == 2_500_000_000

    spent = entities.extract_money(
        "A munkálatokra eddig 4 millió Ft kifizetésre került.", HU)
    assert spent[0].kind == BudgetKind.REPORTED_EXPENDITURE


def test_ambiguous_money_stays_unclassified():
    mentions = entities.extract_money(
        "A program értéke 300 000 Ft.", HU)
    assert mentions[0].kind is None
    assert mentions[0].amount_huf == 300_000


def test_hungarian_number_separators():
    # '.' and ' ' are thousand separators; ',' is the decimal mark
    m = entities.extract_money("A keretösszeg 300.000 forint.", HU)
    assert m[0].amount_huf == 300_000
    m = entities.extract_money("881.101 Ft kifizetésre került.", HU)
    assert m[0].amount_huf == 881_101


def test_big_decimal_amounts_stay_exact():
    # float made this 4 099 999 999
    assert entities.extract_money("A keret 4,1 milliárd Ft.", HU)[0].amount_huf == 4_100_000_000


def test_years_and_place_base_form():
    assert entities.years("2024. március 15-én, 2030-ra, 1999 és 2024") == ["2024", "2030", "1999"]
    # inflections fold together so passages and commitments meet
    assert (entities.norm_place("Bérkocsis utcában", HU)
            == entities.norm_place("Bérkocsis utcája", HU) == "bérkocsis utcá")


def test_classify_status():
    status, excerpt = entities.classify_status(
        "A felújított tér 2023-ban elkészült és átadásra került.", HU
    )
    assert status == Status.COMPLETED
    assert excerpt

    status, _ = entities.classify_status(
        "Az elmúlt évben több mint 100 új kerékpártámasz jött létre.", HU)
    assert status == Status.IN_IMPLEMENTATION or status == Status.COMPLETED

    status, _ = entities.classify_status("Nincs itt semmi releváns.", HU)
    assert status == Status.UNKNOWN

    status, _ = entities.classify_status(
        "A klímastratégia összefoglalja a kerület helyzetét.", HU,
        is_report=True)
    assert status == Status.BACKGROUND

    status, _ = entities.classify_status(
        "A beruházás becsült költsége 120 millió Ft.", HU, has_money=True)
    assert status == Status.BUDGET


def test_gliner_ner_buckets_and_dedupes(monkeypatch):
    from paper_trail.ml.ner import GlinerNer
    ner = GlinerNer()
    fake = [{"label": "organization", "text": "RÉV8 Zrt."},
            {"label": "organization", "text": "rév8 zrt."},
            {"label": "street, square or park", "text": "Losonci téren"},
            {"label": "date", "text": "2024. március 15-én"}]
    # stub the model, the real one is a 1 gb download
    model = type("M", (), {"inference": lambda self, chunks, *a, **k: [fake for _ in chunks]})()
    monkeypatch.setattr(GlinerNer, "_model", model)
    found = ner.find("x")
    assert (found.orgs, found.places, found.dates) == (
        ["RÉV8 Zrt."], ["Losonci téren"], ["2024. március 15-én"])
    # bare years ride along, matching compares those
    assert ner.find("terv 2030-ra").dates == ["2024. március 15-én", "2030"]
    assert ner.find("   ").orgs == []


def test_gliner_chunks_split_on_words_and_cover_everything():
    from paper_trail.ml.ner import _chunks
    text = " ".join(f"szó{i}" for i in range(500))
    chunks = _chunks(text, 100)
    assert all(len(c) <= 100 for c in chunks)
    assert " ".join(chunks) == text and _chunks("", 100) == []


def test_no_ner_keeps_only_years():
    from paper_trail.ml.ner import NoNer, get_ner
    assert get_ner("none").find("A RÉV8 Zrt. 2024-ben").__dict__ == {
        "orgs": [], "places": [], "dates": ["2024"]}
    assert isinstance(get_ner("none"), NoNer)


def test_a_currency_word_is_a_word_of_its_own():
    # the "ft" of "soft" or "Kft" isn't forint
    assert entities.extract_money("A soft 10000 darab", HU) == []
    assert [m.amount_native for m in entities.extract_money("Kft 50000 forint", HU)] == ["50000"]


def test_a_year_or_a_list_number_is_never_part_of_an_amount():
    for text in ("A 2024. 500 000 Ft értékű", "1. 500 000 Ft a fákra"):
        assert [m.amount_native for m in entities.extract_money(text, HU)] == ["500000"]
    in_2023 = entities.extract_money("In 2023, 500,000 GBP", EN)
    assert [m.amount_native for m in in_2023] == ["500000"]


def test_each_language_writes_its_numbers_its_own_way():
    hu = [m.amount_native for m in entities.extract_money("1 500,5 Ft és 300.000 Ft", HU)]
    en = [m.amount_native for m in entities.extract_money("€1,500.50 and £2.5 million", EN)]
    assert hu == ["1500.5", "300000"] and en == ["1500.50", "2500000.0"]


def test_the_final_accounts_outrank_an_estimate_in_any_profile():
    text = ("The final accounts show actual spend of £2.5 million against an estimated cost"
            " of £3 million")
    assert {m.kind for m in entities.extract_money(text, EN)} == {BudgetKind.ACTUAL_EXPENDITURE}


def test_a_malformed_number_is_no_amount_and_a_cue_starts_a_word():
    # "£123,5" isn't £123 with ",5" dropped; whole tokens or nothing
    assert entities.extract_money("It cost £123,5 overall", EN) == []
    assert [m.amount_native for m in entities.extract_money("£1,500.50, approved", EN)] == [
        "1500.50"]
    # "spent" in "unspent" names no spending
    [m] = entities.extract_money("The estimated cost of the unspent allocation is £3 million.",
                                 EN)
    assert m.kind is BudgetKind.ESTIMATED_COST


def test_a_space_grouped_malformed_number_is_no_amount_from_either_end():
    assert entities.extract_money("It cost £12 34 in all", EN) == []
    assert entities.extract_money("12 34 567 GBP", EN) == []
    # a year that punctuation ends, then an amount, still reads
    assert [m.amount_native for m in entities.extract_money("2024. 500 000 Ft", HU)] == [
        "500000"]


def test_a_quote_is_a_whole_sentence():
    """from the page that confirms the solar panels: a list, then the sentence with the cue"""
    text = ("Az alábbi feladatokra hirdetett eljárást:\n- Műszaki leírás\n"
            "- A tervek bemutatása a Hivatal egységeinek\nA beszerzési eljárás nyerteséről a "
            "Bizottság döntött 2024. április 8-i ülésén. A szerződés a következő hetekben készül.")

    def quote(cue):
        at = text.index(cue)
        return entities._sentence_around(text, at, at + len(cue))

    assert quote("nyerteséről") == ("A beszerzési eljárás nyerteséről a Bizottság döntött "
                                    "2024. április 8-i ülésén.")
    assert quote("Műszaki") == "Műszaki leírás"
    assert quote("bemutatása") == "A tervek bemutatása a Hivatal egységeinek"
    assert quote("feladatokra") == "Az alábbi feladatokra hirdetett eljárást:"
    # a task on the list says nothing about what happened
    task = text.index("bemutatása")
    assert entities._statement_around(text, task, task + 5) == (
        quote("nyerteséről"))
    assert entities._sentence_around("Der Rat hat am 8. April 2024 zugestimmt. Neu.", 5, 8) == (
        "Der Rat hat am 8. April 2024 zugestimmt.")
    notice = "Mondja el!\nKezdete: 2024. december 2.\nVége: 2025. május 1.\nTovábbiak"
    assert entities._sentence_around(notice, 12, 15) == "Kezdete: 2024. december 2."
    assert entities._sentence_around("Kelt 2024. 05. 12. napján. Új.", 5, 9) == (
        "Kelt 2024. 05. 12. napján.")
