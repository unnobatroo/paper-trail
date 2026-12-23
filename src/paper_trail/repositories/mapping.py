"""db rows -> domain models. pydantic does the coercion, we only decode the json text columns"""

from __future__ import annotations

import json
from collections.abc import Mapping

from pydantic import BaseModel

from ..domain.enums import ArtifactStatus, EvidencePolarity, RelationshipType, ReviewStatus
from ..domain.models import EvidenceLink, MatchFeatures

# status only ever escalates: active -> amended -> terminated
ARTIFACT_RANK = {ArtifactStatus.ACTIVE: 0, ArtifactStatus.AMENDED: 1,
                 ArtifactStatus.TERMINATED: 2}
POLARITY_STATUS = {EvidencePolarity.AFFIRMATIVE: ArtifactStatus.ACTIVE,
                   EvidencePolarity.AMENDMENT: ArtifactStatus.AMENDED,
                   EvidencePolarity.TERMINATION: ArtifactStatus.TERMINATED}

# lists stored as json text (schema from the sqlite days)
_JSON = {"organisations", "locations", "dates_mentioned", "flags", "procurement_ids", "parcels",
         "reasons", "shared_organisations", "shared_locations", "shared_dates"}


def _row(row: Mapping) -> dict:
    return {k: json.loads(v) if k in _JSON and isinstance(v, str) else v for k, v in row.items()}


def to_model[M: BaseModel](model: type[M], row: Mapping) -> M:
    return model.model_validate(_row(row))


def to_link(row: Mapping) -> EvidenceLink:
    r = _row(row)
    # match features live in flat columns, the model nests them
    r["features"] = MatchFeatures(semantic_similarity=r["similarity"],
                                  **{k: r[k] for k in ("shared_organisations",
                                                       "shared_locations", "shared_dates")})
    return EvidenceLink.model_validate(r)


def published(link: Mapping) -> RelationshipType | None:
    """how the public record shows this link's source: None unless a person accepted it as
    evidence"""
    if link["review_status"] != ReviewStatus.ACCEPTED:
        return None
    relationship = RelationshipType(link["relationship"] or link["suggested_relationship"])
    return relationship if relationship.is_evidence else None
