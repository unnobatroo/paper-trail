"""gazetteer seed writes one row per name into DATABASE_URL"""

import seed_gazetteer as seed

from paper_trail.repositories.store import EvidenceRepository


def test_seed_dedupes_ways_of_one_street(dsn, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", dsn)
    # a street drawn as two osm ways + a square, no overpass call
    monkeypatch.setattr(seed, "places", lambda *a: iter([
        ("street", "Bérkocsis utca", "way/1", None),
        ("street", "Bérkocsis utca", "way/2", None),
        ("square", "Kálvária tér", "way/3", None)]))
    seed.main("VIII. kerület")
    assert sorted(EvidenceRepository(dsn).place_names()) == ["Bérkocsis utca", "Kálvária tér"]
    assert "2 places" in capsys.readouterr().out
