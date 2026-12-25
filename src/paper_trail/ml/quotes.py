"""quotes: finding one on its page, and telling when two are the same passage"""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from ..domain.models import PolicyCandidate


def source_excerpt(page_text: str, excerpt: str) -> str | None:
    """the excerpt as it really sits on the page, or None. whitespace doesn't count: pdf text
    has spaces mid-word ("bizonyít ékalapú", "létr e") and models quote the clean word"""
    want = "".join(excerpt.split())
    if not want:
        return None
    # page chars minus whitespace, plus where each one sits in the real text
    at = [i for i, ch in enumerate(page_text) if not ch.isspace()]
    start = "".join(page_text[i] for i in at).find(want)
    if start < 0:
        return None
    return page_text[at[start]:at[start + len(want) - 1] + 1]


def form_row(quote: str, labels: tuple[str, ...]) -> bool:
    """fact-sheet row ("Időtáv 2021-2030", "Felelős: Jegyző", "célkitűzés kódja Ms-1.3"):
    starts with a label, or is labels + codes + numbers with barely any words left"""
    low = " ".join(quote.casefold().split()).lstrip("•-–* :")
    # whole words: "forrás" is a label, "forrásokat biztosít" is a commitment
    words = {label: re.compile(rf"(?<!\w){re.escape(label)}(?!\w)") for label in labels}
    hits = [label for label, rx in words.items() if rx.search(low)]
    if not hits:
        return False
    if any(words[label].match(low) for label in hits):
        return True
    for label in sorted(hits, key=len, reverse=True):
        low = words[label].sub(" ", low)
    return len(re.findall(r"[^\W\d_]{3,}", low)) < 4


def squash(text: str) -> str:
    return " ".join(text.split())


def norm(text: str) -> str:
    """casefolded words only, for comparing quotes and titles"""
    return re.sub(r"\W+", " ", text.casefold()).strip()


def same_passage(a: str, b: str) -> bool:
    """two quotes of the same text: a long shared run, not a stray "a város" or two.
    numbers decide: "200 fa" and "500 fa" are two commitments however alike the rest is,
    and a number-free quote isn't the same passage as one carrying a quantity"""
    a, b = sorted((norm(a), norm(b)), key=len)
    in_short, in_long = set(re.findall(r"\d+", a)), set(re.findall(r"\d+", b))
    if not a or not b or not in_short <= in_long or (in_long and not in_short):
        return False
    run = SequenceMatcher(None, a, b, autojunk=False).find_longest_match().size
    return run >= 20 and run >= 0.5 * len(a)


def dedupe(cands: list[PolicyCandidate]) -> list[PolicyCandidate]:
    """same page, same quoted passage = same commitment twice (window + half retries,
    heading + body). first one wins, like langextract's multi-pass merge"""
    out: list[PolicyCandidate] = []
    for c in cands:
        if not any(k.source_page == c.source_page
                   and same_passage(k.source_excerpt, c.source_excerpt) for k in out):
            out.append(c)
    return out
