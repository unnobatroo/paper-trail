"""deterministic bits gliner and the llm don't do: money, bare years, status cues

regexes on purpose, money has to be exact and checkable
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from functools import lru_cache

from ..domain.enums import BudgetKind, Status
from .lang import LanguageProfile

_YEAR_RE = re.compile(r"\b(19|20)\d{2}\b")


# the later the budget state, the stronger the claim: a sentence naming both the final accounts
# and an estimate is about the final accounts. a rule, so it lives here and not in a profile's
# key order
BUDGET_PRECEDENCE = (
    BudgetKind.ACTUAL_EXPENDITURE, BudgetKind.CONTRACTED_PRICE, BudgetKind.AMENDED_APPROPRIATION,
    BudgetKind.INITIAL_APPROPRIATION, BudgetKind.REPORTED_EXPENDITURE, BudgetKind.ESTIMATED_COST,
)


def _number(profile: LanguageProfile) -> str:
    """one written amount: digits, thousands groups of exactly three digits, an optional decimal
    part. the separators follow the language ("1 500,5" or "1,500.5"), and a group never spans a
    separator plus a space, so "2024. 500 000 Ft" is a year and then 500 000"""
    if profile.decimal_comma:
        group, decimal = r"[ .  ]", ","
    else:
        group, decimal = r"[ ,  ]", r"\."
    # the whole run of digits or nothing, on both sides: "£123,5" and "£12 34" are malformed,
    # not £123 and £12, and "12 34 567" isn't 34 567. a year ends with punctuation first
    space = "[   ]"
    return (rf"(?<![\d.,])(?<!\d{space})(?:\d{{1,3}}(?:{group}\d{{3}})+|\d+)(?:{decimal}\d+)?"
            rf"(?![.,]?\d)(?!{space}\d)")


@lru_cache(maxsize=8)
def _money_re(profile: LanguageProfile) -> re.Pattern:
    # longest first, or "m" eats the start of "million"
    def alt(words):
        return "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True)) or r"(?!)"
    cur, mult, num = alt(profile.currency_words), alt(profile.multiplier_words), _number(profile)
    # "2,5 millió Ft" or "£2.5 million". a currency word starts a word of its own: the "ft" of
    # "soft" or "Kft" isn't forint
    return re.compile(
        rf"(?<!\w)(?P<pre>{cur})\s*(?P<a1>{num})\s*(?:(?P<m1>{mult})\b)?"
        rf"|(?P<a2>{num})\s*(?P<m2>{mult})?\s*(?P<post>{cur})(?!\w)", re.IGNORECASE)


def _amount(profile: LanguageProfile, number: str, multiplier: str | None) -> Decimal | None:
    """'300.000 Ft' = 300 000 with decimal commas, '2,5 milliárd' = 2.5 billion.
    decimal, float turns 4,1 milliárd into 4 099 999 999
    """
    raw = re.sub(r"\s+", "", number)
    raw = (raw.replace(".", "").replace(",", ".") if profile.decimal_comma
           else raw.replace(",", ""))
    try:
        return Decimal(raw) * profile.multiplier_words.get((multiplier or "").lower(), 1)
    except InvalidOperation:
        return None


# the end of a sentence, but not the stop of a date or an ordinal: "2024. április", "05. 12.",
# "8. April". where the line ends too, only a small letter says it goes on
_STOP_RE = re.compile(r"[.!?]\s*\n\s*(?![a-záéíóöőúüűäß])|[!?]\s+(?![a-záéíóöőúüűäß])"
                      r"|(?<!\b\d)(?<!\b\d\d)\.\s+(?![a-záéíóöőúüűäß]|(?<=\d\.\s)\d)")
_LIST_ITEM_RE = re.compile(r"\s*[-–•*]\s+")


def _sentence_around(text: str, start: int, end: int) -> str:
    """the sentence the span is in. an item of a list is one of its own, given without its dash"""
    stops = [m.start() + 1 for m in _STOP_RE.finditer(text, 0, start)]
    left = max(text.rfind("\n", 0, start) + 1, *stops, 0)
    item = _LIST_ITEM_RE.match(text, left)
    stop = _STOP_RE.search(text, end)
    right = stop.start() + 1 if stop else len(text)
    # other lines may only be wrapped, so just a list ends at the end of one
    if (line := text.find("\n", end)) != -1 and (item or _LIST_ITEM_RE.match(text, line + 1)):
        right = min(right, line)
    return " ".join(text[item.end() if item else left:right].split())


def _statement_around(text: str, start: int, end: int) -> str:
    """what the page states at the span. a bare item of a list ("- Permits") only names a thing,
    so then it is the sentence after the list"""
    own = _sentence_around(text, start, end)
    if not _LIST_ITEM_RE.match(text, text.rfind("\n", 0, start) + 1) or own.endswith("."):
        return own
    line = text.find("\n", end)
    while line != -1 and _LIST_ITEM_RE.match(text, line + 1):
        line = text.find("\n", line + 1)
    return own if line == -1 else _sentence_around(text, line + 1, line + 2) or own


def _currency(profile: LanguageProfile, word: str) -> str:
    low = word.lower()
    return next((code for w, code in profile.currency_words.items() if w.lower() == low),
                profile.currency)


@dataclass
class BudgetMention:
    amount_huf: int | None
    amount_raw: str
    kind: BudgetKind | None  # None = money stated, kind unclear
    sentence: str
    year: int | None
    currency: str = ""
    amount_native: str | None = None


def _budget_kind(sentence: str, profile: LanguageProfile) -> BudgetKind | None:
    """the budget state of a sentence's money: the strongest state any of its cues names
    (BUDGET_PRECEDENCE). per amount would be finer, but which cue belongs to which amount
    depends on word order ("38 millió Ft-ot költöttek el" puts the verb after it), so that
    waits for labelled sentences to show it helps"""
    low = sentence.lower()
    return next((k for k in BUDGET_PRECEDENCE
                 if any(_cue_at_word_start(c, low) for c in profile.budget_cues.get(k, ()))),
                None)


def _cue_at_word_start(cue: str, low: str) -> bool:
    """a cue begins a word: "spent" isn't in "unspent", while a stem cue still matches its
    endings ("elkölt" in "elköltött")"""
    return re.search(r"(?<!\w)" + re.escape(cue), low) is not None


def extract_money(text: str, profile: LanguageProfile) -> list[BudgetMention]:
    mentions = []
    for m in _money_re(profile).finditer(text):
        sentence = _sentence_around(text, m.start(), m.end())
        kind = _budget_kind(sentence, profile)
        year = _YEAR_RE.search(sentence)
        currency = _currency(profile, m["pre"] or m["post"])
        amount = _amount(profile, m["a1"] or m["a2"], m["m1"] or m["m2"])
        mentions.append(BudgetMention(
            amount_huf=int(amount) if amount is not None and currency == "HUF" else None,
            currency=currency,
            amount_native=None if amount is None else format(amount, "f"),
            amount_raw=" ".join(m.group(0).split()),
            kind=kind, sentence=sentence,
            year=int(year.group()) if year else None))
    return mentions


def years(text: str) -> list[str]:
    """bare years, matching compares these. gliner hands back whole dates"""
    return list(dict.fromkeys(m.group(0) for m in _YEAR_RE.finditer(text)))


def norm_place(raw: str, profile: LanguageProfile) -> str:
    """rough base form for matching: 'Bérkocsis utcában' and 'utcája' both -> 'bérkocsis utcá'"""
    *head, last = raw.lower().split()
    for suffix in profile.place_drop_suffixes:
        if last.endswith(suffix) and len(last) - len(suffix) >= 3:
            last = last[: -len(suffix)]
            break
    return " ".join([*head, last])


# what the source backs up: keyword rules on the matched chunk, never the whole doc

def is_report_doc(url: str, title: str, profile: LanguageProfile) -> bool:
    """big planning docs vs concrete pages, by file type and report words"""
    blob = f"{url} {title}".lower()
    return any(c in blob for c in profile.report_cues)


def classify_status(text: str, profile: LanguageProfile, *,
                    is_report: bool = False,
                    has_money: bool = False) -> tuple[Status, str | None]:
    """what this excerpt itself backs up

    first lifecycle cue wins, strongest first. no cue: money-only = budget evidence,
    a broad report = background, anything else = honestly unclear. conservative on purpose
    """
    lower = text.lower()
    for status, cues in profile.status_rules:
        for cue in cues:
            idx = lower.find(cue)
            if idx != -1:
                return status, _statement_around(text, idx, idx + len(cue))
    if has_money:
        return Status.BUDGET, None
    if is_report:
        return Status.BACKGROUND, None
    return Status.UNKNOWN, None
