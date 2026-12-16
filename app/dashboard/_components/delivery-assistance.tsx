'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nigeriaStates } from '@/lib/awards/locations'
import { formatNaira } from '@/lib/awards/money'
import { nipostEstimate, type PostalParcel, type PostalEstimate } from '@/lib/courier/nipost'
import { isHostedCheckoutUrl } from '@/lib/payments/bachs/payment-links'
import { deliveryCountry } from '@/lib/awards/delivery-preview'
import { DeliveryCountry } from './delivery-country'
import { assistanceNames, type Assistance, type AssistanceCarrier } from '@/lib/awards/delivery/assistance'
import type { DeliveryQuoteDraft } from './delivery-cost-checker'

const endpoint = '/api/member/award/delivery-assistance'
async function openDeliveryCheckout(deliveryId: string) {
  const response = await fetch('/api/member/award/delivery/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deliveryId }),
    cache: 'no-store',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Could not open Bachs payment. Your quote is saved on the delivery dashboard.')
  if (typeof result.checkoutUrl !== 'string' || !isHostedCheckoutUrl(result.checkoutUrl)) {
    throw new Error('Bachs did not return a valid payment link. Your quote is saved on the delivery dashboard.')
  }
  window.location.assign(result.checkoutUrl)
}
function Postage({ estimate }: { estimate: PostalEstimate }) {
  return <div className="space-y-1 rounded-lg bg-stone-50 p-3 text-sm">
    <p className="font-semibold">{formatNaira(estimate.postageMinor)} estimated postage from Lagos to {estimate.destination}</p>
    <p>For a {estimate.weightKg} kg award parcel. The dispatch team will confirm packing, local delivery and the full price.</p>
    <a className="inline-block underline" href={estimate.tariffUrl} target="_blank" rel="noreferrer">NIPOST parcel tariff</a>
  </div>
}
export function DeliveryAssistance({ draft, recipientName, phone, onBack, carrier: requestedCarrier, nipost: nipostOnly = false, pilotOnly = false }: {
  draft: DeliveryQuoteDraft; recipientName?: string; phone?: string; onBack: () => void; carrier?: AssistanceCarrier; nipost?: boolean; pilotOnly?: boolean
}) {
  const carrier = requestedCarrier ?? (nipostOnly ? 'nipost' : 'local')
  const nipost = carrier === 'nipost'
  const internationalCounterCarrier = carrier === 'gig_counter' || carrier === 'fedex_counter'
  const courierName = assistanceNames[carrier]
  const [saved, setSaved] = useState<Assistance | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const draftCountryCode = draft.countryCode || deliveryCountry(draft.country)?.code
  const useDraftAddress = nipost || (!internationalCounterCarrier && draftCountryCode === 'NG')
  const [country, setCountry] = useState(nipost || internationalCounterCarrier ? draft.country || 'Nigeria' : 'Nigeria')
  const [region, setRegion] = useState(useDraftAddress ? draft.state : '')
  const [preference, setPreference] = useState(draft.deliveryMode)
  const [nipostOnline, setNipostOnline] = useState(false)
  const [parcel, setParcel] = useState<PostalParcel | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const code = deliveryCountry(country)?.code ?? ''
  const internationalCounter = internationalCounterCarrier && code !== 'NG'
  const effectivePreference = internationalCounter ? 'home' : preference
  const matchesDraftCountry = code === draftCountryCode
  const estimate = nipost ? nipostEstimate(parcel, code, region) : null
  const canQuoteOnline = nipost && nipostOnline && code === 'NG' && preference === 'home'
  const load = useCallback(async (body?: object) => {
    setError('')
    setBusy(true)
    try {
      const response = await fetch(body ? endpoint : `${endpoint}?carrier=${carrier}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      const result = await response.json()
      if (response.ok && result.deliveryId) {
        window.location.assign('/dashboard/me/award/delivery')
        return
      }
      if (!response.ok || !('request' in result)) throw new Error(result.message || 'Your request could not be loaded.')
      if ('postalParcel' in result) setParcel(result.postalParcel)
      if ('nipostOnline' in result) setNipostOnline(result.nipostOnline === true)
      setSaved(pilotOnly && !result.request?.recipient?.postalPilot ? null : result.request)
    } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.') }
    finally { setBusy(false) }
  }, [carrier, pilotOnly])
  useEffect(() => {
    headingRef.current?.focus()
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
  useEffect(() => {
    if (saved?.status !== 'requested') return
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 60000)
    return () => window.clearInterval(timer)
  }, [saved?.status, load])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    fields.delete('country')
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const online = canQuoteOnline && submitter?.getAttribute('value') !== 'assisted'
    const postalCode = fields.get('postalCode')
    if (online && (typeof postalCode !== 'string' || !/^\d{6}$/.test(postalCode.trim()))) {
      setError('Enter a six-digit Nigerian postal code for an online quote.')
      return
    }
    void load({ action: online ? 'nipost_api_quote' : 'request', recipient: {
      ...Object.fromEntries(fields), ...(nipost || internationalCounter ? { carrier, countryCode: code } : carrier !== 'local' ? { carrier } : {}),
    } })
  }
  async function acceptAndContinue() {
    if (!saved || busy) return
    setError('')
    setBusy(true)
    try {
      const accept = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'accept', id: saved.id, updated_at: saved.updated_at }) })
      const accepted = await accept.json()
      if (!accept.ok || !accepted.request) throw new Error(accepted.message || 'Could not accept this delivery quote.')
      setSaved(accepted.request)
      const payment = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'counter_quote', carrier, id: saved.id, updated_at: accepted.request.updated_at }) })
      const result = await payment.json()
      if (!payment.ok || !result.deliveryId) throw new Error(result.message || 'Could not prepare payment. Refresh the delivery page and try again.')
      await openDeliveryCheckout(result.deliveryId)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not prepare payment.') }
    finally { setBusy(false) }
  }
  async function continueAcceptedOffer() {
    if (!saved || busy) return
    setError('')
    setBusy(true)
    try {
      const provider = saved.recipient.carrier
      const action = provider === 'guo' ? { action: 'guo_quote' as const }
        : provider === 'nipost' ? { action: 'postal_quote' as const }
        : { action: 'counter_quote' as const, carrier }
      const payment = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...action, id: saved.id, updated_at: saved.updated_at }),
      })
      const result = await payment.json()
      if (!payment.ok || !result.deliveryId) throw new Error(result.message || 'Could not prepare payment. Refresh the delivery page and try again.')
      if (provider === 'gig_counter' || provider === 'fedex_counter') await openDeliveryCheckout(result.deliveryId)
      else window.location.assign('/dashboard/me/award/delivery')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not prepare payment.') }
    finally { setBusy(false) }
  }
  return <section className="max-w-xl space-y-4 py-2">
    <button type="button" className="min-h-11 text-sm underline" onClick={onBack}>Back to delivery options</button>
    <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold">{carrier === 'local' ? 'Arrange delivery with Top100' : courierName + ' award delivery'}</h2>
    {saved && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm">
      <p className="font-medium">{{ requested: 'The dispatch team is checking your route.', offered: 'Your delivery offer is ready.', accepted: saved.recipient.carrier ? 'You accepted the route and price. Continue to review your delivery quote and pay.' : 'You accepted this route. The dispatch team will contact you to arrange the handoff.', closed: 'This request is closed.' }[saved.status]}</p>
      <p>{courierName} · {saved.recipient.recipientName} · {saved.recipient.phone}</p>
      <p>{[saved.recipient.address, saved.recipient.city, saved.recipient.state, saved.recipient.country].filter(Boolean).join(', ')}</p>
      {saved.recipient.postalPilot && saved.status === 'requested' && <div>
        <p>{saved.recipient.postalPilot.service} estimate including VAT · {formatNaira(saved.recipient.postalPilot.estimatedTotalMinor)}</p>
        <p>Top100 will publish the payable price after confirming postage, fees and handoff with NIPOST.</p>
        {saved.recipient.postalPilot.addressNote && <p>{saved.recipient.postalPilot.addressNote}</p>}
      </div>}
      {saved.status === 'requested' && saved.recipient.estimate && <Postage estimate={saved.recipient.estimate} />}
      {saved.status === 'closed' && saved.recipient.postalPilot && <a className="font-medium underline" href="/dashboard/me/award/delivery">View delivery and tracking</a>}
      <p className="break-all">Reference {saved.id}</p>
      {saved.route_description && <p>{saved.route_description}</p>}
      {saved.amount_minor !== null && <p className="text-lg font-semibold tabular-nums">Delivery cost {formatNaira(saved.amount_minor)}</p>}
      {saved.status === 'offered' && (saved.recipient.carrier === 'gig_counter' || saved.recipient.carrier === 'fedex_counter') && <Button disabled={busy} onClick={() => void acceptAndContinue()}>Proceed to payment</Button>}
      {saved.status === 'offered' && saved.recipient.carrier !== 'gig_counter' && saved.recipient.carrier !== 'fedex_counter' && <Button disabled={busy} onClick={() => void load({ action: 'accept', id: saved.id, updated_at: saved.updated_at })}>Accept route and price</Button>}
      {saved.status === 'accepted' && saved.recipient.carrier &&
        <Button disabled={busy} onClick={() => void continueAcceptedOffer()}>{saved.recipient.carrier === 'gig_counter' || saved.recipient.carrier === 'fedex_counter' ? 'Continue to payment' : 'Continue to confirmed delivery quote'}</Button>}
      {!pilotOnly && ['requested','offered'].includes(saved.status) && <Button variant="outline" disabled={busy} onClick={() => void load({ action: 'withdraw', id: saved.id, updated_at: saved.updated_at })}>Withdraw request</Button>}
    </div>}
    {pilotOnly && saved === null && <p>There is no NIPOST pilot request for this account.</p>}
    {!pilotOnly && saved !== undefined && (!saved || saved.status === 'closed') && <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-3">
        {(nipost || internationalCounter) ? <>
          <DeliveryCountry value={country} onChange={value => { setCountry(value); setRegion(''); setPreference(internationalCounterCarrier && deliveryCountry(value)?.code !== 'NG' ? 'home' : draft.deliveryMode) }} />
          <p className="text-sm">{nipost ? nipostOnline ? 'Enter the recipient and delivery address for a quote. Online pricing is available for doorstep delivery within Nigeria.' : 'Choose your destination for a postage estimate. Submit the address for a confirmed NIPOST offer.' : 'Enter your international delivery address. Top100 will confirm the carrier price and show it here before you pay.'}</p>
        </> : <p className="text-sm">{carrier !== 'local' ? 'Choose your destination and handoff. Your confirmed route and full price will appear here for review.' : 'The dispatch team will check local couriers or collection points. Review the route and full price here before agreeing.'}</p>}
        <label className="block">Recipient name<Input name="recipientName" required minLength={2} maxLength={150} defaultValue={recipientName} autoComplete="shipping name" /></label>
        <label className="block">Phone<Input name="phone" type="tel" required maxLength={40} defaultValue={phone} autoComplete="shipping tel" /></label>
        {internationalCounter ? <label className="block">State or region (optional)<Input name="state" value={region} maxLength={100} onChange={event => setRegion(event.target.value)} /></label>
          : !nipost || code === 'NG' ? <label className="block">State or FCT<select name="state" required value={region} onChange={event => setRegion(event.target.value)} className="block min-h-11 w-full rounded-lg border px-3"><option value="">Choose your state</option>{nigeriaStates.map(state => <option key={state.code}>{state.name}</option>)}</select></label>
          : <label className="block">State or region (optional)<Input name="state" value={region} maxLength={100} onChange={event => setRegion(event.target.value)} /></label>}
        {nipost && !canQuoteOnline && (estimate ? <Postage estimate={estimate} /> : (code === 'NG' ? !!region : !!code) && <p className="text-sm">The dispatch team will request a counter price for this route.</p>)}
        <div key={code} className="space-y-3">
          <label className="block">Town or community<Input name="city" required minLength={2} maxLength={100} defaultValue={matchesDraftCountry ? draft.city : ''} /></label>
          <label className="block">Street address and landmark<Input name="address" required minLength={4} maxLength={402} defaultValue={matchesDraftCountry ? [draft.addressLine1, draft.addressLine2].filter(Boolean).join(', ') : ''} /></label>
          <label className="block">{canQuoteOnline ? 'Postal code for an online quote' : 'Postal code (optional)'}<Input name="postalCode" autoComplete="shipping postal-code" inputMode={code === 'NG' ? 'numeric' : undefined} maxLength={32} defaultValue={matchesDraftCountry ? draft.postalCode : ''} /></label>
        </div>
        {internationalCounter ? <input type="hidden" name="preference" value={effectivePreference} /> : <label className="block">Preferred delivery<select name="preference" value={effectivePreference} onChange={event => setPreference(event.target.value === 'service_centre' ? 'service_centre' : 'home')} className="block min-h-11 w-full rounded-lg border px-3"><option value="home">Doorstep</option><option value="service_centre">Collection point</option></select></label>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{canQuoteOnline ? 'Get NIPOST quote' : carrier !== 'local' ? 'Request a ' + courierName + ' quote' : 'Send delivery request'}</Button>
          {canQuoteOnline && <Button type="submit" variant="outline" value="assisted">Ask the dispatch team for a quote</Button>}
        </div>
      </fieldset>
    </form>}
    {busy && <p role="status">Checking your request…</p>}
    {error && <p role="alert">{error}</p>}
    {(error || (saved && saved.status !== 'closed')) && <Button variant="outline" disabled={busy} onClick={() => void load()}>Refresh request</Button>}
  </section>
}
