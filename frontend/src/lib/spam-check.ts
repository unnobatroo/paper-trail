/** The spam check before a reader's message: a small puzzle for the browser (ALTCHA), from our own server. Loaded only when something is sent. */

import { solveChallengeWorkers, type Challenge } from "altcha/lib"
import Solver from "altcha/workers/pbkdf2?worker"

/** The solved puzzle, as the API takes it. */
export async function solve(challenge: Challenge): Promise<string> {
  const solution = await solveChallengeWorkers({ challenge, concurrency: Math.min(navigator.hardwareConcurrency || 2, 4), createWorker: () => new Solver() })
  if (!solution) throw new Error("the spam check took too long")
  return btoa(JSON.stringify({ challenge, solution }))
}
