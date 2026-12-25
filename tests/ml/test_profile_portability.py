"""nothing hungarian should leak into a non-hungarian deployment"""

from paper_trail.ml.accountability import PassageAuditor
from paper_trail.ml.entities import extract_money
from paper_trail.ml.lang import LanguageProfile
from tests.profiles import EN, HU


def test_english_money_is_not_forint():
    rows = extract_money("The council approved a budget of £2.5 million for street trees.", EN)
    assert [(r.currency, r.amount_native, r.amount_huf) for r in rows] == [
        ("GBP", "2500000.0", None)]


def test_hungarian_ids_need_the_hungarian_profile():
    text = "EKR001234562021 szerződés, 36542/1 hrsz."
    assert PassageAuditor(HU).procurement_ids(text) == ["EKR001234562021"]
    assert PassageAuditor(HU).parcels(text) == ["36542/1"]
    assert PassageAuditor(EN).procurement_ids(text) == []
    assert PassageAuditor(EN).parcels(text) == []
    assert PassageAuditor(LanguageProfile.empty()).parcels(text) == []


def test_old_profiles_with_a_word_list_still_load():
    p = LanguageProfile.from_dict({"code": "hu", "name": "Hungarian", "stemmer": "hungarian",
                                   "ts_config": "hungarian", "currency": "HUF",
                                   "currency_words": ["Ft", "forint"]})
    assert p.currency_words == {"Ft": "HUF", "forint": "HUF"}


def test_profiles_in_the_db_with_the_old_regex_ner_keys_still_load():
    p = LanguageProfile.from_dict({"code": "hu", "name": "Hungarian", "stemmer": "hungarian",
                                   "ts_config": "hungarian", "months_re": "január",
                                   "org_suffixes_re": "Zrt", "intent_re": "cél"})
    assert p.code == "hu"


def test_old_profiles_name_the_budapest_owners_as_before():
    p = LanguageProfile.from_dict({"code": "hu", "name": "Hungarian", "stemmer": "hungarian",
                                   "ts_config": "hungarian",
                                   "jurisdiction_cues": {"public_utility_water": ["vízmű"]}})
    assert p.default_jurisdiction == "district_municipality"
    assert ("public_utility_water", "Water utility", ("vízmű",)) in p.jurisdictions
    assert PassageAuditor(p).jurisdiction("a vízmű felújítja") == "public_utility_water"
    # an owner the old profile gave no cues stays choosable
    assert p.jurisdiction_codes == ("district_municipality", "metropolitan_municipality",
                                    "public_utility_water", "public_utility_heating",
                                    "national_government")


def test_a_profile_needs_a_municipality_and_no_blank_codes():
    import pytest
    base = {"code": "x", "name": "X", "stemmer": "english", "ts_config": "simple"}
    for bad in ([], [{"code": " ", "label": "Blank"}]):
        with pytest.raises(ValueError, match="jurisdiction"):
            LanguageProfile.from_dict({**base, "jurisdictions": bad})
    # left out, the default single municipality holds
    assert LanguageProfile.from_dict(base).jurisdiction_codes == ("municipality",)


def test_a_deadline_pattern_has_to_compile_and_capture_only_the_year():
    import pytest
    base = {"code": "x", "name": "X", "stemmer": "english", "ts_config": "simple"}
    for bad in (r"by (20\d\d", r"by 20\d\d", r"(by|until) (20\d\d)"):
        with pytest.raises(ValueError, match="deadline_re"):
            LanguageProfile.from_dict({**base, "deadline_re": bad})
    good = LanguageProfile.from_dict({**base, "deadline_re": r"by (20\d\d)"})
    assert good.deadline_year("by 2030") == 2030


def test_the_first_topic_a_title_names_wins_and_its_cues_begin_a_word():
    import pytest
    base = {"code": "x", "name": "X", "stemmer": "english", "ts_config": "simple"}
    move = {"code": "move", "label": "Getting around", "cues": ["bike", "bus"]}
    green = {"code": "green", "cues": ["tree"]}
    profile = LanguageProfile.from_dict({**base, "topics": [move, green]})
    assert profile.topic("Bike racks under street trees") == "move"
    assert profile.topic("Trees") == "green"
    assert profile.topic("Help for businesses, not the abbreviation") == "move"  # a stem cue
    assert profile.topic("A rebus") is None
    assert LanguageProfile.from_dict(base).topic("Trees") is None
    assert profile.topics[1][1] == "green"  # a topic without a label shows its code
    assert LanguageProfile.from_dict(profile.to_dict()) == profile
    blank, taken = {"code": " ", "cues": ["x"]}, {"code": "other", "cues": ["x"]}
    for bad in ([move, move], [blank], [taken], [{"code": "y", "cues": [""]}]):
        with pytest.raises(ValueError, match="topic"):
            LanguageProfile.from_dict({**base, "topics": bad})


def test_a_council_letter_says_which_promise_it_asks_about():
    import pytest

    base = {"code": "xx", "name": "X", "stemmer": "english", "ts_config": "simple"}
    body = "Page {page}: {quote} {link}"
    good = LanguageProfile.from_dict({**base, "council_letter": {"subject": "S", "body": body}})
    assert LanguageProfile.from_dict(good.to_dict()) == good
    assert LanguageProfile.from_dict(base).council_letter == {}
    for bad in ({"subject": "S"}, {"subject": " ", "body": body},
                {"subject": "S", "body": "Page {page}: {quote}"}):
        with pytest.raises(ValueError, match="council_letter"):
            LanguageProfile.from_dict({**base, "council_letter": bad})


def test_an_english_council_owns_its_commitments_and_never_a_budapest_district():
    assert EN.jurisdiction_codes == ("municipality",)
    assert PassageAuditor(EN).jurisdiction("The council will plant 500 trees") == "municipality"
    assert LanguageProfile.from_dict(EN.to_dict()).jurisdictions == EN.jurisdictions
