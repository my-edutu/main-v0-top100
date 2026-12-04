import type { createAdminClient } from '@/lib/supabase/server'
import { getDiscoverySummary } from '@/lib/awardee-discovery'

type Database = ReturnType<typeof createAdminClient>
type DatedRecord = { id: string; created_at: string | null }
type Awardee = DatedRecord & { name: string; year: number | null; country: string | null; featured: boolean | null }
type Post = DatedRecord & { title: string; status: string | null }
type Event = DatedRecord & { title: string; start_at: string | null }
type Page<T> = { data: T[] | null; count: number | null; error: unknown }
const pageSize = 500
const weekMs = 7 * 24 * 60 * 60 * 1000
const eventMonth = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', month: '2-digit', year: 'numeric' })

async function readRows<T>(read: (start: number, end: number, first: boolean) => PromiseLike<Page<T>>) {
  const rows: T[] = []
  let total: number | null = null
  do {
    const first = rows.length === 0
    const { data, count, error } = await read(rows.length, rows.length + pageSize - 1, first)
    if (error || !data) throw error ?? new Error('Missing reporting rows')
    if (first) total = count
    if (!data.length) break
    rows.push(...data)
  } while (total === null || rows.length < total)
  return rows
}

async function exactCount(query: PromiseLike<{ error: unknown; count: number | null }>) {
  const { error, count } = await query
  if (error || count === null) throw error ?? new Error('Missing reporting count')
  return count
}

async function source<T>(name: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch (error) {
    console.error('[admin insights] Could not read ' + name, error)
    return null
  }
}

function groupedCounts(values: string[]) {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return Array.from(counts).sort(([a], [b]) => a.localeCompare(b))
}

export async function loadPlatformInsights(db: Database, now = new Date()) {
  const weekAgo = new Date(now.getTime() - weekMs)
  const [awardees, posts, events, videos, accounts] = await Promise.all([
    source('awardees', () => readRows<Awardee>((start, end, first) => db.from('awardees')
      .select('id,name,year,country,featured,created_at', first ? { count: 'exact' } : {})
      .order('id').range(start, end))),
    source('posts', () => readRows<Post>((start, end, first) => db.from('posts')
      .select('id,title,status,created_at', first ? { count: 'exact' } : {})
      .order('id').range(start, end))),
    source('events', () => readRows<Event>((start, end, first) => db.from('events')
      .select('id,title,start_at,created_at', first ? { count: 'exact' } : {})
      .order('id').range(start, end))),
    source('channel', async () => {
      const countVideos = () => db.from('youtube_videos').select('id', { count: 'exact', head: true })
      const [total, recent] = await Promise.all([
        exactCount(countVideos()),
        exactCount(countVideos().gte('created_at', weekAgo.toISOString()).lte('created_at', now.toISOString())),
      ])
      return { total, recent }
    }),
    source('accounts', () => exactCount(db.from('profiles').select('id', { count: 'exact', head: true }))),
  ])

  const countries = getDiscoverySummary(awardees ?? []).countries
  const statuses = groupedCounts((posts ?? []).map(row => row.status || 'unspecified'))
  const months: Record<string, number[]> = {}
  let upcoming = 0
  for (const row of events ?? []) {
    const start = Date.parse(row.start_at ?? '')
    if (!Number.isFinite(start)) continue
    if (start > now.getTime()) upcoming++
    const [month, year] = eventMonth.format(start).split('/')
    const counts = months[year] ??= Array<number>(12).fill(0)
    counts[Number(month) - 1]++
  }

  const recentActivity = [
    ...(awardees ?? []).map(row => ({ type: 'Awardee', id: row.id, title: row.name, date: row.created_at })),
    ...(posts ?? []).map(row => ({ type: 'Post', id: row.id, title: row.title, date: row.created_at })),
    ...(events ?? []).map(row => ({ type: 'Event', id: row.id, title: row.title, date: row.created_at })),
  ].flatMap(item => item.date && Number.isFinite(Date.parse(item.date)) ? [{ ...item, date: item.date }] : [])
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id)).slice(0, 6)

  return {
    checkedAt: now.toISOString(),
    awardees: awardees && {
      total: awardees.length, featured: awardees.filter(row => row.featured).length,
      recent: awardees.filter(row => {
        const created = Date.parse(row.created_at ?? '')
        return created >= weekAgo.getTime() && created <= now.getTime()
      }).length,
      countryCount: countries.length, countries: countries.slice(0, 8),
      cohorts: groupedCounts(awardees.map(row => String(row.year ?? 'Unspecified'))),
    },
    posts: posts && {
      total: posts.length, published: posts.filter(row => row.status === 'published').length,
      drafts: posts.filter(row => row.status === 'draft').length, statuses,
    },
    events: events && { total: events.length, upcoming, months, currentYear: eventMonth.format(now).split('/')[1] },
    videos, accounts, recentActivity,
  }
}

export type PlatformInsights = Awaited<ReturnType<typeof loadPlatformInsights>>
