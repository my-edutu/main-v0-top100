'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nigeriaStates } from '@/lib/awards/locations'
import { formatNaira } from '@/lib/awards/money'
import { nipostEstimate, type PostalParcel, type PostalEstimate } from '@/lib/courier/nipost'
import { deliveryCountry } from '@/lib/awards/delivery-preview'
import { DeliveryCountry } from './delivery-country'
import type { Assistance } from '@/lib/awards/delivery/assistance'
import type { DeliveryQuoteDraft } from './delivery-cost-checker'

const endpoint = '/api/member/award/delivery-assistance'
function Postage({ estimate }: { estimate: PostalEstimate }) {
  return <div className="space-y-1 rounded-lg bg-stone-50 p-3 text-sm">
    <p className="font-semibold">{formatNaira(estimate.postageMinor)} estimated postage from Lagos to {estimate.destination}</p>
    <p>For a {estimate.weightKg} kg award parcel. The dispatch team will confirm packing, local delivery and the full price.</p>
    <a className="inline-block underline" href={estimate.tariffUrl} target="_blank" rel="noreferrer">NIPOST parcel tariff</a>
  </div>
}
export function DeliveryAssistance({ draft, recipientName, phone, onBack, nipost = false, pilotOnly = false }: {
  draft: DeliveryQuoteDraft; recipientName?: string; phone?: string; onBack: () => void; nipost?: boolean; pilotOnly?: boolean
}) {
  const [saved, setSaved] = useState<Assistance | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [country, setCountry] = useState(draft.country || 'Nigeria')
  const [region, setRegion] = useState(draft.state)
  const [parcel, setParcel] = useState<PostalParcel | null>(null)
  const code = deliveryCountry(country)?.code ?? ''
  const useDraftAddress = !nipost || code === (draft.countryCode || deliveryCountry(draft.country)?.code)
  const estimate = nipost ? nipostEstimate(parcel, code, region) : null
  const load = useCallback(async (body?: object) => {
    setError('')
    setBusy(true)
    try {
      const response = await fetch(endpoint, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      const result = await response.json()
      if (response.ok && result.deliveryId) {
        window.location.assign('/dashboard/me/award/delivery')
        return
      }
      if (!response.ok || !('request' in result)) throw new Error(result.message || 'Your request could not be loaded.')
      if ('postalParcel' in result) setParcel(result.postalParcel)
      setSaved(pilotOnly && !result.request?.recipient?.postalPilot ? null : result.request)
    } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.') }
    finally { setBusy(false) }
  }, [pilotOnly])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    fields.delete('country')
    void load({ action: 'request', recipient: { ...Object.fromEntries(fields), ...(nipost ? { carrier: 'nipost', countryCode: code } : {}) } })
  }
  return <section className="max-w-xl space-y-4 py-2">
    <button type="button" className="min-h-11 text-sm underline" onClick={onBack}>Back to delivery options</button>
    <h2 className="text-xl font-semibold">{nipost ? 'NIPOST award delivery' : 'Arrange delivery with Top100'}</h2>
    {saved && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm">
      <p className="font-medium">{{ requested: 'The dispatch team is checking your route.', offered: 'Your delivery offer is ready.', accepted: saved.recipient.carrier === 'nipost' ? 'You accepted the postal route and price. Your delivery quote is ready for checkout.' : 'You accepted this route. The dispatch team will contact you to arrange the handoff.', closed: 'This request is closed.' }[saved.status]}</p>
      <p>{saved.recipient.carrier === 'nipost' ? 'NIPOST' : 'Local courier'} · {saved.recipient.recipientName} · {saved.recipient.phone}</p>
      <p>{[saved.recipient.address, saved.recipient.city, saved.recipient.state, saved.recipient.country].filter(Boolean).join(', ')}</p>
      {saved.recipient.postalPilot && saved.status === 'requested' && <div>
        <p>{saved.recipient.postalPilot.service} estimate including VAT · {formatNaira(saved.recipient.postalPilot.estimatedTotalMinor)}</p>
        <p>Top100 will publish the payable price after confirming postage, fees and handoff with NIPOST.</p>
        {saved.recipient.postalPilot.addressNote && <p>{saved.recipient.postalPilot.addressNote}</p>}
      </div>}
      {saved.status === 'requested' && saved.recipient.estimate && <Postage estimate={saved.recipient.estimate} />}
      {saved.status === 'closed' && saved.recipient.postalPilot && <a className="font-medium underline" href="/dashboard/me/award/delivery">View delivery and tracking</a>}
      <p className="break-all">Reference {saved.id}</p>
      {saved.route_description && <p>{saved.route_description} · {formatNaira(saved.amount_minor!)}</p>}
      {saved.status === 'offered' && <Button disabled={busy} onClick={() => void load({ action: 'accept', id: saved.id, updated_at: saved.updated_at })}>Accept route and price</Button>}
      {saved.status === 'accepted' && saved.recipient.carrier === 'nipost' &&
        <Button disabled={busy} onClick={() => void load({ action: 'postal_quote', id: saved.id, updated_at: saved.updated_at })}>Continue to confirmed delivery quote</Button>}
      {!pilotOnly && ['requested','offered'].includes(saved.status) && <Button variant="outline" disabled={busy} onClick={() => void load({ action: 'withdraw', id: saved.id, updated_at: saved.updated_at })}>Withdraw request</Button>}
    </div>}
    {pilotOnly && saved === null && <p>There is no NIPOST pilot request for this account.</p>}
    {!pilotOnly && saved !== undefined && (!saved || saved.status === 'closed') && <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-3">
        {nipost ? <>
          <DeliveryCountry value={country} onChange={value => { setCountry(value); setRegion('') }} />
          <p className="text-sm">Choose your destination for a postage estimate. Submit the address for a confirmed NIPOST offer.</p>
        </> : <p className="text-sm">The dispatch team will check local couriers or collection points. Review the route and full price here before agreeing.</p>}
        <label className="block">Recipient name<Input name="recipientName" required minLength={2} maxLength={150} defaultValue={recipientName} autoComplete="shipping name" /></label>
        <label className="block">Phone<Input name="phone" type="tel" required maxLength={40} defaultValue={phone} autoComplete="shipping tel" /></label>
        {!nipost || code === 'NG' ? <label className="block">State or FCT<select name="state" required value={region} onChange={event => setRegion(event.target.value)} className="block min-h-11 w-full rounded-lg border px-3"><option value="">Choose your state</option>{nigeriaStates.map(state => <option key={state.code}>{state.name}</option>)}</select></label>
          : <label className="block">State or region (optional)<Input name="state" value={region} maxLength={100} onChange={event => setRegion(event.target.value)} /></label>}
        {nipost && (estimate ? <Postage estimate={estimate} /> : (code === 'NG' ? !!region : !!code) && <p className="text-sm">The dispatch team will request a counter price for this route.</p>)}
        <div key={code} className="space-y-3">
          <label className="block">Town or community<Input name="city" required minLength={2} maxLength={100} defaultValue={useDraftAddress ? draft.city : ''} /></label>
          <label className="block">Street address and landmark<Input name="address" required minLength={4} maxLength={402} defaultValue={useDraftAddress ? [draft.addressLine1, draft.addressLine2].filter(Boolean).join(', ') : ''} /></label>
          <label className="block">Postal code (optional)<Input name="postalCode" maxLength={32} defaultValue={useDraftAddress ? draft.postalCode : ''} /></label>
        </div>
        <label className="block">Preferred delivery<select name="preference" defaultValue={draft.deliveryMode} className="block min-h-11 w-full rounded-lg border px-3"><option value="home">Doorstep</option><option value="service_centre">Collection point</option></select></label>
        <Button type="submit">{nipost ? 'Request a confirmed NIPOST quote' : 'Send delivery request'}</Button>
      </fieldset>
    </form>}
    {busy && <p role="status">Checking your request…</p>}
    {error && <p role="alert">{error}</p>}
    {(error || (saved && saved.status !== 'closed')) && <Button variant="outline" disabled={busy} onClick={() => void load()}>Refresh request</Button>}
  </section>
}
