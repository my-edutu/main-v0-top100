'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Calendar, FileText, RefreshCw, Users, Youtube } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePlatformInsights } from '@/hooks/use-platform-insights'
import type { PlatformInsights } from '@/lib/admin/platform-insights'
import { cn } from '@/lib/utils'
import PageHeader from '../components/PageHeader'
import AnalyticsLoading from './loading'

const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const numbers = new Intl.NumberFormat('en-GB')
const dateLabel = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Africa/Lagos' })

function CountList({ items, empty }: { items?: [string, number][]; empty: string }) {
  if (!items?.length) return <p className="py-4 text-sm text-zinc-600">{items ? empty : 'Data unavailable.'}</p>
  const max = Math.max(...items.map(([, count]) => count), 1)
  return (
    <dl className="space-y-3">
      {items.map(([label, count]) => (
        <div key={label} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1">
          <dt className="break-words text-sm text-zinc-700">{label}</dt>
          <dd className="text-sm font-medium tabular-nums">{numbers.format(count)}</dd>
          <div aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div className="h-full rounded-full bg-amber-500" style={{ width: (count / max * 100) + '%' }} />
          </div>
        </div>
      ))}
    </dl>
  )
}

function EventCalendar({ events }: { events: PlatformInsights['events'] }) {
  const [preferredYear, setPreferredYear] = useState('')
  const years = events ? [...new Set([events.currentYear, ...Object.keys(events.months)])].sort().reverse() : []
  const year = years.includes(preferredYear) ? preferredYear : events?.currentYear
  const counts = year && events ? events.months[year] : undefined
  return (
    <section className="admin-panel min-w-0 p-5 sm:p-6" aria-labelledby="events-month-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="events-month-title" className="text-lg font-semibold">Events by month</h2>
          <p className="mt-1 text-sm text-zinc-600">Scheduled starts in Lagos time.</p>
        </div>
        {events && <label className="inline-flex items-center gap-2 text-sm text-zinc-600">
          Year
          <select value={year} onChange={event => setPreferredYear(event.target.value)}
            className="min-h-11 rounded-lg border border-stone-300 bg-white px-2 text-zinc-900">
            {years.map(option => <option key={option}>{option}</option>)}
          </select>
        </label>}
      </div>
      {counts ? (
        <dl className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {monthLabels.map((month, index) => (
            <div key={month} className={cn('rounded-lg border px-3 py-2',
              counts[index] ? 'border-amber-200 bg-amber-50' : 'border-stone-200')}>
              <dt className="text-xs text-zinc-600">{month}</dt>
              <dd className="mt-1 text-lg font-medium tabular-nums">{numbers.format(counts[index])}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="py-4 text-sm text-zinc-600">{events ? 'No events scheduled in ' + year + '.' : 'Event data unavailable.'}</p>}
    </section>
  )
}

export default function AnalyticsDashboard() {
  const { data, loading, error, refresh } = usePlatformInsights()
  if (loading && !data && !error) return <AnalyticsLoading />
  const metrics = [
    { label: 'Awardees', value: data?.awardees, detail: data?.awardees && numbers.format(data.awardees.featured) + ' featured', icon: Users, href: '/admin/awardees' },
    { label: 'Editorial posts', value: data?.posts, detail: data?.posts && numbers.format(data.posts.published) + ' published', icon: FileText, href: '/admin/blog' },
    { label: 'Events', value: data?.events, detail: data?.events && numbers.format(data.events.upcoming) + ' upcoming', icon: Calendar, href: '/admin/events' },
    { label: 'Channel videos', value: data?.videos, detail: data?.videos && numbers.format(data.videos.recent) + ' added this week', icon: Youtube, href: '/admin/youtube' },
  ]
  const missing = metrics.filter(metric => !metric.value).map(metric => metric.label)
  const partialActivity = !data?.awardees || !data.posts || !data.events
  return (
    <div className="space-y-5 pb-4">
      <PageHeader title="Platform insights" description="Awardee, editorial, event and channel activity."
        actions={<Button variant="outline" onClick={() => void refresh()} disabled={loading}
          className="border-stone-300 bg-white text-zinc-800 hover:bg-stone-50 hover:text-zinc-950">
          <RefreshCw className={cn('size-4', loading && 'animate-spin')} aria-hidden="true" />{loading ? 'Refreshing…' : 'Refresh'}
        </Button>} />
      {error || missing.length ? <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        {error ? (data ? 'Refresh failed. Showing the previous figures.' : 'Platform insights are unavailable. Use Refresh to try again.')
          : 'Data unavailable for ' + missing.join(', ') + '.'}
      </p> : null}
      {data && <p className="text-sm text-zinc-600">Last checked <time dateTime={data.checkedAt}>
        {new Date(data.checkedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
      </time></p>}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map(({ label, value, detail, icon: Icon, href }) => (
          <Link key={href} href={href} className="admin-panel group min-w-0 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5">
            <div className="flex items-center justify-between text-zinc-500">
              <Icon className="size-5" aria-hidden="true" /><ArrowUpRight className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-4 text-sm font-medium text-zinc-700">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-950 sm:text-3xl">{value ? numbers.format(value.total) : '—'}</p>
            <p className="mt-1 text-xs text-zinc-600">{detail ?? 'Unavailable'}</p>
          </Link>
        ))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="admin-panel min-w-0 p-5 sm:p-6" aria-labelledby="countries-title">
          <h2 id="countries-title" className="text-lg font-semibold">Awardees by country</h2>
          <p className="mb-5 mt-1 text-sm text-zinc-600">The eight most represented countries.</p>
          <CountList items={data?.awardees?.countries.map(row => [row.name, row.count])} empty="No countries recorded." />
        </section>
        <EventCalendar events={data?.events ?? null} />
        <section className="admin-panel min-w-0 p-5 sm:p-6" aria-labelledby="posts-status-title">
          <h2 id="posts-status-title" className="mb-5 text-lg font-semibold">Posts by status</h2>
          <CountList items={data?.posts?.statuses.map(([label, count]) => [label.charAt(0).toUpperCase() + label.slice(1), count])}
            empty="No editorial posts yet." />
        </section>
        <section className="admin-panel min-w-0 p-5 sm:p-6" aria-labelledby="activity-title">
          <h2 id="activity-title" className="text-lg font-semibold">Recent activity</h2>
          <p className="mt-1 text-sm text-zinc-600">{partialActivity ? 'Recent additions from available sources.' : 'The latest awardees, posts and events added.'}</p>
          {data?.recentActivity.length ? <ul className="mt-3 divide-y divide-stone-200">
            {data.recentActivity.map(item => (
              <li key={item.type + item.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-36"><p className="break-words text-sm font-medium">{item.title}</p><p className="text-xs text-zinc-600">{item.type}</p></div>
                <time className="text-xs text-zinc-600" dateTime={item.date}>{dateLabel.format(new Date(item.date))}</time>
              </li>
            ))}
          </ul> : <p className="py-4 text-sm text-zinc-600">{partialActivity ? 'Recent activity unavailable.' : 'No recent activity.'}</p>}
        </section>
      </div>
    </div>
  )
}
