"""what one search keeps track of while it runs"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field


@dataclass
class Run:
    """one search for one commitment. every step gets it as an argument, because several searches
    can run at the same time"""
    # shows the reviewer what the search is doing right now
    say: Callable[[str], None] = lambda _message: None
    # what the reviewer should know when it's done
    warnings: list[str] = field(default_factory=list)
    # whether we could look anywhere at all: a search engine that found no pages, or a page that
    # could be read. finding nothing because every source was down isn't "nothing found"
    answered: bool = False
    # the council's own progress reports couldn't all be checked: "nothing found" wouldn't be true
    reports_unchecked: bool = False

    def warn(self, message: str) -> None:
        self.warnings.append(message)
