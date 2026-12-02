import { describe, expect, it, vi } from 'vitest'
import { createProject100ReadCache } from '@/lib/project100/impact/read-cache'

const base = '/api/member/project100/impact'
const group = `${base}?group=lagos`
const report = `${group}&report=1`

describe('Project100 navigation reads', () => {
  it('shares simultaneous requests and reuses the snapshot on the next tab', async () => {
    const data = { groups: ['Lagos'] }
    const fetchView = vi.fn().mockResolvedValue(data)
    const cache = createProject100ReadCache(fetchView)

    await Promise.all([cache.load(group), cache.load(group)])
    await cache.load(group)
    expect(cache.getSnapshot(group).data).toBe(data)
    expect(fetchView).toHaveBeenCalledTimes(1)
  })

  it('refreshes after expiry and keeps report data separate', async () => {
    let now = 0
    const fetchView = vi.fn().mockResolvedValue({ groups: [] })
    const cache = createProject100ReadCache(fetchView, { now: () => now, freshMs: 20 })

    await cache.load(group)
    await cache.load(report)
    now = 21
    await cache.load(group)
    expect(fetchView.mock.calls).toEqual([[group], [report], [group]])
  })

  it('does not let a request started before a mutation overwrite fresh data', async () => {
    let resolveOld!: (data: unknown) => void
    const old = new Promise(resolve => { resolveOld = resolve })
    const fresh = { groups: ['updated'] }
    const fetchView = vi.fn().mockReturnValueOnce(old).mockResolvedValue(fresh)
    const cache = createProject100ReadCache(fetchView)

    const pending = cache.load(group)
    cache.invalidate(url => url === group)
    await cache.load(group)
    resolveOld({ groups: ['outdated'] })
    await pending
    expect(cache.getSnapshot(group).data).toBe(fresh)
  })

  it('invalidates group, overview and report after writes while preserving unrelated reads', async () => {
    const community = `${base}/community?group=lagos`
    const cache = createProject100ReadCache(vi.fn().mockResolvedValue({ ok: true }))

    await Promise.all([cache.load(group), cache.load(base), cache.load(report), cache.load(community)])
    cache.invalidate(url => url !== group && (url === base || url.startsWith(`${base}?`)))
    expect(cache.getSnapshot(group).data).toEqual({ ok: true })
    expect(cache.getSnapshot(base).data).toBeNull()
    expect(cache.getSnapshot(report).data).toBeNull()
    expect(cache.getSnapshot(community).data).toEqual({ ok: true })
  })

  it('evicts the previous result on a failed refresh and permits retry', async () => {
    const fetchView = vi.fn().mockResolvedValueOnce({ ok: true })
      .mockRejectedValueOnce(new Error('Access denied')).mockResolvedValueOnce({ ok: true })
    const cache = createProject100ReadCache(fetchView)

    await cache.load(group)
    await cache.load(group, true)
    expect(cache.getSnapshot(group)).toMatchObject({ data: null, error: 'Access denied', loading: false })
    await cache.load(group)
    expect(cache.getSnapshot(group)).toMatchObject({ data: { ok: true }, error: '', loading: false })
  })
})
