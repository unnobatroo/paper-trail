"""language profiles for tests, from the fixtures (prod loads them from the db)"""
from pathlib import Path

from paper_trail.ml.lang import LanguageProfile

_DIR = Path(__file__).parent / "fixtures" / "profiles"


def load(code: str) -> LanguageProfile:
    return LanguageProfile.load(_DIR / f"{code}.json")


HU = load("hu")
EN = load("en")
