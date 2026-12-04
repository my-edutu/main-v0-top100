'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import PageHeader from '../components/PageHeader'
import { Button } from '@/components/ui/button'
import { deliveryDestinationLabel, formatDeliveryAmount } from '@/lib/awards/delivery/member-ui'
import type { DeliveryOrderView } from '@/lib/awards/delivery/types'

type Queue = { deliveries: DeliveryOrderView[]; total: number; pageSize: number }
const endpoint = '/api/admin/award-deliveries'

export default function AwardDeliveryBookingQueue() {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [queue, setQueue] = useState<Queue | null>(null)
  const [error, setError] = useState('')
  const [booking, setBooking] = useState(false)

  function refresh() {
    setQueue(null)
    setError('')
    setRevision(value => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(endpoint + '?queue=unstarted&page=' + page, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error('Could not load the booking queue.')
        const result: Queue = await response.json()
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
        if (page > lastPage) setPage(lastPage)
        else setQueue(result)
      } catch {
        if (!controller.signal.aborted) setError('Could not load the booking queue. Refresh to try again.')
      }
    }
    void load()
    return () => controller.abort()
  }, [page, revision])

  async function book(delivery: DeliveryOrderView) {
    if (!window.confirm('Is the parcel packed and ready, with no existing courier booking? Confirm to purchase the quoted courier service.')) return
    setBooking(true)
    setError('')
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deliveryId: delivery.id, readyForCollection: true }) })
      const result = await response.json()
      if (!response.ok || result.status !== 'dispatched') throw new Error('Check delivery history for the booking outcome before trying again.')
      refresh()
    } catch {
      setQueue(null)
      setError('Check delivery history for the booking outcome, then refresh this queue.')
    } finally { setBooking(false) }
  }

  return <div className="space-y-4">
    <PageHeader title="Award deliveries" description="Paid deliveries waiting for their first courier booking."
      actions={<Button variant="outline" onClick={refresh} disabled={booking}>Refresh</Button>} />
    <nav aria-label="Delivery records" className="flex flex-wrap gap-x-5 gap-y-2 text-sm underline">
      <Link href="/admin/award-deliveries/assistance">Assisted delivery requests</Link>
      <Link href="/admin/award-deliveries/history">Delivery history and pickup follow-ups</Link>
    </nav>
    {error && <p role="alert" className="admin-panel p-4 text-sm">{error}</p>}
    {queue ? <section className="space-y-3">
      <h2 className="text-lg font-semibold">Awaiting booking ({queue.total})</h2>
      {queue.total === 0 && <p className="admin-panel p-4 text-sm">All paid deliveries have been booked or sent for review.</p>}
      {queue.deliveries.map(delivery => <article key={delivery.id} className="admin-panel space-y-2 p-4">
        <h3 className="font-semibold">{delivery.recipientName}</h3>
        <p className="text-sm">{delivery.deliveryMode === 'service_centre' ? 'Service centre pickup' : 'Home delivery'} · {deliveryDestinationLabel(delivery)}</p>
        <p className="text-sm">Delivery fee paid · {formatDeliveryAmount(delivery.amountMinor, delivery.currency)}</p>
        <Button onClick={() => void book(delivery)} disabled={booking}>Book {delivery.courierName || 'GIG'} pickup</Button>
      </article>)}
      {queue.total > queue.pageSize && <div className="flex items-center gap-3">
        <Button variant="outline" disabled={page === 1 || booking} onClick={() => { setQueue(null); setPage(page - 1) }}>Previous</Button>
        <span className="text-sm">Page {page} of {Math.ceil(queue.total / queue.pageSize)}</span>
        <Button variant="outline" disabled={page * queue.pageSize >= queue.total || booking} onClick={() => { setQueue(null); setPage(page + 1) }}>Next</Button>
      </div>}
    </section> : !error && <p role="status" className="text-sm">Loading deliveries…</p>}
  </div>
}
