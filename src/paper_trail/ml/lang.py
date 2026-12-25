"""language profile = every word list and doc label the deterministic rules use

no data in here, profiles live in the db (language_profiles table), managed with
`python -m paper_trail.maintenance profile import FILE`. tests use tests/fixtures/profiles/
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field, fields
from pathlib import Path
from typing import Any

from ..domain.enums import BudgetKind, Status

# the labels the app used for the Budapest owners, for profiles saved before jurisdictions
# were data
_LEGACY_LABELS = {
    "district_municipality": "District municipality",
    "metropolitan_municipality": "City government",
    "public_utility_water": "Water utility",
    "public_utility_heating": "District heating",
    "national_government": "National government",
}


@dataclass(frozen=True)
class LanguageProfile:
    """one language's cue tables, matched against lowercased text"""

    code: str  # ISO-ish tag, e.g. "hu"
    name: str  # "Hungarian" — used in LLM prompts
    stemmer: str  # snowball language name
    ts_config: str  # Postgres regconfig for tsvector columns

    # money
    currency: str = ""  # local ISO code, "HUF"
    # word as written -> ISO code, {"Ft": "HUF", "€": "EUR"}. bare list = all local
    currency_words: dict[str, str] = field(default_factory=dict)
    min_amount: int = 0  # local-currency amounts under this are noise
    multiplier_words: dict[str, int] = field(default_factory=dict)
    decimal_comma: bool = False  # "2,5" = 2.5
    # the words that name each budget state. when a sentence names several, entities.py's
    # BUDGET_PRECEDENCE decides, not the order here
    budget_cues: dict[BudgetKind, tuple[str, ...]] = field(
        default_factory=dict)
    # signed handover record, proof of done that isn't money
    completion_certificate_cues: tuple[str, ...] = ()

    # passage polarity (zombie tenders)
    termination_cues: tuple[str, ...] = ()
    amendment_cues: tuple[str, ...] = ()

    # additionality: repair talk vs actual upgrade talk
    maintenance_cues: tuple[str, ...] = ()
    upgrade_cues: tuple[str, ...] = ()

    # who can own the work a commitment promises, in this country: (code, label, cues). the
    # first is the municipality that wrote the strategy, the default owner; the others are
    # picked by the first whose cue is in the commitment's words. where each publishes is
    # deployment data, in official_sources.jurisdiction
    jurisdictions: tuple[tuple[str, str, tuple[str, ...]], ...] = (
        ("municipality", "Municipality", ()),)

    # places come from gliner, this just folds their inflections for matching
    place_drop_suffixes: tuple[str, ...] = ()  # inflections norm_place strips

    # document/report classification
    report_cues: tuple[str, ...] = ()
    status_rules: tuple[tuple[Status, tuple[str, ...]], ...] = ()
    title_stopwords: frozenset[str] = frozenset()
    # how site search stems a title's words (ml/queries.py): "snowball" (the stemmer above) or
    # "prefix:N". a profile without it keeps the cut tuned on Hungarian, "prefix:3"
    search_stem: str = "prefix:3"

    # tender / eu project ids and land-registry numbers, both per country
    procurement_id_re: str = ""  # EKR\d{9,12}|…
    parcel_re: str = ""  # group 1 or 2 = the number

    # how the language says "by this year", the year captured: "2030-ig", "bis 2030"
    deadline_re: str = ""

    # what a promise is about, for readers to browse by: (code, label, cues). the first topic
    # with a cue that begins a word of the title wins, so narrow topics come before wide ones
    topics: tuple[tuple[str, str, tuple[str, ...]], ...] = ()

    # the place whose promises these are, as readers call it: "Józsefváros". "" = not said, and the
    # site says "the council"
    place: str = ""

    # the letter a reader can send the council about a promise, in the language it reads:
    # {"subject": …, "body": …}. {page}, {quote} and {link} in the body are filled in. without
    # one the site offers its english letter
    council_letter: dict[str, str] = field(default_factory=dict)

    # a site's record collections worth searching for evidence, as its own search api names
    # them: council decisions, contracts, grants, notices (WordPress post types on hungarian
    # municipal sites: "dontesek", "szerzodesek", …). a site offering none is just skipped
    record_types: tuple[str, ...] = ()

    # field labels of measure fact sheets ("időtáv", "felelős"). a quote that's mostly these
    # is a form row, not a commitment, the extractor drops it
    form_labels: tuple[str, ...] = ()

    # term as it shows up in documents -> plain-english meaning, for the ui
    glossary: dict[str, str] = field(default_factory=dict)

    def __hash__(self) -> int:  # dict fields aren't hashable, key on code
        return hash(self.code)

    @classmethod
    def empty(cls, code: str = "") -> LanguageProfile:
        """no cues at all: rules find nothing, nothing breaks. what you get before an import"""
        return cls(code=code, name=code or "unknown", stemmer="english", ts_config="simple")

    @classmethod
    def load(cls, path: Path) -> LanguageProfile:
        """a profile from its json file"""
        return cls.from_dict(json.loads(path.read_text(encoding="utf-8")))

    @classmethod
    def from_dict(cls, data: dict) -> LanguageProfile:
        # unknown keys get skipped, older db profiles still carry the regex ner fields
        kwargs: dict[str, Any] = {}
        for f in fields(cls):
            if f.name not in data:
                continue
            value = data[f.name]
            if f.name == "budget_cues":
                value = {BudgetKind(k): tuple(v) for k, v in value.items()}
            elif f.name in ("jurisdictions", "topics"):
                value = tuple((j["code"], j.get("label") or j["code"], tuple(j.get("cues", ())))
                              for j in value)
            elif f.name == "status_rules":
                value = tuple((Status(s), tuple(cues)) for s, cues in value)
            elif f.name == "title_stopwords":
                value = frozenset(value)
            elif f.name == "currency_words" and isinstance(value, list):
                # old profiles: plain word list, all local currency
                value = {w: data.get("currency", "") for w in value}
            elif isinstance(value, list):
                value = tuple(value)
            kwargs[f.name] = value
        if "jurisdictions" not in data and "jurisdiction_cues" in data:
            # a profile from before jurisdictions were data: Budapest's five owners, the
            # district first, as the app used to know them. every one stays choosable, cued
            # or not; a code the old profile added keeps its place after them
            cues = {code: tuple(c) for code, c in data["jurisdiction_cues"].items()}
            codes = [*_LEGACY_LABELS, *(c for c in cues if c not in _LEGACY_LABELS)]
            kwargs["jurisdictions"] = tuple(
                (code, _LEGACY_LABELS.get(code, code), () if n == 0 else cues.get(code, ()))
                for n, code in enumerate(codes))
        profile = cls(**kwargs)
        profile._check_jurisdictions()
        profile._check_deadline_re()
        profile._check_topics()
        profile._check_council_letter()
        return profile

    def _check_jurisdictions(self) -> None:
        """the first owner is every commitment's default, and a reviewer can pick only a
        named one: an empty list or a blank code can't be stored"""
        if not self.jurisdictions:
            raise ValueError("a profile needs at least one jurisdiction (its municipality)")
        if any(not str(code).strip() for code, _, _ in self.jurisdictions):
            raise ValueError("a jurisdiction code can't be blank")

    def _check_deadline_re(self) -> None:
        """a pattern that can't be read would fail every request for the workspace, not only
        its deadlines, so it can't be stored"""
        if not self.deadline_re:
            return
        try:
            groups = re.compile(self.deadline_re).groups
        except re.error as exc:
            raise ValueError(f"deadline_re isn't a valid pattern: {exc}") from exc
        if groups != 1:
            raise ValueError("deadline_re needs exactly one group, the year")

    def _check_topics(self) -> None:
        """a blank cue matches every title; a code is one topic's, and not the interface's own"""
        codes = [code.strip() for code, _, _ in self.topics]
        if "" in codes or len(set(codes)) < len(codes):
            raise ValueError("every topic needs a code of its own")
        if "other" in codes:
            raise ValueError('"other" is what the interface files a promise without a topic under')
        if any(not cue.strip() for _, _, cues in self.topics for cue in cues):
            raise ValueError("a topic's cue can't be blank")

    def _check_council_letter(self) -> None:
        """a letter that leaves out the quote or the link asks about nothing in particular"""
        letter = self.council_letter
        if not letter:
            return
        if set(letter) != {"subject", "body"} or not letter["subject"].strip():
            raise ValueError("council_letter needs a subject and a body, and nothing else")
        if missing := [p for p in ("{page}", "{quote}", "{link}") if p not in letter["body"]]:
            raise ValueError(f"council_letter's body has no {', '.join(missing)}")

    def topic(self, title: str) -> str | None:
        """the code of the first topic the title names, None when it names none"""
        low = title.lower()
        return next((code for code, _, cues in self.topics
                     if any(re.search(r"(?<!\w)" + re.escape(c.lower()), low) for c in cues)), None)

    def deadline_year(self, text: str) -> int | None:
        """the last year a quote says something is due by. the last, so a promise in stages is
        only late once its final year is over"""
        if not self.deadline_re:
            return None
        return max(map(int, re.findall(self.deadline_re, text, re.I)), default=None)

    @property
    def default_jurisdiction(self) -> str:
        """the municipality that wrote the strategy: who owns a commitment no cue names"""
        return self.jurisdictions[0][0]

    @property
    def jurisdiction_codes(self) -> tuple[str, ...]:
        return tuple(code for code, _, _ in self.jurisdictions)

    def to_dict(self) -> dict:
        out = {}
        for f in fields(self):
            value = getattr(self, f.name)
            if f.name == "budget_cues":
                value = {k.value: list(v) for k, v in value.items()}
            elif f.name in ("jurisdictions", "topics"):
                value = [{"code": c, "label": label, "cues": list(cues)}
                         for c, label, cues in value]
            elif f.name == "status_rules":
                value = [[s.value, list(cues)] for s, cues in value]
            elif f.name == "title_stopwords":
                value = sorted(value)
            elif isinstance(value, tuple):
                value = list(value)
            out[f.name] = value
        return out
