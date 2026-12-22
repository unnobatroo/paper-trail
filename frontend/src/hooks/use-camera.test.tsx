import { useEffect, useRef } from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useCamera } from "@/hooks/use-camera"

const SIZE = { width: 2000, height: 1000 }
const INSET = { top: 0, right: 0, bottom: 0, left: 0 }
const events = { onMove: vi.fn(), onRest: vi.fn(), onTakeOver: vi.fn() }
let camera: ReturnType<typeof useCamera>
let renders = 0

function Stage() {
  const stage = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const result = useCamera({ stage, surface, size: SIZE, inset: INSET, ...events })
  useEffect(() => {
    camera = result
    renders++
  })
  return <div ref={stage} data-testid="stage"><div ref={surface} data-testid="surface" /></div>
}

let resized: () => void
let width: number

beforeEach(() => {
  vi.clearAllMocks()
  width = 1000
  renders = 0
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width)
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500)
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resized = callback }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal("matchMedia", () => ({ matches: true })) // no flights
})

const everything = { x: 0, y: 0, ...SIZE }
const transform = () => screen.getByTestId("surface").style.transform

describe("useCamera", () => {
  it("moves the surface without rendering, and at once for who wants no movement", () => {
    render(<Stage />)
    act(() => camera.flyTo(everything))
    expect(transform()).toBe("translate(0px, 0px) scale(0.5)")
    expect(events.onRest).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId("surface").style.willChange).toBe("")
    expect(renders).toBe(1)
  })

  it("flies there for everyone else", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    render(<Stage />)
    act(() => camera.flyTo({ x: 0, y: 0, width: 200, height: 100 }, { duration: 60 }))
    expect(events.onRest).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(transform()).toBe("translate(0px, 0px) scale(5)"))
    expect(events.onMove.mock.calls.length).toBeGreaterThan(1)
    expect(events.onTakeOver).not.toHaveBeenCalled()
  })

  it("keeps what it was sent to in view when the window changes", () => {
    render(<Stage />)
    act(() => camera.flyTo(everything))
    width = 500
    act(() => resized())
    expect(transform()).toBe("translate(0px, 125px) scale(0.25)")
  })

  it("stays where a person put it when the window changes", async () => {
    render(<Stage />)
    act(() => camera.flyTo(everything))
    fireEvent.wheel(screen.getByTestId("stage"), { deltaY: -200, clientX: 500, clientY: 250 })
    expect(events.onTakeOver).toHaveBeenCalledTimes(1)
    const put = transform()
    expect(put).not.toBe("translate(0px, 0px) scale(0.5)")
    width = 900
    act(() => resized())
    expect(transform()).toBe(put)
    await vi.waitFor(() => expect(events.onRest).toHaveBeenCalledTimes(2))
  })

  it("goes neither closer nor further than makes sense", () => {
    render(<Stage />)
    act(() => camera.flyTo(everything))
    act(() => camera.zoomBy(1000))
    expect(camera.current()?.k).toBe(16)
    act(() => camera.zoomBy(0.00001))
    expect(camera.current()?.k).toBeCloseTo(0.35)
  })

  it("lets go of the stage when it is gone", () => {
    const { unmount } = render(<Stage />)
    const stage = screen.getByTestId("stage")
    unmount()
    fireEvent.wheel(stage, { deltaY: -200 })
    expect(events.onTakeOver).not.toHaveBeenCalled()
  })
})
