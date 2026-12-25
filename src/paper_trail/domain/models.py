"""domain model, small on purpose. candidates/evidence always carry receipts,
commitments only exist once a person accepts one
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .enums import (
    ArtifactStatus,
    BudgetKind,
    CandidateType,
    ChangeKind,
    EvidenceFlag,
    EvidencePolarity,
    RelationshipType,
    ReviewStatus,
    Status,
)


class DomainModel(BaseModel):
    """base for everything the api returns"""

    # Responses always carry every field, so the schema should say so: clients then see
    # `flags: string[]` and not `flags?: string[]`.
    model_config = ConfigDict(json_schema_serialization_defaults_required=True)


def saved_id(row_id: int | None) -> int:
    """the id of something read from the database. only what was never saved has none"""
    if row_id is None:
        raise ValueError("not saved yet, so it has no id")
    return row_id


class SourceDocument(DomainModel):
    """an ingested official document"""

    id: int | None = None
    title: str
    publisher: str
    url: str = ""


class Note(DomainModel):
    """plain-english take on a queue item + what the ai would decide. never decides itself"""

    subject_kind: Literal["candidate", "link"]
    subject_id: int
    title_en: str
    summary_en: str
    suggestion: Literal["accept", "reject", "unsure"]
    reason_en: str = ""
    author: str  # who wrote it, model or person


class OfficialSource(DomainModel):
    """official page the search always checks (official_sources table)"""

    id: int | None = None
    url: str
    title: str = ""
    publisher: str = ""
    sort_order: int = 0
    # whose asset this source covers, None = searched for everything
    jurisdiction: str | None = None  # a code from the language profile's jurisdictions
    # the municipality's own account of how its promises are going: read in full for each of them
    progress_report: bool = False


class DocumentPage(DomainModel):
    page_number: int  # 1-based
    text: str


class PolicyCandidate(DomainModel):
    """maybe-commitment from the pdf. always has a page + verbatim excerpt"""

    id: int | None = None
    document_id: int
    suggested_type: CandidateType = CandidateType.UNCLEAR
    text: str = Field(min_length=1)
    normalized_title: str = Field(min_length=1)
    source_page: int = Field(ge=1)
    source_excerpt: str = Field(min_length=1)
    code: str | None = None  # e.g. "A1.1.1"
    excerpt_on_page: bool | None = None
    # metadata, rules only
    responsible_org: str | None = None
    timeframe: str | None = None
    deadline_year: int | None = None
    unit: str | None = None
    target_value: float | None = None
    review_status: ReviewStatus = ReviewStatus.UNREVIEWED


class Commitment(DomainModel):
    """accepted objective/measure/target, parent_id is the whole hierarchy"""

    id: int | None = None
    candidate_id: int | None = None
    parent_id: int | None = None
    kind: CandidateType
    title: str
    summary: str = ""
    code: str | None = None
    responsible_org: str | None = None
    timeframe: str | None = None
    deadline_year: int | None = None
    unit: str | None = None
    target_value: float | None = None
    source_page: int | None = None
    # guessed from the wording on accept, reviewer can change it
    # a code from the language profile's jurisdictions; confirming sets it, from the wording
    asset_owner_jurisdiction: str = ""
    # when the evidence search last finished for it; None = never searched
    searched_at: datetime | None = None
    # Jev's probability that it names something the municipality would do (ml/judge.py);
    # None = not asked yet
    checkable: float | None = None
    # when a person marked it as done as a whole; None = nobody has
    done_at: datetime | None = None


class EvidenceItem(DomainModel):
    """passage from an allowlisted official source"""

    id: int | None = None
    commitment_id: int
    url: str
    title: str
    publisher: str = ""
    published_on: date | None = None
    # from the municipality's own progress report: its word about itself
    progress_report: bool = False
    snippet: str = ""  # passage used for ranking
    # rule-based, from the passage
    organisations: list[str] = Field(default_factory=list)
    locations: list[str] = Field(default_factory=list)
    dates_mentioned: list[str] = Field(default_factory=list)
    status_hint: Status = Status.UNKNOWN
    status_excerpt: str | None = None
    # all from the matched passage only
    polarity: EvidencePolarity = EvidencePolarity.AFFIRMATIVE
    flags: list[EvidenceFlag] = Field(default_factory=list)
    procurement_ids: list[str] = Field(default_factory=list)  # EKR / EU project codes
    parcels: list[str] = Field(default_factory=list)  # hrsz numbers as written


class SourceCopy(DomainModel):
    """a confirmed source's page as the Wayback Machine keeps it"""

    url: str
    captured_at: datetime
    # the confirmed passage is in the copy, word for word. without it the copy proves nothing
    has_quote: bool


class ImplementationArtifact(DomainModel):
    """contract/lot/funded project, keyed by its official id

    one umbrella contract for 45 streets = one node every commitment's evidence
    can point at, so a later cancellation hits all of them
    """

    id: int | None = None
    procurement_id: str
    status: ArtifactStatus = ArtifactStatus.ACTIVE
    status_evidence_id: int | None = None  # the passage that amended/terminated it
    updated_at: datetime | None = None  # when its status last changed here


class MatchFeatures(DomainModel):
    """what went into a suggested link"""

    semantic_similarity: float = 0.0
    shared_organisations: list[str] = Field(default_factory=list)
    shared_locations: list[str] = Field(default_factory=list)
    shared_dates: list[str] = Field(default_factory=list)


class EvidenceLink(DomainModel):
    """suggested commitment <-> evidence link, waiting for a person"""

    id: int | None = None
    commitment_id: int
    evidence_id: int
    features: MatchFeatures = Field(default_factory=MatchFeatures)
    score: float = 0.0
    suggested_relationship: RelationshipType = RelationshipType.INDIRECT
    reasons: list[str] = Field(default_factory=list)
    relationship: RelationshipType | None = None  # set on review
    review_status: ReviewStatus = ReviewStatus.UNREVIEWED
    # when a person decided it; None = undecided, or decided before the date was recorded
    decided_at: datetime | None = None


class Change(DomainModel):
    """one entry of the public record. titles and url as they were then: the promise or the source
    may be gone by now"""

    id: int
    happened_at: datetime
    commitment_id: int
    commitment_title: str
    # None in an entry about the promise as a whole (its done mark)
    evidence_id: int | None = None
    source_title: str | None = None
    source_url: str | None = None
    progress_report: bool = False  # the source is the municipality's own progress report
    kind: ChangeKind
    relationship_before: RelationshipType | None = None
    relationship_after: RelationshipType | None = None  # None = withdrawn, or not recorded then
    reason: str | None = None


class BudgetRecord(DomainModel):
    """money quoted verbatim, raw wording kept, kind never guessed"""

    id: int | None = None
    evidence_id: int
    kind: BudgetKind
    amount_huf: int | None = None
    currency: str = "HUF"
    amount_native: str | None = None
    amount_raw: str = ""
    fiscal_year: int | None = None
    description: str = ""
    source_url: str = ""


ReaderMessageKind = Literal["source", "problem"]


class ReaderMessage(DomainModel):
    """what a reader sent about a promise. nothing about who sent it is known"""

    id: int | None = None
    created_at: datetime | None = None
    commitment_id: int | None = None
    kind: ReaderMessageKind
    url: str | None = None
    note: str | None = None
