export const pendingProject100Read = { data: null, error: '', loading: true }

type ReadSnapshot = { data: unknown; error: string; loading: boolean }
type ReadEntry = { snapshot: ReadSnapshot; freshUntil: number; request?: Promise<void> }

export function createProject100ReadCache(
  fetchData: (url: string) => Promise<unknown>,
  { now = Date.now, freshMs = 20_000 } = {},
) {
  const entries = new Map<string, ReadEntry>()
  const subscribers = new Set<() => void>()
  const notify = () => subscribers.forEach(subscriber => subscriber())

  return {
    getSnapshot: (url: string) => entries.get(url)?.snapshot ?? pendingProject100Read,
    subscribe(listener: () => void) {
      subscribers.add(listener)
      return () => { subscribers.delete(listener) }
    },
    load(url: string, refresh = false) {
      const previous = entries.get(url)
      if (!refresh && previous?.request) return previous.request
      if (!refresh && previous && previous.freshUntil > now()) return Promise.resolve()

      const entry: ReadEntry = {
        snapshot: { data: previous?.snapshot.data ?? null, error: '', loading: true },
        freshUntil: 0,
      }
      const finish = (data: unknown, error: string) => {
        // A write or a newer read may have replaced this entry while it was in flight.
        if (entries.get(url) !== entry) return
        entry.request = undefined
        entry.freshUntil = error ? 0 : now() + freshMs
        entry.snapshot = { data, error, loading: false }
        notify()
      }
      entry.request = Promise.resolve().then(() => fetchData(url)).then(
        data => finish(data, ''),
        (cause: unknown) => finish(null, cause instanceof Error ? cause.message : 'Project100 could not load.'),
      )
      entries.set(url, entry)
      notify()
      return entry.request
    },
    invalidate(matches: (url: string) => boolean) {
      for (const url of entries.keys()) {
        if (matches(url)) entries.delete(url)
      }
      notify()
    },
  }
}
