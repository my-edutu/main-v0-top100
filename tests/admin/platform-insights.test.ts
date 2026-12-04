import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { loadPlatformInsights } from '@/lib/admin/platform-insights'

const now = new Date('2026-12-04T09:00:00Z')
type Row = Record<string, unknown>
const records: Record<string, Row[]> = {
  awardees: [
    { id: 'a', name: 'First', country: 'Ghana', year: 2025, featured: true, created_at: '2025-01-01' },
    { id: 'b', name: 'Second', country: 'Ghana', year: 2026, featured: false, created_at: '2026-12-03' },
  ],
  events: [
    { id: 'e1', title: 'Evening event', start_at: '2026-12-31T23:30:00Z', created_at: '2026-11-02' },
    { id: 'e2', title: 'Earlier event', start_at: '2026-01-01T10:00:00Z', created_at: '2025-12-01' },
  ],
  posts: [{ id: 'p', title: 'Draft story', status: 'draft', created_at: '2026-12-02' }],
  youtube_videos: [], profiles: [],
}

function database(failingTable?: string) {
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input))
    const table = url.pathname.split('/').pop()!
    if (table === failingTable) return Response.json({ code: '42501', message: 'Denied' }, { status: 403 })
    const rows = records[table]
    const offset = Number(url.searchParams.get('offset') || 0)
    const headers = { 'Content-Range': '*/' + rows.length }
    return init?.method === 'HEAD' ? new Response(null, { headers })
      : Response.json(rows.slice(offset, offset + 1), { headers })
  })
  const db = createClient('http://127.0.0.1', 'fixture', { global: { fetch: fetcher } })
  return { db, fetcher }
}

describe('staff reporting', () => {
  it('counts every page, keeps calendar years distinct and returns only the summary', async () => {
    const { db, fetcher } = database()
    const data = await loadPlatformInsights(db, now)
    expect(data.awardees).toMatchObject({ total: 2, featured: 1, recent: 1, countryCount: 1, cohorts: [['2025', 1], ['2026', 1]] })
    expect(data.posts).toMatchObject({ total: 1, published: 0, drafts: 1 })
    expect(data.events).toMatchObject({ total: 2, upcoming: 1, currentYear: '2026' })
    expect(data.events!.months['2027'][0]).toBe(1)
    expect(data.events!.months['2026'][0]).toBe(1)
    expect(data.recentActivity.map(row => row.title).slice(0, 2)).toEqual(['Second', 'Draft story'])
    expect(data.videos).toEqual({ total: 0, recent: 0 })
    for (const [input, options] of fetcher.mock.calls) {
      const url = new URL(String(input))
      expect(url.searchParams.get('select')).not.toMatch(/\*|email|metadata|content|bio/)
      if (url.pathname.endsWith('profiles') || url.pathname.endsWith('youtube_videos')) expect(options?.method).toBe('HEAD')
    }
  })

  it('keeps counts from healthy sources when the event registry is unavailable', async () => {
    const { db } = database('events')
    const data = await loadPlatformInsights(db, now)
    expect(data.events).toBeNull()
    expect(data.posts?.total).toBe(1)
    expect(data.accounts).toBe(0)
    expect(data.recentActivity.every(row => row.type !== 'Event')).toBe(true)
  })
})
