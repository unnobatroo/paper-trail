/** Where the browser keeps nothing, what was saved lasts until a reload. */
const unkept = new Map<string, string>()

/** What this browser saved under `key`. `blocked` is the answer when it won't let the site look. */
export function readSaved(key: string, blocked: string | null = null): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return unkept.get(key) ?? blocked
  }
}

/** Saves `value`, or forgets it when it is empty. */
export function save(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    unkept.set(key, value)
  }
}
