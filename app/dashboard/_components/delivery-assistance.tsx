'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { nigeriaStates } from '@/lib/awards/locations'
import { formatNaira } from '@/lib/awards/money'
import type { Assistance } from '@/lib/awards/delivery/assistance'
import type { DeliveryQuoteDraft } from './delivery-cost-checker'

const endpoint = '/api/member/award/delivery-assistance'
export function DeliveryAssistance({ draft, recipientName, phone, onBack }: {
  draft: DeliveryQuoteDraft; recipientName?: string; phone?: string; onBack: () => void
}) {
  const [saved, setSaved] = useState<Assistance | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(async (body?: object) => {
    setError('')
    setBusy(true)
    try {
      const response = await fetch(endpoint, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok || !('request' in result)) throw new Error(result.message || 'Your request could not be loaded.')
      setSaved(result.request)
    } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.') }
    finally { setBusy(false) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void load({ action: 'request', recipient: Object.fromEntries(new FormData(event.currentTarget)) })
  }
  return <section className="max-w-xl space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
    <button type="button" className="min-h-11 text-sm underline" onClick={onBack}>Back to delivery options</button>
    <h2 className="text-xl font-semibold">Arrange delivery with Top100</h2>
    {saved && <div role="status" className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm">
      <p className="font-medium">{{ requested: 'The dispatch team is checking your route.', offered: 'Your delivery offer is ready.', accepted: 'You accepted this route. The dispatch team will contact you to arrange the handoff.', closed: 'This request is closed.' }[saved.status]}</p>
      <p>{saved.recipient.recipientName} · {saved.recipient.phone}</p>
      <p>{[saved.recipient.address, saved.recipient.city, saved.recipient.state].join(', ')}</p>
      <p className="break-all">Reference {saved.id}</p>
      {saved.route_description && <p>{saved.route_description} · {formatNaira(saved.amount_minor!)}</p>}
      {saved.status === 'offered' && <Button disabled={busy} onClick={() => void load({ action: 'accept', id: saved.id, updated_at: saved.updated_at })}>Accept route and price</Button>}
      {['requested','offered'].includes(saved.status) && <Button variant="outline" disabled={busy} onClick={() => void load({ action: 'withdraw', id: saved.id, updated_at: saved.updated_at })}>Withdraw request</Button>}
    </div>}
    {saved !== undefined && (!saved || saved.status === 'closed') && <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-3">
        <p className="text-sm">The dispatch team will check local couriers or collection points. Review the route and full price here before agreeing.</p>
        <label className="block">Recipient name<Input name="recipientName" required minLength={2} maxLength={150} defaultValue={recipientName} autoComplete="shipping name" /></label>
        <label className="block">Phone<Input name="phone" type="tel" required maxLength={40} defaultValue={phone} autoComplete="shipping tel" /></label>
        <label className="block">State or FCT<select name="state" required defaultValue={draft.state} className="block min-h-11 w-full rounded-lg border px-3"><option value="">Choose your state</option>{nigeriaStates.map(state => <option key={state.code}>{state.name}</option>)}</select></label>
        <label className="block">Town or community<Input name="city" required minLength={2} maxLength={100} defaultValue={draft.city} /></label>
        <label className="block">Street address and landmark<Input name="address" required minLength={4} maxLength={402} defaultValue={[draft.addressLine1, draft.addressLine2].filter(Boolean).join(', ')} /></label>
        <label className="block">Postal code (optional)<Input name="postalCode" maxLength={32} defaultValue={draft.postalCode} /></label>
        <label className="block">Preferred delivery<select name="preference" defaultValue={draft.deliveryMode} className="block min-h-11 w-full rounded-lg border px-3"><option value="home">Doorstep</option><option value="service_centre">Collection point</option></select></label>
        <Button type="submit">Send delivery request</Button>
      </fieldset>
    </form>}
    {busy && <p role="status">Checking your request…</p>}
    {error && <p role="alert">{error}</p>}
    {(error || (saved && saved.status !== 'closed')) && <Button variant="outline" disabled={busy} onClick={() => void load()}>Refresh request</Button>}
  </section>
}
