"""the app's own page with a promise's preview in its head, for sites that unfold links"""

from __future__ import annotations

import re
from html import escape

from .image import HEIGHT, WIDTH
from .promise import PromisePreview

# the title, and the site's own description after it, which says nothing about one promise
_TITLE = re.compile(r'<title>.*?</title>(\s*<meta name="description"[^>]*>)?', re.S)


def with_preview(html: str, preview: PromisePreview, site: str) -> str:
    """`html` with the promise's title and preview tags, and otherwise as it was. `site` is the
    public address: these tags only work with full ones"""
    url = f"{site}/promises/{preview.id}"
    named = {"description": preview.summary, "twitter:card": "summary_large_image"}
    properties = {
        "og:site_name": "Paper Trail",
        "og:type": "article",
        "og:url": url,
        "og:title": preview.title,
        "og:description": preview.summary,
        "og:image": f"{site}/api/promises/{preview.id}/preview.png",
        "og:image:type": "image/png",
        "og:image:width": str(WIDTH),
        "og:image:height": str(HEIGHT),
        "og:image:alt": f"{preview.title}. {preview.summary}",
    }
    head = "\n    ".join([
        f"<title>{escape(preview.title)} · Paper Trail</title>",
        f'<link rel="canonical" href="{escape(url)}" />',
        *(f'<meta property="{name}" content="{escape(value)}" />'
          for name, value in properties.items()),
        *(f'<meta name="{name}" content="{escape(value)}" />' for name, value in named.items()),
    ])
    # a function, because a title may contain what re.sub reads as a group ("\1")
    return _TITLE.sub(lambda _: head, html, count=1)
