"""what several of these scripts share. standard library only: train_detector.py runs in an
environment without the app"""

import json
from pathlib import Path

PROFILES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "profiles"


def read_jsonl(path: Path) -> list[dict]:
    """one object per line, blank lines skipped. not str.splitlines: that also breaks a row at
    the unicode line separators text from a pdf can hold"""
    with path.open(encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]
