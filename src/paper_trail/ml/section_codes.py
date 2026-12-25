"""the section code a document prints in front of a commitment: "M1.2", "Ks1", "BS 1.3", "1.01"

the prompt asks the model to keep that code. these rules tell a code from a year or a quantity,
and drop one the page never prints
"""

from __future__ import annotations

import re

# "M1.2", "Ks1", "Má-1", "Ü-3", "BS 1.3". letters of any script ([^\W\d_]); their case is checked
# below, since re has no \p{Lu}
_LETTERS_AND_NUMBER = re.compile(
    r"(?P<letters>[^\W\d_]{1,4})(?P<gap>[- ])?(?P<number>\d+(?:\.\d+)*)(?=[\s:.)\-]|$)")
# one dot minimum so a bare year isn't a code, and only before a heading: "1.01 Carbon", not
# "1.5 million"
_DOTTED_NUMBER = re.compile(r"(?P<number>\d+(?:\.\d+)+)(?=\s+(?P<heading>[^\W\d_]))")


def lead_code(title: str) -> str | None:
    """the code a title starts with, or None"""
    title = title.strip()
    if m := _LETTERS_AND_NUMBER.match(title):
        if m["gap"] == " ":
            is_code = _spaced_code(m["letters"], m["number"])
        else:
            is_code = _joined_code(m["letters"])
        return m[0] if is_code else None
    if m := _DOTTED_NUMBER.match(title):
        # the heading after a dotted number starts with a capital; a heading in a script without
        # case can't be told from a quantity ("1.5 万棵树"), so it isn't taken for one
        return m["number"] if m["heading"].isupper() else None
    return None


def _spaced_code(letters: str, number: str) -> bool:
    """spaced, as Münster writes them ("BS 1.3", "MOB 5", "AuW 4"): two capitals or more and a
    small number. "EU 2030" is a year, "Ab 3 Jahren" a phrase"""
    capitals = sum(ch.isupper() for ch in letters)
    return letters[0].isupper() and capitals >= 2 and len(number.split(".")[0]) <= 2


def _joined_code(letters: str) -> bool:
    """a cased first letter is a capital and later cased ones small: "Má-1" is a code, "MÁ1",
    "CO2" or "ma1" isn't. a script without case ("中1.2") has nothing to check"""
    first, rest = letters[0], letters[1:]
    if _cased(first) and not first.isupper():
        return False
    return all(ch.islower() for ch in rest if _cased(ch))


def _cased(ch: str) -> bool:
    return ch.lower() != ch.upper()


def _printed(code: str, page_text: str) -> bool:
    """whether the page prints this code, however it's spaced. a longer code doesn't count: a page
    with only "M12", "M1.2" or "11.2" on it doesn't print "M1" or "1.2" """
    spaced = r"\s*".join(map(re.escape, "".join(code.split())))
    return re.search(rf"(?<!\d)(?<!\d\.){spaced}(?!\.?\d)", page_text) is not None


def grounded_title(title: str, text: str, page_text: str) -> tuple[str, str | None]:
    """title + its code, minus a code the page never prints. the model likes to invent
    "M1.01" for "1.01", or reuse codes from training docs, same rule as receipts"""
    code = lead_code(title)
    if code is None or _printed(code, page_text):
        return title, code
    rest = title.strip()[len(code):].lstrip(" :.-–")
    return (rest or text[:120]), None
