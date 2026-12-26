"""parcel numbers + gazetteer names -> street names

contracts say "36542/1 hrsz.", the strategy says "Kálvária tér", the street is what
lets matching connect them
"""

from __future__ import annotations

import re

from ..ml.accountability import PassageAuditor
from ..repositories.places import PlaceRepository


class PlaceResolver:
    def __init__(self, store: PlaceRepository, auditor: PassageAuditor,
                 min_name_length: int = 5):
        self._store = store
        self._auditor = auditor
        self._min = min_name_length
        self._known: list[str] = []

    def refresh(self) -> None:
        """reload names once per run so a fresh seed shows up"""
        self._known = [n for n in self._store.place_names() if len(n) >= self._min]

    def resolve(self, passage: str) -> list[str]:
        """street names for the passage"""
        # anchor the start only: "Nagytompa utca" isn't "Tompa utca", but endings stay
        # allowed, hungarian says "Kálvária téren" for "on Kálvária tér"
        out = [name for name in self._known
               if re.search(rf"(?<!\w){re.escape(name)}", passage, re.I)]
        out += [street for parcel in self._auditor.parcels(passage)
                if (street := self._store.resolve_parcel(parcel))]
        return list(dict.fromkeys(out))

    def learn(self, passage: str, source_url: str, streets: list[str]) -> None:
        """record unknown parcels, unconfirmed, with the first street in the same passage. a
        person confirms later"""
        for parcel in self._auditor.parcels(passage) if streets else []:
            if self._store.resolve_parcel(parcel) is None:
                self._store.record_parcel(parcel, streets[0], source_url)
