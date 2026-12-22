"""street names, and which street a land registry parcel is on"""

from __future__ import annotations

from .database import Repo


class PlaceRepository(Repo):
    def place_names(self) -> list[str]:
        rows = self._all("SELECT DISTINCT name FROM places WHERE kind != 'parcel'")
        return [row["name"] for row in rows]

    def upsert_place(self, kind: str, name: str, canonical_name: str, district: str,
                     osm_id: str | None, geojson: str | None, source: str) -> None:
        self._exec("""
            INSERT INTO places(kind, name, canonical_name, district, osm_id, geojson, source,
                confirmed)
            VALUES (:k, :n, :c, :d, :o, :g, :s, TRUE)
            ON CONFLICT(kind, name, district) DO UPDATE SET osm_id=excluded.osm_id,
                geojson=excluded.geojson""",
                   k=kind, n=name, c=canonical_name, d=district, o=osm_id, g=geojson, s=source)

    def resolve_parcel(self, parcel: str) -> str | None:
        """the street of a parcel. one a person confirmed comes first"""
        row = self._one("""
            SELECT canonical_name FROM places WHERE kind='parcel' AND name=:p
            ORDER BY confirmed DESC, id LIMIT 1""", p=parcel)
        return row["canonical_name"] if row else None

    def record_parcel(self, parcel: str, street: str, source: str) -> None:
        """a guess, unconfirmed until a person checks it. the first street seen stays"""
        self._exec("""
            INSERT INTO places(kind, name, canonical_name, source)
            VALUES ('parcel', :p, :s, :src) ON CONFLICT DO NOTHING""",
                   p=parcel, s=street, src=source)
