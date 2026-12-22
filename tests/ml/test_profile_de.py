"""the German profile (City #2, Münster) reads German council text: money, status, ids"""

import json
import re
from decimal import Decimal
from pathlib import Path

import pytest

from paper_trail.domain.enums import BudgetKind, Status
from paper_trail.ml.entities import classify_status, extract_money
from paper_trail.ml.lang import LanguageProfile

DE = LanguageProfile.from_dict(json.loads(
    (Path(__file__).parents[1] / "fixtures" / "profiles" / "de.json").read_text("utf-8")))


@pytest.mark.parametrize(("sentence", "amount", "kind"), [
    ("Die Gesamtkosten von rund 1,5 Mio. Euro sind im Haushalt veranschlagt.", "1500000",
     BudgetKind.INITIAL_APPROPRIATION),
    ("Die Kostenschätzung liegt bei 2.300.000 Euro.", "2300000", BudgetKind.ESTIMATED_COST),
    ("Der Zuschlag erteilt wurde für 845.120,50 € an die Firma.", "845120.50",
     BudgetKind.CONTRACTED_PRICE),
    ("Laut Jahresabschluss wurden 12,4 Millionen Euro verausgabt.", "12400000",
     BudgetKind.ACTUAL_EXPENDITURE),
    ("Es wurden 450 T€ investiert.", "450000", BudgetKind.REPORTED_EXPENDITURE),
    ("Der Ansatz beträgt 1.250 TEUR.", "1250000", BudgetKind.INITIAL_APPROPRIATION),
])
def test_german_amounts_in_euro_with_their_kind(sentence, amount, kind):
    [found] = extract_money(sentence, DE)
    assert (Decimal(found.amount_native), found.currency, found.kind) == (
        Decimal(amount), "EUR", kind)


def test_a_tonne_or_a_percentage_is_not_money():
    assert extract_money("Bis 2030 sollen 40 Prozent und 5 t CO2 eingespart werden.", DE) == []


def test_status_and_identifiers():
    assert classify_status("Die Photovoltaikanlage wurde 2024 in Betrieb genommen.",
                           DE)[0] is Status.COMPLETED
    assert classify_status("Der Baubeschluss für die Schule liegt vor.",
                           DE)[0] is Status.IN_PREPARATION
    assert re.findall(DE.parcel_re, "auf dem Flurstück Nr. 1234/5 der Gemarkung") == ["1234/5"]
    assert re.findall(DE.procurement_id_re, "Bekanntmachung 2024/S 123-456789") == [
        "2024/S 123-456789"]
    assert DE.deadline_year("Bis 2027 die Hälfte, bis spätestens 2035 klimaneutral.") == 2035
    assert DE.deadline_year("Seit 2020 wurden 300 Bäume gepflanzt.") is None
    assert DE.currency == "EUR" and DE.decimal_comma and DE.ts_config == "german"


def test_budget_words_are_not_a_cancellation_and_in_progress_is_not_done():
    from paper_trail.domain.enums import EvidencePolarity
    from paper_trail.ml.accountability import PassageAuditor
    audit = PassageAuditor(DE)
    # money set aside, a restriction lifted, a supplementary budget, emissions cut: all
    # affirmative
    for affirmative in ("Für die Sanierung sind im Haushalt 500.000 Euro eingestellt.",
                        "Die Sperrung der Straße wurde aufgehoben.",
                        "Der Nachtragshaushalt sieht Mittel für Radwege vor.",
                        "Die CO2-Emissionen wurden um 20 Prozent reduziert."):
        assert audit.polarity(affirmative) is EvidencePolarity.AFFIRMATIVE, affirmative
    assert audit.polarity("Das Projekt wurde eingestellt.") is EvidencePolarity.TERMINATION
    assert audit.polarity("Die Ausschreibung wurde aufgehoben.") is EvidencePolarity.TERMINATION
    assert classify_status("Die Maßnahme wird umgesetzt.", DE)[0] is Status.IN_IMPLEMENTATION
    assert classify_status("Die Maßnahme wurde umgesetzt.", DE)[0] is Status.COMPLETED
