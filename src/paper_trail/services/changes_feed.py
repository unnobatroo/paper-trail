"""the public history as an Atom feed, for readers who follow the site in a feed reader"""

from __future__ import annotations

import re
from datetime import UTC, date, datetime
from html import escape
from uuid import NAMESPACE_URL, uuid5

from feedgen.feed import FeedGenerator

from ..domain.enums import ChangeKind, RelationshipType
from .changes_service import PublicChange

MAX_ENTRIES = 50

# the same words the app uses (REL_LABEL in frontend/src/lib/labels.ts). an unrelated source is
# never on the record, so it has none
_RELATIONSHIP = {
    RelationshipType.DIRECT_IMPLEMENTATION: "direct evidence",
    RelationshipType.SUPPORTING: "supporting evidence",
    RelationshipType.BUDGET: "budget information",
    RelationshipType.INDIRECT: "related, but indirect",
}
# control characters a pdf's or a page's title can carry, which xml can't
_NOT_XML = re.compile(r"[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]")


def atom_feed(changes: list[PublicChange], site: str, deployment: str = "") -> bytes:
    """`changes` newest first, as one entry per promise per day, so a long review session doesn't
    flood readers. `site` is the public address, `deployment` names the municipality"""
    feed = FeedGenerator()
    # ids don't contain the address, so moving the site doesn't show every entry as new
    feed.id(uuid5(NAMESPACE_URL, f"paper-trail changes {deployment}").urn)
    feed.title(_text(" · ".join(filter(None, ["Paper Trail", deployment]))))
    feed.subtitle("Sources confirmed, withdrawn and relabelled, and promises marked as done")
    feed.author(name="Paper Trail")
    feed.link(href=f"{site}/api/feed.xml", rel="self", type="application/atom+xml")
    feed.link(href=f"{site}/", rel="alternate", type="text/html")
    groups = _by_promise_and_day(changes)[:MAX_ENTRIES]
    if groups:
        feed.updated(max(map(_updated, groups)))
    for group in groups:
        _add_entry(feed, group, site)
    return feed.atom_str(pretty=True)


def _by_promise_and_day(changes: list[PublicChange]) -> list[list[PublicChange]]:
    """the group with the newest change first, and newest first in each"""
    groups: dict[tuple[date, int | str], list[PublicChange]] = {}
    for change in changes:
        day = change.happened_at.astimezone(UTC).date()
        # a promise that is gone has no id left, only its title
        groups.setdefault((day, change.promise_id or change.promise_title), []).append(change)
    return list(groups.values())


def _updated(group: list[PublicChange]) -> datetime:
    """when what its entry says last changed: a contract can change after the promise was marked"""
    return max(at for c in group for at in (c.happened_at, c.contract_changed_at) if at)


def _add_entry(feed: FeedGenerator, group: list[PublicChange], site: str) -> None:
    newest, first = group[0], group[-1]
    entry = feed.add_entry(order="append")
    # named after the day's first change: later ones update the entry and never rename it
    entry.id(uuid5(NAMESPACE_URL, f"paper-trail change {first.id} "
                                  f"{first.happened_at.astimezone(UTC).isoformat()}").urn)
    correction = "Correction: " if any(c.correction for c in group) else ""
    entry.title(_text(correction + newest.promise_title))
    entry.published(first.happened_at)
    entry.updated(_updated(group))
    page = f"{site}/" if newest.promise_id is None else f"{site}/promises/{newest.promise_id}"
    entry.link(href=page, rel="alternate", type="text/html")
    entry.content("".join(f"<p>{_sentence(c)}</p>" for c in group), type="html")


def _sentence(change: PublicChange) -> str:
    """what happened, as html"""
    url = _text(change.source_url or "")
    source = f'<a href="{escape(url)}">{escape(_text(change.source_title or "") or url)}</a>'
    own_report = "the council's own progress report" if change.progress_report else None
    before = _RELATIONSHIP.get(change.relationship_before)
    after = _RELATIONSHIP.get(change.relationship_after)
    match change.kind:
        case ChangeKind.EVIDENCE_ADDED:
            about = ", ".join(filter(None, [after, own_report]))
            said = f"Source confirmed: {source}" + (f" ({about})." if about else ".")
        case ChangeKind.EVIDENCE_WITHDRAWN:
            said = f"Correction: the source {source} was withdrawn. It was listed as “{before}”."
        case ChangeKind.RELATIONSHIP_CHANGED:
            said = (f"Correction: the source {source} was relabelled from “{before}” "
                    f"to “{after}”.")
        case ChangeKind.MARKED_DONE:
            said = "A reviewer marked this promise as done, based on its confirmed sources."
            if change.contract_changed:
                said += " A contract behind them was later amended or cancelled."
        case ChangeKind.DONE_WITHDRAWN:
            said = "Correction: this promise is no longer marked as done."
    return said + (f" Reason: {escape(_text(change.reason))}" if change.reason else "")


def _text(text: str) -> str:
    return _NOT_XML.sub("", text)
