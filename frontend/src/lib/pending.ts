/**
 * Tracks requests that are still waiting for the API, so the app can say when the server is
 * slow to answer. On the free hosting plan the API sleeps after 15 idle minutes, and the first
 * request then takes up to a minute while it wakes up.
 */
type Listener = () => void

export function createPendingTracker(slowAfterMs: number, now: () => number = Date.now) {
  const started = new Map<number, number>()
  const listeners = new Set<Listener>()
  let nextId = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const notify = () => listeners.forEach((l) => l())

  /** True while any request has been waiting longer than slowAfterMs. */
  const isSlow = () => [...started.values()].some((t) => now() - t >= slowAfterMs)

  return {
    start(): number {
      const id = nextId++
      started.set(id, now())
      // Check again once this request could count as slow.
      clearTimeout(timer)
      timer = setTimeout(notify, slowAfterMs)
      return id
    },
    finish(id: number) {
      started.delete(id)
      notify()
    },
    isSlow,
    subscribe(listener: Listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** The app's tracker: a request counts as slow after 4 seconds. */
export const pendingRequests = createPendingTracker(4000)
