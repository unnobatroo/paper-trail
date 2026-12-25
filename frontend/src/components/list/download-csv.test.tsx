import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"

import { DownloadCsv } from "@/components/list/download-csv"
import { download, promisesCsv } from "@/lib/reuse"

vi.mock("@/lib/reuse", () => ({ promisesCsv: vi.fn(), download: vi.fn() }))

it("says when the table couldn't be made, until it could", async () => {
  vi.mocked(promisesCsv).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce("table")
  render(<DownloadCsv promises={[]} topics={[]} />)
  const button = screen.getByRole("button", { name: "Download CSV" })

  await userEvent.click(button)
  expect(await screen.findByRole("alert")).toHaveTextContent("didn’t download")
  expect(download).not.toHaveBeenCalled()

  await userEvent.click(button)
  await waitFor(() => expect(download).toHaveBeenCalledWith("paper-trail.csv", "table", "text/csv"))
  expect(screen.queryByRole("alert")).toBeNull()
})
