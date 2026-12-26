"""quotes: finding one on its page, and telling when two are the same passage"""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from ..domain.models import PolicyCandidate

SOFT_HYPHEN = "\u00ad"
# a hyphen between two letters, the second on the next line, and the line break
_LINE_END_HYPHEN = re.compile(r"(?<=[^\W\d_])[-\u2010][^\S\n]*\n\s*(?=[^\W\d_])")


def source_excerpt(page_text: str, excerpt: str) -> str | None:
    """the excerpt as it really sits on the page, or None. whitespace doesn't count: pdf text
    has spaces mid-word ("bizonyít ékalapú", "létr e") and models quote the clean word. a hyphen
    at the end of a line may be the word's own or only split it, so the quote can have it or not"""
    want = "".join(excerpt.replace(SOFT_HYPHEN, "").split())
    if not want:
        return None
    line_ends = {m.start() for m in _LINE_END_HYPHEN.finditer(page_text)}
    # the page chars that count, plus where each one sits in the real text. a hyphen at the end
    # of a line is a "\n" among them, which no other char can be
    at = [i for i, ch in enumerate(page_text) if not ch.isspace() and ch != SOFT_HYPHEN]
    page = "".join("\n" if i in line_ends else page_text[i] for i in at)
    pattern = "\n?".join(f"[{ch}\n]" if ch in "-\u2010" else re.escape(ch) for ch in want)
    found = re.search(pattern, page)
    return page_text[at[found.start()]:at[found.end() - 1] + 1] if found else None


def form_row(quote: str, labels: tuple[str, ...]) -> bool:
    """fact-sheet row ("Időtáv 2021-2030", "Felelős: Jegyző", "célkitűzés kódja Ms-1.3"):
    starts with a label, or is labels + codes + numbers with barely any words left"""
    # a word split at the end of a line is one word: "Forrás-\nokat" isn't the label "forrás"
    whole = _LINE_END_HYPHEN.sub("", quote.replace(SOFT_HYPHEN, ""))
    low = " ".join(whole.casefold().split()).lstrip("•-–* :")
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
