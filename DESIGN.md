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
  light grey with a fine edge, and its words are bolder (`chosen`). The entry that is open in a list
  has the soft colour of its group and a dark edge (`picked`): the edge for whoever can't tell the colour.
- A colour means one thing everywhere and never stands alone: a word goes with it.
- Paper stays white in dark mode. A sheet carries the class `light`.

## Typography

Mona Sans for the site, Newsreader for words quoted from a source, handwriting only for notes by hand.
Use the title and type classes in `@frontend/src/index.css` (`page-title`, `section-title`,
`type-source`) and Tailwind's text sizes. No size of your own.

## Layout

- Nothing lies bare on the desk: text stands on a sheet, a card or a note. Only titles, with the line
  under them, may stand on their own.
- One thing per section is the most important, and looks it.
- Fill the space with something useful, or make the section smaller.
- One width for the whole site, `site-edges`: the header, the columns and the footer start and end there,
  and beyond it there is only desk. Up to 2560 pixels everything grows a little, by the text size of
  `html`, so sizes are in `rem`, not in pixels. Beside a mouse all of it is a tenth smaller than on a phone or a
  tablet: that is `--scale` in `index.css`, one number for the whole site.
- Promise pages and every step of the review have the same columns: the list, the page of the strategy in
  the middle, and the cards about it on the right (`review/desk.tsx`). A card is as high as what is on it, and
  what to do about it stands right under it. Judging keeps the promise's words under its page, since the
  source takes the right side.
- It works from 320 to 3440 pixels wide, in low windows, and with large text.

## Elevation & Depth

Light comes from above. Shadows are the ones in `@frontend/src/index.css`, by how high a thing lies.
Leave room for them: a box that moves or clips can cut them off.

What floats over a page (header, tabs, search, pills, menus) is glass: `Glass` in
`components/glass.tsx`, `frosted` for a menu, as it lies over words. Paper, cards and notes stay
solid. So is a button on them; one that lies over the desk, a board, scrolling words or a yellow
note is the `glass` variant. Glass must stay readable without the bend, which only Chrome shows.

Every page but a promise's own has the same header, `SiteHeader`, with its name and links at the same place, to the pixel,
and it stays there while the page scrolls. A promise has the whole window: its way back is a button before the search over the list,
or in its card where there is no room for the list. The page you are on is `chosen`, a pill, as in the tabs. The
review has its steps and one group of tools instead of the name and the links, and the same way back over its list.
A button that is only an icon says its name when pointed at, but never over something that is open. Promise pages and the review have no footer: they stay
still, and their columns scroll.

A page that scrolls as a whole has no fade: it passes under the glass. A column, a list or a card that
scrolls has one at each end, `scroll-fade` or `scroll-fade-x`, and no scroll bar. It is as long after the
first pixel as later, and only grows deeper: a short one looks like a cut. A card's shadow has room to end. It is a mask on what
scrolls, never a layer painted over it. Under a group's name that stays, it starts below the name
(`under-header`), and the name is solid. The next group's name slides over the last one and casts a
shadow on it (`lands`): no name is pushed away or cut in half.

A page's headline is `PageHeading`: one size, one place, in the middle, with its short line and
button under it. What follows reads from the left. Rows of controls start and end at the edges of
what they belong to. The footer spans the window, with its links in the middle: only what the menu
bar doesn't have. On a phone they stand under the name, two by two, and the switches under them.

## Shapes

Sheets and notes have nearly square corners, cards and pop-ups round ones, buttons, tabs, menu options and labels
are pills of one shape (`rounded-pill`, `rounded-full`). Every menu is built from `menu-line`.
Several can be picked where a menu narrows a list, and only there it has ticks. A menu opens below
its button, shorter where there is less room, and above it only where there is hardly any.
A field one types in shows it with a slightly darker, thin edge; the strong ring is for buttons and links.
An entry that opens something is pressed anywhere on it, not on a small icon. Things have their real
proportions: their size in millimetres is in `@frontend/src/lib/things.ts`, and
`@frontend/src/components/site/thing.tsx` draws them, all at the one scale `--mm` in `index.css`. Only the paper clip on a
note is larger: a note is a sticky note seen from close by. The black binder clip grips the top edge
of a white or blue sheet, but not of a page of the strategy beside its cards: there the room is for the words. The silver
paper clip holds a yellow note. It stands mostly outside the edge, nothing shows through the paper, and it is left out
where it would lie on something to press. A note of the tour has it at the side, `side` of `PaperClip`, where nothing is to press. A result's stamp lies over the gap between two cards, above both, and never on words.

## Motion

- One calm pace, from `@frontend/src/lib/motion.ts`. No times of your own, no bounce, no wiggle.
- What follows the scrolling goes through `@frontend/src/hooks/use-scrolled.ts`.
- What unfolds does it at the place one pressed: the open one closes as the next one opens, the order
  stays, and what was pressed stays in sight. `Accordion` does all of it, so use it for every fold.
- Back, and a link back to a list, return to where one was, with the search, the filter and the folded
  groups (`@frontend/src/lib/places.ts`). From the menu a page starts at its top.
  On a phone Back closes what lies over the review’s list.
- Movement never holds up a click or hides words. Everything can be read without it, and with Reduce
  Motion on.

## Hover

Nothing loses its background or its place when pointed at. A card or an entry of a list gets the dark edge
(`edged`), a quiet link or button stronger words, a filled button a stronger fill.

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

## What opens

Choose by what it is for. Each has one component, and they share `ui/popover.tsx`.

| What for | Looks like | Component |
| --- | --- | --- |
| Pick something, or go somewhere: menu, filter | Glass, with `menu-line` rows | `Select`, `PopoverContent look="glass"` |
| A hint: the "i", glossary, shortcuts, what Paper Trail does | Yellow note | `Explained`, `NoteCard` |
| Every form: login, settings, correct a source, suggest a source, report a mistake, mark as done, add a strategy | Yellow note, its main button dark (`ink`) | `NoteCard` |
| The letter to the council, and nothing else: it is a sheet of paper itself | White paper with a binder clip | `NoteCard paper` |
| Confirm what can't be undone | A window in the middle that blocks the page | `ConfirmDialog`, and nothing else |

What a source is to a promise is always picked from the same five small sticky notes, on a yellow note too.

All but the last:

- open by a click, never by hovering. Hovering may show the name of a button, no more.
- open right below their button, 8 pixels from it and along its edge, inside the window. The button
  shows that it is open.
- close with their X (`CloseButton`, half over the upper right corner, or in the first line of the card in the review’s sheet, so it takes no room), Escape, a click beside them and a second click.
  Correct, Mark as done, Suggest a source and Report a mistake have Cancel in their last row instead of the X. The focus goes in, and back to the button.
- keep what was typed, and leave the page behind visible and still. One is open at a time.
- come up from the lower edge on a phone, if they are notes or paper, and stay above its keyboard. Menus stay menus.
- never open another one. An answer of one sentence, as for a forgotten password, appears in its place.
- have a headline only where the button didn't already say it (`headline`).

In a menu every row has an icon or none has, all are equally high, a straight line parts the groups,
and the page one is on is `chosen`. `popover.test.ts` fails when something opens with a look of its own.

## Components

- **Buttons:** one yellow button (`default`) for the main thing to do, on white or on the desk; on a
  yellow note it is dark (`ink`). One of them for each card. `ghost` for the rest in a row, `destructive` for what takes away.
- **Sources:** `SourceList`, wherever they are shown: the result, then how many there are, then a card
  for each with what it is to the promise, its date, its name, and what to be careful about. What it is and why it is there come
  before the passage, a project number after it. A passage that only repeats the name
  stays away.
- **Warnings:** `Caution`, an amber sign and plain words, without a box. Said once: above the list if
  it is true of every source, otherwise at the ones it is true of.
- **Facts:** `Facts`, an icon and what is known, a quiet line each. No line for what there is nothing to
  say about, and what is missing is said once.
- **Headlines:** only where a reader would not know what follows. "At a glance", "Overview", "Still
  missing" and names of what one sees are for screen readers (`sr-only`). No white box inside a card.
- **Topics:** marked words have the soft colour of their topic. `TopicTag` names it where no coloured group
  beside it does: `plain` among other facts, a pill in a list without groups.

Look here before you make one:

- **Controls:** shadcn/ui on Base UI, in `frontend/src/components/ui/`. Start with
  `@frontend/src/components/ui/button.tsx`.
- **The desk:** `frontend/src/components/site/`, such as `@frontend/src/components/site/clip.tsx` and
  `@frontend/src/components/site/section-heading.tsx`. The surfaces (`paper`, `panel`, `note-paper`,
  `slip`) are classes in `@frontend/src/index.css`.
- **Explanations:** `@frontend/src/components/tips.tsx`, which open by a click, a tap and the keyboard.
- **Quotes and pages of the strategy:** `@frontend/src/components/quote.tsx` and
  `@frontend/src/components/paper/paper.tsx`.
- **Loading, broken, empty:** `@frontend/src/components/site/moment.tsx` and
  `@frontend/src/components/site/notice.tsx`.
- **The character:** `Mascot`, only in the logo, on the front page, where nothing was found, on a page that
  doesn't exist, when everything is checked, and at the end of the game. Anywhere else it wears off.
- **Icons:** Lucide. Use plenty, each beside a word or with a label.

## Do's and Don'ts

- Do show the real thing wherever it is evidence: the real page, document, photo or place.
- Don't use a generated picture for any of those. Generated pictures are decoration only, like the mug
  and the plant, and are kept in `frontend/src/assets/objects/`.
- Do show sources as proof only where the result says there is some (`isProven` in
  `@frontend/src/lib/results.ts`).
- Don't add a look, a pace or a component for one page. Change the shared one, or do without.
