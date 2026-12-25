"""short keyword queries for a site's own search, from a commitment's title

site searches (WordPress among them) match each word as a literal substring and want all
of them, so a whole title finds nothing and an inflected word misses its other forms:
"kerékpáros" never matches "kerékpárút". so: the title's topic words, cut back to a
stem-like prefix, in a pair and the most specific alone (multi-query retrieval beats a
single rewrite on average; the caller fuses the results).

a topic word is what the commitment is about ("utcafásítás", "napelem"); a frame word is
how the strategy phrases every commitment ("kialakítása", "fejlesztése", "program"). a lone
frame word finds hundreds of unrelated records, so frame words are told apart by how many
of the strategy's own titles use them
"""

from __future__ import annotations

import os
import re
import threading
from collections import Counter
from collections.abc import Callable, Collection
from functools import lru_cache

import snowballstemmer

_WORD = re.compile(r"[^\W\d_]{4,}")
# words this long carry an inflection or a compound tail worth dropping for a substring match
_LONG = 7
# a word in this many of the strategy's titles frames commitments rather than naming one
_FRAMING = 10


def stem_prefix(word: str, trim: int = 3) -> str:
    """"utcafásítási" -> "utcafásí", "kerékpáros" -> "kerékpá": still specific, matches the
    other forms. short words stay whole. a cut, not a stemmer: tuned on Hungarian site search,
    where it catches derivations ("kerékpáros", "kerékpárút") a snowball stemmer keeps apart"""
    return word if len(word) <= _LONG else word[: max(_LONG - 1, len(word) - trim)]


def stemmer_for(search_stem: str, language: str) -> Callable[[str], str]:
    """the profile's word stem for site search: "prefix:N" cuts N characters off long words,
    "snowball" uses the language's snowball stemmer, cut back to the part it shares with the
    word, so a substring search still finds the other forms"""
    if search_stem.startswith("prefix:"):
        trim = int(search_stem.split(":", 1)[1])
        return lambda word: stem_prefix(word, trim)
    if search_stem == "snowball":
        stemmer, lock = snowballstemmer.stemmer(language), threading.Lock()

        def stem(word: str) -> str:
            # one stemmer, one buffer: evidence searches run on several threads
            with lock:
                stemmed = stemmer.stemWord(word)
            # a substring search needs a prefix of the word: "policy" -> "polici" would miss
            # "policy", so keep what the two share ("polic")
            low = word.lower()
            return os.path.commonprefix([low, stemmed.lower()]) or low
        return stem
    raise ValueError(f"unknown search_stem {search_stem!r}: 'snowball' or 'prefix:N'")


def _stems(title: str, stopwords: Collection[str] = (),
           stem: Callable[[str], str] = stem_prefix) -> list[str]:
    stems: list[str] = []
    for word in _WORD.findall(title.lower()):
        stem_ = stem(word)
        if word not in stopwords and stem_ not in stems:
            stems.append(stem_)
    return stems


def shared_words(wanted: str, text: str, stopwords: Collection[str] = (),
                 stem: Callable[[str], str] = stem_prefix) -> int:
    """how many of the wanted words the text has, in whatever form"""
    low = text.lower()
    return sum(word in low for word in _stems(wanted, stopwords, stem))


@lru_cache(maxsize=4)
def frame_words(titles: tuple[str, ...], stopwords: frozenset[str] = frozenset(),
                stem: Callable[[str], str] = stem_prefix) -> frozenset[str]:
    """the stems so many of a strategy's titles share that they say how, not what. cached:
    the titles only change when a strategy is read"""
    df = Counter(s for title in titles for s in _stems(title, stopwords, stem))
    return frozenset(stem for stem, n in df.items() if n >= _FRAMING)


def keyword_queries(title: str, stopwords: Collection[str] = (),
                    frame: Collection[str] = (),
                    stem: Callable[[str], str] = stem_prefix) -> list[str]:
    """the two most specific words together, then the most specific topic word alone"""
    stems = _stems(title, stopwords, stem)
    topic = sorted((s for s in stems if s not in frame), key=len, reverse=True)
    framing = sorted((s for s in stems if s in frame), key=len, reverse=True)
    pair = (topic + framing)[:2]
    return ([" ".join(pair)] if len(pair) == 2 else []) + topic[:1]
