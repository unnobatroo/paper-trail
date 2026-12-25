---
name: site-page
description: Build or change a page, section or state of the Paper Trail site, and check it by eye. Use for any visible change in frontend/.
---

# A page in our design

1. Read `DESIGN.md`, then open the front page and the page nearest to yours. Reuse their pieces.
2. Search `modern-web-guidance` for what you are about to build.
3. Build all of it: light and dark, phone, loading, empty, broken, very long and missing text. A page
   gets its address in `frontend/src/routes.tsx` and `frontend/src/lib/address.ts`.
4. Run it: `make dev`, and `make frontend-dev` beside it.

## Look at it

Tests pass on pages that look broken. Take pictures with Playwright, from a folder outside the repo, in
Chromium and WebKit, and look at every one beside the front page:

- at 320, 390, 768, 1440 and 2560 pixels wide, and in low windows: 844x390 and 1440x420
- in light and dark, and with Reduce Motion on
- **at rest**, after everything has moved, scrolled to each section in turn; then again after pressing
  its buttons. Sheets have covered text only once their movement had ended.
- with the keyboard alone: everything can be reached, the focus shows, Escape closes what opened

Some sections show only when `/api/meta` names the place they were written for (`WRITTEN_FOR` in
`frontend/src/lib/promises.ts`). With other data they are missing, and you haven't checked them.

WebKit in Playwright is not quite Safari. For shadows, clipping and layers, say that a real Safari has
not been checked.

## Done

`make check` passes, `web-design-guidelines` finds nothing you can't explain, and your report says
which sizes, browsers and states you looked at.
