"""matching stays inspectable: visible features, bounded score, sane hints"""

from paper_trail.domain.enums import CandidateType, RelationshipType
from paper_trail.domain.models import Commitment, EvidenceItem
from paper_trail.ml.labelling import label_match
from paper_trail.ml.matching import compute_features, score
from tests.ner import StubNer
from tests.profiles import HU

COM = Commitment(
    kind=CandidateType.MEASURE,
    title="Utcai fasorok telepítése",
    summary="Fák ültetése a Bérkocsis utcában a RÉV8 bevonásával.",
    responsible_org="RÉV8 Zrt.",
    deadline_year=2030,
)
NER = StubNer(orgs=["RÉV8"], places=["Bérkocsis utcában"])


def _ev(**kw) -> EvidenceItem:
    base = dict(commitment_id=1, url="https://rev8.hu/x", title="x")
    base.update(kw)
    return EvidenceItem(**base)


def test_features_pick_up_shared_entities():
    ev = _ev(organisations=["RÉV8 Zrt."], locations=["Bérkocsis utcában"],
             dates_mentioned=["2030"])
    f = compute_features(COM, ev, 0.8, HU, NER)
    assert f.shared_organisations
    assert f.shared_locations
    assert f.shared_dates == ["2030"]
    assert 0 < score(f) <= 1.0


def test_strong_match_with_shared_org_is_direct():
    ev = _ev(organisations=["RÉV8"], locations=[])
    f = compute_features(COM, ev, 0.85, HU, NER)
    rel, reasons = label_match(None, f, has_money=False)
    assert rel == RelationshipType.DIRECT_IMPLEMENTATION
    assert reasons


def test_low_similarity_is_unrelated():
    f = compute_features(COM, _ev(), 0.1, HU)
    rel, _ = label_match(None, f, has_money=False)
    assert rel == RelationshipType.UNRELATED
