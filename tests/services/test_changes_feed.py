"""the Atom feed: one entry per promise per day, whatever the titles contain"""

from datetime import UTC, datetime, timedelta

from lxml import etree, html

from paper_trail.domain.enums import ChangeKind, RelationshipType
from paper_trail.services.changes_feed import atom_feed
from paper_trail.services.changes_service import PublicChange

NOON = datetime(2026, 12, 20, 12, tzinfo=UTC)
SITE = "https://site.example"
DIRECT, BUDGET = RelationshipType.DIRECT_IMPLEMENTATION, RelationshipType.BUDGET


def change(id, at=NOON, kind=ChangeKind.EVIDENCE_ADDED, promise=1, title="Fák ültetése",
           source="A page", url="https://x.hu/a", before=None, after=DIRECT, reason=None):
    return PublicChange(id=id, happened_at=at, kind=kind, correction=kind.is_correction,
                        promise_id=promise, promise_title=title, source_title=source,
                        source_url=url, relationship_before=before, relationship_after=after,
                        reason=reason)


def read(changes, site=SITE, deployment=""):
    """the feed as a reader's parser sees it"""
    ns = {"a": "http://www.w3.org/2005/Atom"}
    root = etree.fromstring(atom_feed(changes, site, deployment))
    assert root.tag == "{http://www.w3.org/2005/Atom}feed"
    entries = [{"id": e.findtext("a:id", namespaces=ns),
                "title": e.findtext("a:title", namespaces=ns),
                "updated": datetime.fromisoformat(e.findtext("a:updated", namespaces=ns)),
                "published": datetime.fromisoformat(e.findtext("a:published", namespaces=ns)),
                "link": e.find("a:link", ns).get("href"),
                "said": [p.text_content() for p in html.fragments_fromstring(
                    e.findtext("a:content", namespaces=ns))]}
               for e in root.findall("a:entry", ns)]
    return root.findtext("a:id", namespaces=ns), root.findtext("a:updated", namespaces=ns), entries


def test_one_entry_per_promise_per_day_newest_first():
    hour = timedelta(hours=1)
    _, updated, entries = read([
        change(5, NOON + 26 * hour), change(4, NOON + 2 * hour, promise=2, title="Napelemek"),
        change(3, NOON + hour), change(2, NOON, promise=2, title="Napelemek"), change(1)])
    assert [(e["title"], len(e["said"])) for e in entries] == [
        ("Fák ültetése", 1), ("Napelemek", 2), ("Fák ültetése", 2)]
    assert datetime.fromisoformat(updated) == entries[0]["updated"] == NOON + 26 * hour
    assert (entries[2]["published"], entries[2]["updated"]) == (NOON, NOON + hour)
    assert entries[2]["link"] == f"{SITE}/promises/1"


def test_the_limit_counts_entries_so_a_busy_day_is_whole_and_crowds_nobody_out():
    # one promise with 300 changes on the newest day, then 60 others with one each
    busy = [change(1000 - i, NOON - timedelta(seconds=i)) for i in range(300)]
    quiet = [change(600 - i, NOON - timedelta(hours=1, seconds=i), promise=2 + i)
             for i in range(60)]
    _, _, entries = read(busy + quiet)
    assert len(entries) == 50
    assert len(entries[0]["said"]) == 300
    assert [e["link"] for e in entries[1:]] == [f"{SITE}/promises/{2 + i}" for i in range(49)]


def test_an_entry_keeps_its_id_when_the_day_goes_on_and_when_the_site_moves():
    before = read([change(1)])
    later = read([change(2, NOON + timedelta(hours=1)), change(1)], "https://moved.example")
    assert before[0] == later[0]
    assert before[2][0]["id"] == later[2][0]["id"]
    assert before[2][0]["id"].startswith("urn:uuid:")
    # another municipality's site is another feed
    assert read([change(1)], deployment="Aachen")[0] != before[0]


def test_corrections_are_named_and_say_what_changed_and_why():
    _, _, [entry] = read([
        change(3, kind=ChangeKind.EVIDENCE_WITHDRAWN, before=BUDGET, after=None,
               reason="Wrong city"),
        change(2, kind=ChangeKind.RELATIONSHIP_CHANGED, before=DIRECT, after=BUDGET),
        change(1, after=None)])
    assert entry["title"] == "Correction: Fák ültetése"
    assert entry["said"] == [
        "Correction: the source A page was withdrawn. It was listed as “budget information”. "
        "Reason: Wrong city",
        "Correction: the source A page was relabelled from “direct evidence” "
        "to “budget information”.",
        "Source confirmed: A page."]


def test_the_done_mark_is_told_without_a_source_and_a_city_report_is_named():
    mark = {"source": None, "url": None, "after": None}
    reported = change(1).model_copy(update={"progress_report": True})
    _, _, [entry] = read([
        change(3, kind=ChangeKind.DONE_WITHDRAWN, reason="One street of ten.", **mark),
        change(2, kind=ChangeKind.MARKED_DONE, **mark), reported])
    assert entry["title"] == "Correction: Fák ültetése"
    assert entry["said"] == [
        "Correction: this promise is no longer marked as done. Reason: One street of ten.",
        "A reviewer marked this promise as done, based on its confirmed sources.",
        "Source confirmed: A page (direct evidence, the council's own progress report)."]


def test_a_contract_changed_later_updates_the_entry_and_the_feed():
    mark = change(1, kind=ChangeKind.MARKED_DONE, source=None, url=None, after=None)
    other = change(2, NOON + timedelta(days=1), promise=2)
    _, _, [_, before] = read([other, mark])
    later = NOON + timedelta(days=9)
    _, updated, [_, entry] = read([other, mark.model_copy(
        update={"contract_changed": True, "contract_changed_at": later})])
    assert datetime.fromisoformat(updated) == entry["updated"] == later
    assert (entry["id"], entry["published"]) == (before["id"], before["published"])
    assert before["updated"] == NOON and entry["said"] != before["said"]


def test_text_from_outside_cannot_break_the_feed_or_add_markup():
    _, _, [entry] = read([change(
        1, title="Fák & <b>parkok</b>\x02", source="<script>x</script>\x0b",
        url='https://x.hu/?a=1&b="><i>', kind=ChangeKind.EVIDENCE_WITHDRAWN, before=DIRECT,
        after=None, reason="<img src=x>")])
    assert entry["title"] == "Correction: Fák & <b>parkok</b>"
    assert "<script>x</script>" in entry["said"][0] and "<img src=x>" in entry["said"][0]


def test_a_removed_promise_keeps_its_entry_and_links_to_the_site():
    _, _, entries = read([change(2, promise=None, title="Napelemek"), change(1, promise=None)])
    assert [(e["title"], e["link"]) for e in entries] == [
        ("Napelemek", f"{SITE}/"), ("Fák ültetése", f"{SITE}/")]


def test_a_feed_with_nothing_in_it_is_still_a_feed():
    assert read([])[2] == []
