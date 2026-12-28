import { expect, it } from "vitest"

const files = Object.entries(import.meta.glob<string>("/src/components/**/*.tsx", { query: "?raw", import: "default", eager: true })).filter(([path]) => !/test\.tsx$|\/ui\//.test(path))
const using = (what: RegExp) => files.filter(([, code]) => what.test(code)).map(([path]) => path.replace("/src/components/", "")).sort()

// DESIGN.md, "What opens": a new pop-up takes one of the shared looks, and only what can't be undone blocks the page
it("lets nothing that opens pick a look of its own", () => {
  expect(using(/<PopoverContent/)).toEqual(["note-card.tsx", "site/site-header.tsx", "tips.tsx", "tour.tsx"])
  expect(using(/<DialogContent/)).toEqual(["dialogs/confirm-dialog.tsx"])
})

it("gives everything but a menu its X", () => {
  expect(using(/<CloseButton/)).toEqual(["note-card.tsx", "tips.tsx", "tour.tsx"])
})

it("keeps white for the letter", () => {
  expect(using(/<NoteCard paper/)).toEqual(["promise/council-letter.tsx"])
})

it("puts no yellow button on yellow paper", () => {
  const notes = files.filter(([, code]) => /<NoteCard(?! paper)/.test(code))
  expect(notes.length).toBeGreaterThan(3)
  for (const [path, code] of notes)
    for (const [button] of code.slice(code.indexOf("<NoteCard")).matchAll(/<Button[^>]*>/g)) expect(button, path).toContain("variant=")
})
