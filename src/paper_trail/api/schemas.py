"""request/response shapes. domain models serialize themselves, this is bodies + joined views"""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AnyHttpUrl,
    BaseModel,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from ..domain.enums import CandidateType, RelationshipType, ReviewStatus
from ..domain.models import (
    BudgetRecord,
    Commitment,
    DomainModel,
    EvidenceItem,
    EvidenceLink,
    Note,
    PolicyCandidate,
    ReaderMessageKind,
    SourceCopy,
)
from ..jobs import Job
from ..services.evidence.reading import CHUNK_CHARS
from ..services.metrics_service import TrailRow


class IngestRequest(BaseModel):
    name: str = Field(description="filename in the document store")
    title: str
    publisher: str
    url: str = ""


class AcceptCandidateRequest(BaseModel):
    kind: CandidateType | None = None
    title: str | None = None
    parent_id: int | None = None


class BulkCandidatesRequest(BaseModel):
    accept: list[int] = Field(default_factory=list)
    reject: list[int] = Field(default_factory=list)
    reject_rest: bool = False


class JurisdictionRequest(BaseModel):
    # one of the language profile's jurisdiction codes (GET /api/meta lists them)
    jurisdiction: str = Field(min_length=1)


Reason = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


class DoneRequest(BaseModel):
    done: bool
    reason: Reason | None = Field(
        default=None, description="why the mark is taken back. shown publicly, and kept only then")


def _web_address(value: str) -> str:
    """as it was typed, once it is known to be an http(s) address"""
    AnyHttpUrl(value)
    return value


# no control characters: postgres can't store the null one, and an address has none
WebAddress = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=2000, pattern=r"^[^\s\x00-\x1f]+$"),
    AfterValidator(_web_address)]
ReaderNote = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^[^\x00]+$")]


class ReaderMessageRequest(BaseModel):
    promise_id: int
    kind: ReaderMessageKind
    url: WebAddress | None = None
    note: ReaderNote | None = None
    altcha: str = Field(max_length=4000, description="the solved challenge")

    @model_validator(mode="after")
    def says_something(self):
        if self.kind == "source" and self.url is None:
            raise ValueError("a source needs its link")
        if self.kind == "problem" and self.note is None:
            raise ValueError("say what is wrong")
        return self


class ReaderMessageView(DomainModel):
    id: int
    created_at: datetime
    kind: ReaderMessageKind
    url: str | None
    note: str | None
    promise_id: int | None  # None = its promise is no longer on the site
    promise_title: str


class LinkedAlready(DomainModel):
    link_id: int
    review_status: ReviewStatus  # unreviewed = only suggested, so it can be decided there
    is_source: bool  # shown to readers. a page confirmed as unrelated is not


class ReaderLinkView(DomainModel):
    """the page behind a reader's link, as it is now"""
    url: str  # where it was found, after any redirects
    title: str
    published_on: date | None
    publisher: str
    official: bool  # on one of the official sites that are searched
    passages: list[str]  # the ones that share most words with the promise first
    passage_count: int  # on the whole page
    already: LinkedAlready | None  # this page is a source of the promise, was one, or is suggested


class AddReaderLinkRequest(BaseModel):
    passage: Annotated[str, StringConstraints(
        strip_whitespace=True, min_length=1, max_length=CHUNK_CHARS)] = Field(
        description="word for word from the page")
    relationship: RelationshipType

    @field_validator("relationship")
    @classmethod
    def says_something(cls, value: RelationshipType) -> RelationshipType:
        if not value.is_evidence:
            raise ValueError("an unrelated page is no source: delete the message instead")
        return value


class ReaderLinkAdded(DomainModel):
    link_id: int  # to take it back with


class DoneOut(DomainModel):
    done_at: datetime | None  # when it was marked as done; None = it isn't


class LinkDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(accept|reject)$")
    relationship: RelationshipType | None = None
    reason: Reason | None = Field(
        default=None, description="why something already published changes. shown publicly, and "
                                  "kept only when it does")


class BulkLinksRequest(BaseModel):
    accept: list[int] = Field(default_factory=list)
    relationships: dict[int, RelationshipType] = Field(default_factory=dict)
    reject: list[int] = Field(default_factory=list)


class LinkView(DomainModel):
    """link + everything you need to review it"""
    link: EvidenceLink
    evidence: EvidenceItem | None = None
    budgets: list[BudgetRecord] = Field(default_factory=list)
    saved_copy: SourceCopy | None = None
    note: Note | None = None


class CandidateView(PolicyCandidate):
    """a candidate plus its plain-english note, if someone wrote one"""
    note: Note | None = None


class HighlightBox(DomainModel):
    """a rectangle on the page, as fractions of its width and height from the top left"""
    x: float
    y: float
    w: float
    h: float


class PageHighlight(DomainModel):
    """where a candidate's quote sits on its source page, and where to get the page as an image"""
    page: int
    found: bool  # false when the page's own text doesn't contain the quote
    boxes: list[HighlightBox]
    image_url: str


class QuoteMark(DomainModel):
    """where one confirmed quote sits in its strategy"""
    candidate_id: int
    page: int
    boxes: list[HighlightBox]  # empty when the page's own text doesn't contain the quote


class StrategyMap(DomainModel):
    """every page of a strategy in one image, a grid of equal cells filled row by row, and every
    confirmed quote's place on its page"""
    image_url: str
    pages: int
    columns: int
    page_width: int  # of one cell, in the image's pixels
    page_height: int
    marks: list[QuoteMark]


class GlossaryTerm(DomainModel):
    term: str
    meaning: str


class ProfileOption(DomainModel):
    """a jurisdiction or a topic: its code, and what readers call it"""
    code: str
    label: str


class CouncilLetter(DomainModel):
    """a letter about a promise, its {page}, {quote} and {link} still to be filled in"""
    subject: str
    body: str


class LoginRequest(BaseModel):
    # bounded, because checking a password costs time that grows with it
    name: str = Field(max_length=100, pattern=r"^[^\x00]*$")
    password: str = Field(max_length=200)


class MetaOut(DomainModel):
    """what this deployment runs"""
    deployment: str
    storage: Literal["postgres"]
    embed_model: str
    reranker: str
    search_provider: str
    llm_extraction: bool
    reader_messages: bool  # readers can suggest a source, or say what is wrong
    # the login may only decide on sources and mark promises as done: promises are confirmed, and
    # evidence is searched for, where the data is made
    sources_only: bool
    # false until `maintenance profile import`, the rules find nothing without one
    language_profile_loaded: bool
    language_name: str = ""  # "Hungarian", labels the original-language toggle
    language_code: str = ""  # "hu", marks source text so screen readers pronounce it right
    # source-language words and codes explained in plain english, from the profile
    glossary: list[GlossaryTerm] = Field(default_factory=list)
    # who can own a commitment's work here, from the profile; the first is the municipality
    jurisdictions: list[ProfileOption] = Field(default_factory=list)
    # what promises are about here, from the profile, in the order they are matched
    topics: list[ProfileOption] = Field(default_factory=list)
    # whose promises these are, as readers call the place; "" when the profile doesn't say
    place: str = ""
    # the letter readers can send the council, in its own language; none without one
    council_letter: CouncilLetter | None = None
    # the local currency (ISO 4217), for formatting amounts
    currency: str = ""


class JobOut(DomainModel):
    id: str
    kind: str
    payload: dict = Field(default_factory=dict)  # what the job works on, e.g. the commitment_id
    status: str
    progress: str
    result: object | None = None
    error: str | None = None
    created_at: str

    @classmethod
    def of(cls, job: Job) -> JobOut:
        return cls(**vars(job))


class WorkspaceRow(DomainModel):
    """One commitment across the pipeline, as the review workspace shows it."""

    id: int
    title: str
    kind: str
    stage: Literal["confirm", "search", "review", "done", "rejected"]
    group: list[CandidateView]
    commitments: list[Commitment]
    trail: list[TrailRow]
    pending: list[LinkView]
    evidence: int
    searchable: bool
    heading: bool  # only a heading, waiting to be confirmed
    # what the record says, for the overview: only evidence a person accepted counts. None when
    # the row isn't a tracked commitment (to confirm, rejected, or nothing to look for)
    # "done": a person marked the whole promise as done. "reported": only the municipality's own
    # progress reports show progress
    verdict: Literal["done", "progress", "reported", "gap", "review", "unsearched"] | None = None
    done_at: datetime | None = None  # when it was marked as done
    # a contract behind its direct evidence was later amended or cancelled: show it next to the
    # verdict, "done" too
    contract_changed: bool = False
    # search coverage: every commitment of the row searched, or with nothing to search
    searched: bool = False
    # the last year it was promised by. "passed": the year is over and nobody
    # marked it as done; "soon": due this year or next. None without a year, or once done
    deadline_year: int | None = None
    deadline: Literal["passed", "soon", "later"] | None = None
    topic: str | None = None  # one of GET /api/meta's topics; None when its title names none


class WorkspaceOut(DomainModel):
    """The rows that pass the filters, plus what the page needs around them."""

    rows: list[WorkspaceRow]
    stage_counts: dict[str, int]
    # headings that matched the filters but were left out, per kind
    hidden_headings: dict[str, int] = Field(default_factory=dict)
    commitments: list[Commitment]
    documents: dict[int, str]
