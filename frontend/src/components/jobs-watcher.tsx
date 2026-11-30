import { useEffect, useState } from "react"
import { useMutationState, useQueries, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { api, unwrap, type Job } from "@/api/client"
import { START_JOB, useActiveJobs } from "@/api/hooks"

type Result = { links?: number; candidates?: number; warnings?: string[] }

const finished = (job?: Job) => job?.status === "done" || job?.status === "failed"

/** What to tell the reviewer when a job of each kind ends. */
function report(job: Job) {
  const result = (job.result ?? {}) as Result
  if (job.kind === "find_evidence") {
    if (job.status === "failed") toast.error(`Search failed: ${job.error ?? "unknown error"}`)
    else toast.success(result.links ? `Search done: ${result.links} possible matches.` : "Search done: nothing useful on the official sites.")
  } else {
    if (job.status === "failed") toast.error(`Ingest failed: ${job.error ?? "unknown error"}`)
    else toast.success("Strategy read. Review the commitments it produced.")
  }
  result.warnings?.forEach((w) => toast.warning(w))
}

/**
 * Turns finished background jobs into notifications and refreshes the workspace. Renders nothing.
 *
 * It follows every job it knows of until that job ends: the ones started here (even one that is
 * over before the next poll of the running jobs) and the ones seen running (started in another
 * tab, or before a reload). Each finished job is reported once.
 */
export function JobsWatcher() {
  const qc = useQueryClient()
  const started = useMutationState({ filters: { mutationKey: START_JOB, status: "success" }, select: (m) => (m.state.data as Job).id })
  const running = [...(useActiveJobs("find_evidence").data ?? []), ...(useActiveJobs("ingest").data ?? [])].map((j) => j.id)
  const [reported, setReported] = useState<ReadonlySet<string>>(new Set())
  const followed = [...new Set([...started, ...running])].filter((id) => !reported.has(id))

  const jobs = useQueries({
    queries: followed.map((id) => ({
      queryKey: ["job", id],
      queryFn: async () => unwrap(await api.GET("/api/jobs/{job_id}", { params: { path: { job_id: id } } })),
      refetchInterval: (q: { state: { data?: Job } }) => (finished(q.state.data) ? false : 1500),
    })),
  })

  const ended = jobs.map((q) => q.data).filter((job): job is Job => finished(job) && !reported.has(job!.id))
  useEffect(() => {
    if (!ended.length) return
    ended.forEach(report)
    setReported((r) => new Set([...r, ...ended.map((job) => job.id)]))
    void qc.invalidateQueries({ queryKey: ["workspace"] })
  }, [ended, qc])

  return null
}
