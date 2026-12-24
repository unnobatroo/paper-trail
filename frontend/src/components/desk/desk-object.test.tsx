import { createRef } from "react"
import { render, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { DeskObject } from "@/components/desk/desk-object"
import { OBJECT_SPOTS } from "@/lib/desk"

afterEach(() => vi.unstubAllGlobals())

it("has its size before its picture comes, and can be dragged only once it lies there", async () => {
  const small = window.matchMedia
  vi.stubGlobal("matchMedia", (query: string) => ({ ...small(query), matches: query.includes("pointer: fine") }))
  const { container } = render(<DeskObject spot={OBJECT_SPOTS[0]} desk={createRef()} order={0} settled={false} over={null} onOver={() => {}} />)
  expect(container.querySelector("img")).toHaveAttribute("height", "639")
  const thing = container.querySelector(".on-desk")
  // Motion marks what it lets one drag
  expect(thing).not.toHaveAttribute("draggable")
  await waitFor(() => expect(thing).toHaveAttribute("draggable", "false"), { timeout: 3000 })
})
