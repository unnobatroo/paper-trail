"""compare extraction models on a strategy nobody has labelled, by the codes it prints

a programme that numbers its measures ("BS 1.3", "MOB 5") is its own rough answer key: of the
codes that start a line somewhere in the pdf, how many lead a candidate's title? a proxy, not
the gold score: it can't see precision, and a code only mentioned at a line start counts too.
use it to pick what is worth a real run of eval_extraction.py

  uv run python scripts/ml/eval_codes.py strategy.pdf --lang de \\
    --base-url http://127.0.0.1:8001/v1 --key local --model M --concurrency 8 --out M.json
"""

import argparse
import json
import time
from pathlib import Path

from paper_trail.domain.models import DocumentPage
from paper_trail.ml.client import model_client
from paper_trail.ml.extraction import LLMExtractor, lead_code
from paper_trail.ml.lang import LanguageProfile
from paper_trail.sources.pdf import read_pages

PROFILES = Path(__file__).resolve().parents[2] / "tests" / "fixtures" / "profiles"


def key(code: str) -> str:
    # "BS 1.3" and "BS1.3" are one code
    return "".join(code.split())


def printed_codes(pages: list[DocumentPage]) -> dict[str, int]:
    """code -> first page it starts a line on. bare numbers ("1.2 Einleitung") are left out,
    they number chapters as often as measures"""
    out: dict[str, int] = {}
    for page in pages:
        for line in page.text.splitlines():
            code = lead_code(line)
            if code and not code[0].isdigit():
                out.setdefault(key(code), page.page_number)
    return out


def score(extractor: LLMExtractor, pages: list[DocumentPage]) -> dict:
    printed = printed_codes(pages)
    start = time.monotonic()
    read, cands = 0, []
    for finished, found in extractor.extract_windows(pages):
        read += len(finished)
        cands += found
    seconds = time.monotonic() - start
    got = {key(c.code) for c in cands if c.code} & printed.keys()
    return {"printed": len(printed), "found": len(got),
            "code_recall": round(len(got) / len(printed), 3) if printed else None,
            "candidates": len(cands), "pages": len(pages), "unread": len(pages) - read,
            "seconds_per_page": round(seconds / len(pages), 1),
            "missed": {c: p for c, p in printed.items() if c not in got}}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf", type=Path)
    ap.add_argument("--lang", required=True, help="a profile in tests/fixtures/profiles")
    ap.add_argument("--base-url", required=True)
    ap.add_argument("--key", default="local")
    ap.add_argument("--model", required=True)
    ap.add_argument("--concurrency", type=int, default=1)
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()
    profile = LanguageProfile.from_dict(
        json.loads((PROFILES / f"{args.lang}.json").read_text(encoding="utf-8")))
    extractor = LLMExtractor(model_client(args.base_url, args.key), args.model, profile,
                             window=1, concurrency=args.concurrency)
    pages = read_pages(args.pdf)
    if not pages:
        raise SystemExit(f"{args.pdf} has no pages")
    report = {"model": args.model, **score(extractor, pages)}
    print(json.dumps({k: v for k, v in report.items() if k != "missed"}))
    if args.out:
        args.out.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
