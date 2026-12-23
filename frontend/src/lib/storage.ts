/** What this browser saved under `key`. `blocked` is the answer when it won't let the site look. */
export function readSaved(key: string, blocked: string | null = null): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return blocked
  }
}

/** Saves `value`, or forgets it when it is empty. Without storage it lasts until a reload. */
export function save(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // storage off: nothing to remember it in
  }
}
