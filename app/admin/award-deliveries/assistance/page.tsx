'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatNaira } from '@/lib/awards/money'
import { assistanceNames, type Assistance } from '@/lib/awards/delivery/assistance'
import { INTERNATIONAL_DELIVERY_SERVICE_CHARGE_MINOR, suggestedInternationalCarrierCost, internationalDeliveryPayableAmount } from '@/lib/awards/delivery/international-rates'

const endpoint = '/api/admin/delivery-assistance'
export default function AssistedDeliveryQueue() {
  const [rows, setRows] = useState<Assistance[]>([])
  const [page, setPage] = useState(0)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [internationalRates, setInternationalRates] = useState<Record<string, string>>({})
  const load = useCallback(async (body?: object) => {
    setBusy(true)
    setError('')
    try {
      if (body) {
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        if (!response.ok) throw new Error((await response.json()).message || 'Could not update this request.')
      }
      const response = await fetch(endpoint + '?page=' + page, { cache: 'no-store' })
      if (!response.ok) throw new Error('Could not load delivery requests.')
      setRows((await response.json()).requests)
    } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.') }
    finally { setBusy(false) }
  }, [page])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
  function offer(event: FormEvent<HTMLFormElement>, row: Assistance) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const carrierMinor = Math.round(Number(form.get('naira')) * 100)
    const isInternationalCounter = row.recipient.country && (row.recipient.carrier === 'gig_counter' || row.recipient.carrier === 'fedex_counter')
    void load({ action: 'offer', id: row.id, updated_at: row.updated_at, route_description: form.get('route'), ...(isInternationalCounter ? { carrier_cost_minor: carrierMinor } : {}), ...(row.recipient.postalPilot ? {
      postalConfirmed: form.get('postalConfirmed') === 'on',
      postalAddress: { city: form.get('postalCity'), address: form.get('postalAddress'), postalCode: form.get('postalCode'), preference: form.get('postalPreference') },
    } : {}), amount_minor: carrierMinor })
  }
  return <section className="max-w-3xl space-y-4">
    <Link href="/admin/award-deliveries" className="underline">Back to award deliveries</Link>
    <h1 className="text-2xl font-semibold">Assisted delivery requests</h1>
    <Button disabled={busy} variant="outline" onClick={() => void load()}>Refresh</Button>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Loading…</p>}
    {!busy && !error && !rows.length && <p>No open requests on this page.</p>}
    {rows.map(row => <article key={row.id} className="space-y-2 rounded-xl border bg-white p-4">
      <h2 className="font-semibold">{row.recipient.recipientName} · {row.recipient.city}, {row.recipient.state}</h2>
      <p>{row.recipient.address} {row.recipient.postalCode} · {row.recipient.phone}</p>
      <p>Prefers {row.recipient.preference === 'home' ? 'doorstep delivery' : 'a collection point'}</p>
      {row.recipient.carrier === 'nipost' && <div className="rounded-lg bg-stone-50 p-3 text-sm">
        <p className="font-medium">NIPOST to {row.recipient.country}</p>
        {row.recipient.estimate && <p>Published postage to {row.recipient.estimate.destination} for {row.recipient.estimate.weightKg} kg is {formatNaira(row.recipient.estimate.postageMinor)}.</p>}
        {row.recipient.postalPilot && <p>{row.recipient.postalPilot.service} calculator estimate with VAT · {formatNaira(row.recipient.postalPilot.estimatedTotalMinor)}</p>}
        {row.recipient.postalPilot?.addressNote && <p className="font-medium">{row.recipient.postalPilot.addressNote}</p>}
        <p>Confirm the full address, final postage, surcharges and destination handoff before publishing.</p>
      </div>}
      {row.recipient.carrier && row.recipient.carrier !== 'nipost' && <div className="rounded-lg bg-stone-50 p-3 text-sm">
        <p className="font-medium">{assistanceNames[row.recipient.carrier]}</p>
        <p>Confirm the courier’s full price and include the exact terminal or doorstep handoff in the offer.</p>
      </div>}
      <p className="break-all text-sm">Reference {row.id}</p>
      {row.status === 'requested' ? <form onSubmit={event => offer(event, row)}><fieldset disabled={busy} className="space-y-2">
        <label className="block">Confirmed courier, route and handoff details<Input name="route" required minLength={5} maxLength={600} /></label>
        {(row.recipient.carrier === 'gig_counter' || row.recipient.carrier === 'fedex_counter') && row.recipient.country ? <>
          <label className="block">Confirmed 1 kg {assistanceNames[row.recipient.carrier]} price in naira<Input name="naira" type="number" min="0.01" max="980000" step="0.01"
            defaultValue={((suggestedInternationalCarrierCost(row.recipient.country, row.recipient.carrier) ?? 0) / 100) || undefined}
            onChange={event => setInternationalRates(current => ({ ...current, [row.id]: event.target.value }))} required /></label>
          <p className="text-sm">Top100 service charge is added to the payable amount. Awardee sees: {formatNaira(internationalDeliveryPayableAmount(Math.round(Number(internationalRates[row.id] ?? (suggestedInternationalCarrierCost(row.recipient.country, row.recipient.carrier) ?? 0) / 100) * 100)))}.</p>
        </> : <label className="block">Payable delivery amount in naira<Input name="naira" type="number" min={row.recipient.carrier === 'guo' ? 1 : 0.01} max="1000000" step="0.01" required /></label>}
        {row.recipient.postalPilot && <>
          <label className="block">Confirmed town<Input name="postalCity" defaultValue={row.recipient.city} required maxLength={100} /></label>
          <label className="block">Confirmed street address<Input name="postalAddress" defaultValue={row.recipient.address} required maxLength={402} /></label>
          <label className="block">Confirmed postal code<Input name="postalCode" defaultValue={row.recipient.postalCode} maxLength={32} /></label>
          <label className="block">Destination handoff <select name="postalPreference" defaultValue={row.recipient.preference}>
            <option value="home">Doorstep</option><option value="service_centre">Post-office collection</option>
          </select></label>
          <label className="flex gap-2 items-start text-sm"><input type="checkbox" name="postalConfirmed" required />I confirmed the address, actual packed weight and final counter price.</label>
        </>}
        <Button type="submit">Send offer to member dashboard</Button>
      </fieldset></form> : <><p>{row.route_description} · {formatNaira(row.amount_minor!)}</p>
        {row.status === 'accepted' ? row.recipient.carrier === 'nipost' ? <Link className="underline" href="/admin/award-deliveries">Record the counter receipt in paid award deliveries after posting</Link>
          : row.recipient.carrier ? <Link className="underline" href="/admin/award-deliveries">Record the {row.recipient.carrier === 'guo' ? 'GUO waybill after handoff' : 'counter receipt after posting'} in paid award deliveries</Link>
          : <><p>The member accepted. Confirm payment and handoff with them before closing.</p><Button disabled={busy} onClick={() => void load({ action: 'close', id: row.id, updated_at: row.updated_at })}>Close completed request</Button></> : <p>Offer available in the member’s checkout.</p>}
      </>}
    </article>)}
    <div className="flex gap-2"><Button disabled={busy || page === 0} onClick={() => setPage(value => value - 1)}>Previous</Button><Button disabled={busy || rows.length < 25} onClick={() => setPage(value => value + 1)}>Next</Button></div>
  </section>
}
