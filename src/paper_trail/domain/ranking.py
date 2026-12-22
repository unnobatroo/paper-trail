"""reciprocal rank fusion: one ranking out of several, whatever each one scored by"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Hashable, Iterable


def reciprocal_rank_fusion[K: Hashable](rankings: Iterable[Iterable[K]],
                                        constant: int = 60) -> dict[K, float]:
    """a score per key: one high in several lists beats one top of a single list"""
    if constant < 1:
        raise ValueError("RRF constant must be positive")
    scores: dict[K, float] = defaultdict(float)
    for ranking in rankings:
        # each key once per list, at its best rank; a repeat still takes up its place
        seen: set[K] = set()
        for rank, key in enumerate(ranking, 1):
            if key not in seen:
                scores[key] += 1.0 / (constant + rank)
                seen.add(key)
    return dict(scores)
