---
version: alpha
name: Paper Trail
description: A desk with paper on it, where anyone can see what a council promised and what came of it.
omitted:
  - section: colors
    reason: The values live in frontend/src/index.css, so they can't drift apart from a copy here.
  - section: typography
    reason: Same, in frontend/src/index.css.
  - section: rounded
    reason: Same, in frontend/src/index.css.
  - section: spacing
    reason: Tailwind's own scale.
  - section: motion
    reason: The values live in frontend/src/lib/motion.ts.
  - section: components
    reason: The components are the React files named below.
---

# Paper Trail's design

## Overview

The site is a desk with paper on it. Things lie on it as they would on a real one: sheets of the
strategy, cards, notes, a clip, a mug. It is warm and a little playful, and what it says is exact.

The front page is the reference: `@frontend/src/pages/public-site.tsx` and
`@frontend/src/components/desk/desk.tsx`. Every page, section and state should look as if it came from
there, in light and dark, on a phone, and while loading, empty or broken.

## Colors

Radix Colors, by the names in `@frontend/src/index.css`; its comment says what each one means. Use the
names (`bg-mark`, `text-success`), not a new colour.

- Yellow is the marker: the promise itself, headlines, and the one button to press. A promise with a
  topic is marked in the topic's own pen (`penOf` in `lib/topics.ts`), away from the results' colours. What is chosen is a very
  light grey with a fine edge, and its words are bolder (`chosen`).
- A colour means one thing everywhere and never stands alone: a word goes with it.
- Paper stays white in dark mode. A sheet carries the class `light`.

## Typography

Mona Sans for the site, Newsreader for words quoted from a source, handwriting only for notes by hand.
Use the title and type classes in `@frontend/src/index.css` (`page-title`, `section-title`,
`type-source`).

## Layout

- Nothing lies bare on the desk: text stands on a sheet, a card or a note. Only titles, with the line
  under them, may stand on their own.
- One thing per section is the most important, and looks it.
- Fill the space with something useful, or make the section smaller.
- It works from 320 to 2560 pixels wide, in low windows, and with large text.

## Elevation & Depth

Light comes from above. Shadows are the ones in `@frontend/src/index.css`, by how high a thing lies.
Leave room for them: a box that moves or clips can cut them off.

What floats over a page (header, tabs, search, pills, menus) is glass: `Glass` in
`components/glass.tsx`, `frosted` for a menu, as it lies over words. Paper, cards and notes stay
solid. So is a button on them; one that lies over the desk, a board, scrolling words or a yellow
note is the `glass` variant. Glass must stay readable without the bend, which only Chrome shows.

Every page has the same header, `SiteHeader`, with its name and links at the same place. The page
you are on is `chosen`, a pill, as in the tabs. The review adds its
tools and its notice between them, and has the footer in one line where it fits one screen.

A page's headline is `PageHeading`: one size, one place, in the middle, with its short line and
button under it. What follows reads from the left. Rows of controls start and end at the edges of
what they belong to. The footer spans the window, with its links in the middle: only what the menu
bar doesn't have.

## Shapes

Sheets and notes have nearly square corners, cards and pop-ups round ones, buttons, tabs, menu options and labels
are pills of one shape (`rounded-pill`, `rounded-full`). Every menu is built from `menu-line`.
Several can be picked where a menu narrows a list, and only there it has ticks. A menu opens below
its button, shorter where there is less room, and above it only where there is hardly any.
A field one types in shows it with a slightly darker, thin edge; the strong ring is for buttons and links.
An entry that opens something is pressed anywhere on it, not on a small icon. Things have their real
proportions: their size in millimetres is in `@frontend/src/lib/things.ts`, and
`@frontend/src/components/site/thing.tsx` draws them. A binder clip grips the top edge of a sheet and
nothing else. Each kind of page and pop-up has its own place for it, and it stays there from one promise to the next.

## Motion

- One calm pace, from `@frontend/src/lib/motion.ts`. No times of your own, no bounce, no wiggle.
- What follows the scrolling goes through `@frontend/src/hooks/use-scrolled.ts`.
- Movement never holds up a click or hides words. Everything can be read without it, and with Reduce
  Motion on.

## Voice & Content Strategy

- Say the thing in concrete words, then stop. No selling, no slang, no jokes to be liked.
- Say it once. What only some readers need goes behind an "i".
- No sentence where a stamp, an icon or a colour already says it, and no explaining what one can see.
  Keep what protects people (public right away, can't be undone, nobody checked this link), and never
  make a text shorter by claiming more than we know. Labels for screen readers stay complete.
- Sentence case. A button says what it does.
- "Council" is who promised, "district" is the place. Józsefváros is a district, not a city.
- Names of results come from `@frontend/src/lib/results.ts`, other labels from
  `@frontend/src/lib/labels.ts`.

## Components

Look here before you make one:

- **Controls:** shadcn/ui on Base UI, in `frontend/src/components/ui/`. Start with
  `@frontend/src/components/ui/button.tsx`.
- **The desk:** `frontend/src/components/site/`, such as `@frontend/src/components/site/clip.tsx` and
  `@frontend/src/components/site/section-heading.tsx`. The surfaces (`paper`, `panel`, `note-paper`,
  `slip`) are classes in `@frontend/src/index.css`.
- **Explanations:** `@frontend/src/components/tips.tsx`, which opens by hover, tap and keyboard.
- **Quotes and pages of the strategy:** `@frontend/src/components/quote.tsx` and
  `@frontend/src/components/paper/paper.tsx`.
- **Loading, broken, empty:** `@frontend/src/components/site/moment.tsx` and
  `@frontend/src/components/site/notice.tsx`.
- **Icons:** Lucide. Use plenty, each beside a word or with a label.

## Do's and Don'ts

- Do show the real thing wherever it is evidence: the real page, document, photo or place.
- Don't use a generated picture for any of those. Generated pictures are decoration only, like the mug
  and the plant, and are kept in `frontend/src/assets/objects/`.
- Do show sources as proof only where the result says there is some (`isProven` in
  `@frontend/src/lib/results.ts`).
- Don't add a look, a pace or a component for one page. Change the shared one, or do without.
