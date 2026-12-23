"""how a found passage relates to a commitment, as suggested to the reviewer

there are two ways to tell, both here so they can be read side by side:

  label_from_answers     Jev (judge.py) read the passage and answered questions about it
  label_from_similarity  Jev isn't set up or couldn't be asked: how alike the two texts are, and
                         the names they share

label_match picks between them. a person still decides
"""

from __future__ import annotations

from ..domain.enums import RelationshipType
from ..domain.models import MatchFeatures
from .judge import NO, YES, Judgement

# how alike the two texts are, from 0 to 1. tuned on the default fastembed: real evidence
# ~0.4-0.6, noise ~0.33. bigger models spread wider and still pass
DIRECT_SIMILARITY = 0.58
SUPPORTING_SIMILARITY = 0.48
INDIRECT_SIMILARITY = 0.40


def label_match(judgement: Judgement | None, features: MatchFeatures,
                has_money: bool) -> tuple[RelationshipType, list[str]]:
    """the suggested relationship, and why. `has_money` is whether the passage names a sum: code
    finds those exactly, so it isn't a question for the model"""
    if judgement is not None:
        return label_from_answers(judgement.answers, has_money), judgement.reasons()
    return (label_from_similarity(features, has_money),
            _similarity_reasons(features, has_money))


def label_from_answers(answers: dict[str, float], has_money: bool) -> RelationshipType:
    """about something else is unrelated; unsure is indirect; about this commitment, the passage
    is evidence it happened when it reports the work done and isn't clearly only a plan, budget
    information when it records a decision, contract or procurement that names a sum, and
    supporting otherwise (a decision without money, a plan or a proposal for this very thing)"""
    if answers["same_subject"] < NO:
        return RelationshipType.UNRELATED
    if answers["same_subject"] < YES:
        return RelationshipType.INDIRECT
    if answers["reports_done"] >= YES and answers["only_plan"] < YES:
        return RelationshipType.DIRECT_IMPLEMENTATION
    if answers["decided"] >= YES and has_money:
        return RelationshipType.BUDGET
    return RelationshipType.SUPPORTING


def label_from_similarity(features: MatchFeatures, has_money: bool) -> RelationshipType:
    """a close match that also shares an organisation or a place is evidence it happened; a sum
    makes a match budget information; the rest goes by how alike the texts are"""
    similarity = features.semantic_similarity
    shares_a_name = features.shared_organisations or features.shared_locations
    if similarity >= DIRECT_SIMILARITY and shares_a_name:
        return RelationshipType.DIRECT_IMPLEMENTATION
    if similarity >= INDIRECT_SIMILARITY and has_money:
        return RelationshipType.BUDGET
    if similarity >= SUPPORTING_SIMILARITY:
        return RelationshipType.SUPPORTING
    if similarity >= INDIRECT_SIMILARITY:
        return RelationshipType.INDIRECT
    return RelationshipType.UNRELATED


def _similarity_reasons(features: MatchFeatures, has_money: bool) -> list[str]:
    similarity = features.semantic_similarity
    if similarity >= DIRECT_SIMILARITY:
        reasons = ["the text is a close match"]
    elif similarity >= SUPPORTING_SIMILARITY:
        reasons = ["the text is fairly similar"]
    elif similarity >= INDIRECT_SIMILARITY:
        reasons = ["some text overlap"]
    else:
        reasons = ["little text in common"]

    if features.shared_organisations:
        reasons.append("names the same organisation: "
                       + ", ".join(features.shared_organisations))
    if features.shared_locations:
        reasons.append("same place: " + ", ".join(features.shared_locations))
    if features.shared_dates:
        reasons.append("same year: " + ", ".join(features.shared_dates))
    if has_money:
        reasons.append("the page mentions a money figure")
    return reasons
