"""a reviewer turns the link a reader sent into a source: read the page, pick the passage, say how
it relates to the promise. nothing is suggested here, and no model is asked"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from ..domain.enums import RelationshipType
from ..domain.models import Commitment, EvidenceLink, ReaderMessage, saved_id
from ..ml.lang import LanguageProfile
from ..ml.queries import shared_words, stemmer_for
from ..ml.quotes import source_excerpt
from ..repositories.evidence import EvidenceRepository, MessageGone
from ..repositories.policy import PolicyRepository
from ..repositories.reader_messages import ReaderMessageRepository
from ..sources.chunking import structure_chunks
from ..sources.fetch import FetchedPage
from ..sources.public_link import LinkUnreadable, has_words, read_link
from ..sources.web_search import address, allowed
from .evidence.finding import PageFinder, can_be_evidence, strategy_addresses
from .evidence.recording import MatchRecorder
from .workspace_service import saved_promises

# the passages shown, the likeliest first. any other passage of the page can be added too
MAX_PASSAGES = 40


class NotOnPage(Exception):
    """the page doesn't say this, word for word"""


@dataclass
class LinkRead:
    page: FetchedPage
    title: str
    publisher: str
    official: bool  # on a site whose pages we search ourselves
    passages: list[str]
    passage_count: int
    already: EvidenceLink | None  # how this page is linked to the promise, decided or not


class ReaderLinkService:
    def __init__(self, messages: ReaderMessageRepository, policy: PolicyRepository,
                 evidence: EvidenceRepository, finder: PageFinder, recorder: MatchRecorder,
                 profile: LanguageProfile,
                 fetch: Callable[[str, set[str]], FetchedPage] = read_link):
        self._messages = messages
        self._policy = policy
        self._evidence = evidence
        self._finder = finder
        self._recorder = recorder
        self._stopwords = profile.title_stopwords
        self._stem = stemmer_for(profile.search_stem, profile.stemmer)
        self._fetch = fetch

    def read(self, message_id: int) -> LinkRead:
        message, url, commitment, promise = self._sent(message_id)
        page = self._page(url)
        sources = self._finder.sources_for(commitment)
        official = {domain.removeprefix("www.") for domain in sources.domains}
        about = f"{commitment.title} {commitment.summary}"
        passages = [text for text in structure_chunks(page.text) if has_words(text)]
        if not passages:
            raise LinkUnreadable("There is no passage on this page that can be quoted.")
        # sorted keeps the page's own order among equals
        likeliest = sorted(passages, reverse=True, key=lambda passage: shared_words(
            about, passage, self._stopwords, self._stem))
        already = self._evidence.links_to([page.url, url], promise)
        return LinkRead(page=page, title=sources.title(page.url, page.title),
                        publisher=sources.publisher(page.url),
                        official=allowed(page.url, official),
                        passages=likeliest[:MAX_PASSAGES], passage_count=len(passages),
                        already=already[0] if already else None)

    def add(self, message_id: int, passage: str, relationship: RelationshipType) -> int:
        """the new link's id. the page is read again: what is published must be on it now"""
        message, url, commitment, promise = self._sent(message_id)
        page = self._page(url)
        quote = source_excerpt(page.text, passage)
        if quote is None or not has_words(quote):
            raise NotOnPage
        sources = self._finder.sources_for(commitment)
        evidence = self._recorder.describe(saved_id(commitment.id), page, quote, sources)
        return self._evidence.add_from_reader(message, evidence, relationship, promise)

    def _sent(self, message_id: int) -> tuple[ReaderMessage, str, Commitment, list[int]]:
        """the message, its link, and the promise it is about with all its commitments"""
        message = self._messages.message(message_id)
        if message is None:
            raise MessageGone
        commitment = self._policy.commitment(message.commitment_id or 0)
        if commitment is None:
            raise MessageGone
        if message.url is None:
            raise LinkUnreadable("This message has no link.")
        promise = next((ids for ids in saved_promises(self._policy).values()
                        if commitment.id in ids), [saved_id(commitment.id)])
        return message, message.url, commitment, promise

    def _page(self, url: str) -> FetchedPage:
        strategies = strategy_addresses(self._evidence)
        page = self._fetch(url, strategies)
        if address(url) in strategies or not can_be_evidence(page.url, strategies):
            raise LinkUnreadable("The strategy itself, or a site's front page, can't be a source.")
        return page
