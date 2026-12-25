"""step 5: save each passage as a suggested match, for a person to accept or reject

everything here is read from the passage alone. a 100-page report mentions money, streets and
finished works somewhere, but that says nothing about this commitment
"""

from __future__ import annotations

from decimal import Decimal

from ...domain.enums import EvidenceFlag, EvidencePolarity, RelationshipType, Status
from ...domain.models import BudgetRecord, Commitment, EvidenceItem, EvidenceLink, saved_id
from ...ml import entities, matching
from ...ml.accountability import PassageAuditor
from ...ml.judge import Judgement
from ...ml.labelling import label_match
from ...ml.lang import LanguageProfile
from ...ml.ner import Found, NoNer
from ...repositories.evidence import EvidenceRepository
from ...repositories.index import Passage
from ...repositories.places import PlaceRepository
from ...sources.fetch import FetchedPage
from ..gazetteer import PlaceResolver
from .finding import Sources


class MatchRecorder:
    def __init__(self, repo: EvidenceRepository, profile: LanguageProfile, ner=None,
                 strategy_year: int | None = None):
        self._repo = repo
        self._profile = profile
        # finds names of organisations and places. without a model, only years
        self._ner = ner or NoNer()
        self._strategy_year = strategy_year
        self._auditor = PassageAuditor(profile)
        self._places = PlaceResolver(PlaceRepository(repo.dsn), self._auditor)

    def record_all(self, commitment: Commitment, judged: list[tuple[Passage, Judgement | None]],
                   sources: Sources) -> list[EvidenceLink]:
        self._places.refresh()
        return [self._record(commitment, passage, judgement, sources)
                for passage, judgement in judged]

    def _record(self, commitment: Commitment, passage: Passage, judgement: Judgement | None,
                sources: Sources) -> EvidenceLink:
        page = passage.page
        money = self._money(passage.text)
        names = self._ner.find(passage.text)
        evidence = self._describe(saved_id(commitment.id), page, passage.text, names, sources)
        self._places.learn(passage.text, page.url, names.places)
        evidence.id = self._repo.add_evidence(evidence)
        contracts = [self._repo.link_artifact(number, evidence.id, evidence.polarity)
                     for number in evidence.procurement_ids]
        for amount in money:
            self._repo.add_budget(BudgetRecord(
                evidence_id=evidence.id,
                kind=amount.kind,
                amount_huf=amount.amount_huf,
                currency=amount.currency,
                amount_native=amount.amount_native,
                amount_raw=amount.amount_raw,
                fiscal_year=amount.year,
                description=amount.sentence,
                source_url=page.url,
            ))

        features = matching.compute_features(commitment, evidence, passage.similarity,
                                             self._profile, self._ner)
        has_budget = bool(self._repo.budgets_for_evidence(evidence.id))
        relationship, reasons = label_match(judgement, features, has_budget)
        relationship, reasons = self._be_careful(evidence, contracts, relationship, reasons)
        if passage.relevance is not None:
            reasons.append(f"relevance {passage.relevance:.2f} by the reranker")
        if page.published_on and self._older_than_strategy(page):
            reasons.append(f"published {page.published_on.year} — predates the "
                           "strategy, so it can only be context")

        link = EvidenceLink(
            commitment_id=saved_id(commitment.id),
            evidence_id=evidence.id,
            features=features,
            score=matching.score(features),
            suggested_relationship=relationship,
            reasons=reasons,
        )
        link.id = self._repo.add_link(link)
        return link

    def describe(self, commitment_id: int, page: FetchedPage, passage: str,
                 sources: Sources) -> EvidenceItem:
        """what a search would save about the passage, without the names only a model finds: this
        runs in the api, which loads none. saves nothing"""
        self._places.refresh()
        return self._describe(commitment_id, page, passage, NoNer().find(passage), sources)

    def _describe(self, commitment_id: int, page: FetchedPage, text: str, names: Found,
                  sources: Sources) -> EvidenceItem:
        """who, where and when the passage talks about, how far along the work is, and whether it
        reports a setback"""
        audit = self._auditor.audit(text)
        places = names.places + self._places.resolve(text)
        evidence = EvidenceItem(
            commitment_id=commitment_id,
            url=page.url,
            title=sources.title(page.url, page.title),
            publisher=sources.publisher(page.url),
            published_on=page.published_on,
            snippet=text,
            organisations=list(dict.fromkeys(names.orgs)),
            locations=list(dict.fromkeys(places)),
            dates_mentioned=list(dict.fromkeys(names.dates)),
            polarity=audit.polarity,
            flags=audit.flags,
            procurement_ids=audit.procurement_ids,
            parcels=audit.parcels,
        )
        evidence.status_hint, evidence.status_excerpt = self._status(
            evidence, page, bool(self._money(text)))
        return evidence

    def _money(self, text: str) -> list:
        """the sums the passage names, each once, without the ones too small to matter"""
        found = {}
        for amount in entities.extract_money(text, self._profile):
            if amount.kind is None or amount.amount_native is None:
                continue
            if (amount.currency == self._profile.currency
                    and Decimal(amount.amount_native) < self._profile.min_amount):
                continue
            found.setdefault((amount.currency, amount.amount_native, amount.kind), amount)
        return list(found.values())

    def _status(self, evidence: EvidenceItem, page: FetchedPage,
                has_money: bool) -> tuple[Status, str | None]:
        """how far along the work is (planned, under way, done), and the words that say so"""
        if self._older_than_strategy(page):
            return Status.BACKGROUND, None
        if evidence.polarity == EvidencePolarity.TERMINATION:
            # "works started ... then the contract got cancelled" isn't progress
            return Status.UNKNOWN, None
        is_report = entities.is_report_doc(page.url, page.title, self._profile)
        return entities.classify_status(evidence.snippet, self._profile, is_report=is_report,
                                        has_money=has_money)

    def _older_than_strategy(self, page: FetchedPage) -> bool:
        """work finished before the promise was made doesn't keep it"""
        return (self._strategy_year is not None
                and page.published_on is not None
                and page.published_on.year < self._strategy_year)

    def _be_careful(self, evidence: EvidenceItem, contracts: list, relationship: RelationshipType,
                    reasons: list[str]) -> tuple[RelationshipType, list[str]]:
        """suggest less when the passage reports a change, a cancellation or only upkeep"""
        flags = self._auditor.effective_flags(evidence, contracts)
        if evidence.polarity != EvidencePolarity.AFFIRMATIVE:
            reasons.append(f"the passage reports a {evidence.polarity.value}, not progress")
            if EvidenceFlag.REGRESSION_WARNING not in flags:
                flags.append(EvidenceFlag.REGRESSION_WARNING)
        return self._auditor.cap(relationship, reasons, flags)
