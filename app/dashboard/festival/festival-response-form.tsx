'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FESTIVAL_DATE, FESTIVAL_VENUE, canAttendFestival } from '@/lib/festival/config'
import { festivalRequest } from '@/lib/festival/client'
import { festivalDispatchSchema, festivalRsvpSchema, type FestivalDispatch, type FestivalResponse } from '@/lib/festival/interest'
import { INTERNATIONAL_DISPATCH_PATH, internationalDispatchCountry, internationalDispatchSchema } from '@/lib/festival/international-dispatch'
import { IWO_DISPATCH_PATH, IWO_DISPATCH_TYPE } from '@/lib/festival/iwo-dispatch'
import { DeliveryCostChecker, type DeliveryQuoteDraft } from '../_components/delivery-cost-checker'
import { ContinueToAwardDelivery } from '../_components/continue-to-award-delivery'
import type { DeliveryOrderView } from '@/lib/awards/delivery/types'
import { DeliveryCountry } from '../_components/delivery-country'
import { RouteSection } from '../_components/route-section'
import { useDashboardMember } from '../_providers/dashboard-member'
import { FestivalRsvpFields } from './festival-rsvp-fields'

const endpoint = '/api/member/festival-rsvp'
const rsvpHref = '/dashboard/festival/rsvp'
const dispatchHref = '/dashboard/festival/dispatch'
const fieldClass = 'block space-y-1.5 text-sm font-medium text-neutral-800'
const dispatchFields: { key: keyof FestivalDispatch; label: string; required: boolean; autoComplete: string; type?: string }[] = [
  { key: 'recipient', label: 'Recipient name', required: true, autoComplete: 'shipping name' },
  { key: 'phone', label: 'Phone with country code', required: true, autoComplete: 'shipping tel', type: 'tel' },
  { key: 'country', label: 'Country', required: true, autoComplete: 'shipping country-name' },
  { key: 'city', label: 'City', required: true, autoComplete: 'shipping address-level2' },
  { key: 'region', label: 'State, region or province (optional)', required: false, autoComplete: 'shipping address-level1' },
  { key: 'address', label: 'Street address', required: true, autoComplete: 'shipping street-address' },
  { key: 'postalCode', label: 'Postal code (if applicable)', required: false, autoComplete: 'shipping postal-code' },
]

export function FestivalResponseForm({ mode, initialCountry, dhlOnline = false }: {
  mode: 'rsvp' | 'dispatch' | 'international'; initialCountry?: string; dhlOnline?: boolean
}) {
  const { member } = useDashboardMember()
  const router = useRouter()
  const eligible = canAttendFestival(member.status)
  const [response, setResponse] = useState<FestivalResponse | null>(null)
  const [dhlDraft, setDhlDraft] = useState<FestivalDispatch | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const [followUp, setFollowUp] = useState<{ draft: DeliveryQuoteDraft | null } | null>(null)
  const dispatchForm = useRef<HTMLFormElement>(null)
  const pendingPanel = useRef<HTMLElement>(null)
  const international = mode === 'international'
  const dispatch = mode !== 'rsvp'
  const savedDispatch = response?.dispatch
  const savedInternationalCountry = internationalDispatchCountry(savedDispatch?.country)
  const dhlEnabled = international && dhlOnline
  const internationalPending = international && !editing && !dhlDraft && response?.pickup === 'dispatch' &&
    Boolean(savedInternationalCountry)

  async function requestDhlQuote(details: FestivalDispatch) {
    setError('')
    setSaving(true)
    try {
      // The saved festival form can carry a requestType from an older workflow.
      const { recipient, phone, country, city, region, address, postalCode } = details
      await festivalRequest('/api/member/award/delivery/dhl', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient, phone, country, city, region, address, postalCode }),
      })
      router.push('/dashboard/me/award/delivery')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'DHL could not return a quote.')
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!eligible) return
    const controller = new AbortController()
    const savedRequest = festivalRequest<{ response: FestivalResponse | null }>(endpoint, { signal: controller.signal })
    const savedDhl = dhlEnabled
      ? festivalRequest<{ delivery: DeliveryOrderView | null }>('/api/member/award/delivery', { signal: controller.signal }).catch(() => null)
      : null
    Promise.all([savedRequest, savedDhl])
      .then(([{ response }, checkout]) => {
        if (controller.signal.aborted) return
        setResponse(response)
        const delivery = checkout?.delivery
        if (delivery?.courierName === 'DHL Express' && ['quoted', 'expired'].includes(delivery.status)) setDhlDraft({
          recipient: delivery.recipientName, phone: delivery.phone, country: delivery.country,
          city: delivery.city, region: delivery.state, postalCode: delivery.postalCode,
          address: [delivery.addressLine1, delivery.addressLine2].filter(Boolean).join(', '),
        })
      })
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [eligible, member.id, dhlEnabled])

  useEffect(() => {
    if (followUp || editing) dispatchForm.current?.focus()
  }, [followUp, editing])

  useEffect(() => {
    if (saved && internationalPending) pendingPanel.current?.focus()
  }, [saved, internationalPending])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError('')
    setSaved(false)
    const form = new FormData(event.currentTarget)
    const attending = form.get('attending')
    const contact = (person: 'awardee' | 'guest') => ({
      name: form.get(`${person}-name`),
      email: form.get(`${person}-email`),
      phone: form.get(`${person}-phone`),
    })
    const parsed = dispatch
      ? (international ? internationalDispatchSchema : festivalDispatchSchema)
          .safeParse(Object.fromEntries(dispatchFields.map(({ key }) => [key, form.get(key)])))
      : festivalRsvpSchema.safeParse({
          attending: attending === null ? null : attending === 'yes',
          awardee: contact('awardee'),
          guest: form.get('guest') === 'yes' ? contact('guest') : null,
          pickup: attending === 'no' ? 'dispatch' : form.get('pickup'),
        })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const person = issue?.path[0] === 'awardee' ? 'Your details' : issue?.path[0] === 'guest' ? 'Guest details' : null
      setError([person, issue?.message ?? 'Check your details.'].filter(Boolean).join(' · '))
      return
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (dhlEnabled && submitter?.getAttribute('value') !== 'manual' && 'country' in parsed.data) {
      await requestDhlQuote(parsed.data)
      return
    }
    setSaving(true)
    try {
      const result = await festivalRequest<{ response: FestivalResponse }>(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(international ? { internationalDispatch: parsed.data } : dispatch ? { dispatch: parsed.data } : { rsvp: parsed.data }),
      })
      setResponse(result.response)
      if (international) setEditing(false)
      setSaved(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your response could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const quoteDraft = followUp?.draft
  const recipientDefaults = {
    recipient: savedDispatch?.recipient ?? response?.awardee?.name ?? member.name,
    phone: savedDispatch?.phone ?? response?.awardee?.phone,
  }
  const dispatchDefaults: Partial<FestivalDispatch> = quoteDraft ? {
    ...recipientDefaults,
    country: quoteDraft.country,
    city: quoteDraft.city,
    region: quoteDraft.state,
    address: [quoteDraft.addressLine1, quoteDraft.addressLine2].filter(Boolean).join(', '),
    postalCode: quoteDraft.postalCode,
  } : dhlDraft ?? (international && !savedInternationalCountry ? null : savedDispatch) ?? recipientDefaults

  return (
    <RouteSection
      eyebrow="Africa Future Leaders Festival 2026"
      title={international ? internationalPending && !dhlEnabled ? 'International quote pending' : 'International award delivery' : dispatch ? followUp ? 'Dispatch request' : 'Award dispatch' : 'Festival RSVP'}
      description={dispatch ? undefined : `${FESTIVAL_DATE} · ${FESTIVAL_VENUE}. Let us know if you’re coming and how you’d like to receive your award.`}
    >
      {!eligible ? <p className="rounded-xl border bg-white p-5 text-sm">This form is available once your awardee membership is approved.</p>
      : loading ? <p role="status">Loading your response…</p>
      : loadFailed ? <p role="alert">Your response could not be loaded. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button></p>
      : internationalPending && savedDispatch ? (
        <section ref={pendingPanel} tabIndex={-1} aria-labelledby="international-delivery-saved" className="max-w-xl space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-7">
          <div>
            <h2 id="international-delivery-saved" className="text-lg font-semibold text-neutral-950">We’ve received your delivery details</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-700">{dhlEnabled ? 'Use your saved address to get a DHL Express quote. Import charges may be due on delivery.' : 'We’re working on international shipping. The Top100 team will contact you with your quote when it’s ready.'}</p>
          </div>
          <address className="space-y-1 break-words border-t border-amber-200 pt-4 text-sm not-italic text-neutral-800">
            <p className="font-medium">{savedDispatch.recipient}</p>
            <p>{savedDispatch.phone}</p>
            <p>{[savedDispatch.address, savedDispatch.city, savedDispatch.region, savedDispatch.postalCode, savedDispatch.country].filter(Boolean).join(', ')}</p>
          </address>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            {dhlEnabled && <Button type="button" disabled={saving} onClick={() => void requestDhlQuote(savedDispatch)}>{saving ? 'Getting quote…' : 'Get DHL quote'}</Button>}
            <Button type="button" disabled={saving} variant="outline" className="min-h-11" onClick={() => { setSaved(false); setError(''); setEditing(true) }}>Edit delivery details</Button>
          </div>
        </section>
      ) : dispatch && !international && !followUp ? (
        <>
          {response?.pickup === 'dispatch' && savedDispatch && (savedDispatch.requestType === IWO_DISPATCH_TYPE
            ? <Link href={IWO_DISPATCH_PATH} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">View your Iwo delivery request</Link>
            : savedInternationalCountry
              ? <Link href={INTERNATIONAL_DISPATCH_PATH} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">View your international delivery request</Link>
              : <Button type="button" variant="outline" onClick={() => setFollowUp({ draft: null })}>Review your saved dispatch request</Button>)}
          <DeliveryCostChecker
            title="Get a delivery quote"
            description="Get a GIG quote for delivery in Nigeria, or submit your address for an international quote."
            internationalRequestHref={INTERNATIONAL_DISPATCH_PATH}
            renderQuoteNextStep={(draft, quote) => {
              if (quote && !quote.international) {
                return (
                  <div className="space-y-1.5">
                    <ContinueToAwardDelivery draft={draft} />
                    <p className="text-xs leading-5 text-emerald-950">You can arrange delivery once your award payment is confirmed.</p>
                  </div>
                )
              }
              return (
                <Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={() => { setSaved(false); setError(''); setFollowUp({ draft }) }}>
                  Request a manual quote
                </Button>
              )
            }}
          />
        </>
      ) : (
        <form ref={dispatch ? dispatchForm : undefined} tabIndex={dispatch ? -1 : undefined} onSubmit={submit} onChange={() => { setSaved(false); setError('') }} className={dispatch ? 'max-w-xl space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7' : 'max-w-2xl space-y-4'}>
          {dispatch && followUp && (
            <div className="space-y-2">
              <Button type="button" variant="ghost" onClick={() => { setError(''); setSaved(false); setFollowUp(null) }}>Back to delivery quotes</Button>
              <p className="text-sm text-neutral-700">Submit your delivery details for the team to review and confirm a quote before you pay for shipping.</p>
            </div>
          )}
          {international && <p className="text-sm leading-6 text-neutral-700">{dhlEnabled ? 'Enter the full delivery address, including the postal code where used. DHL will quote shipping. The recipient pays applicable import charges.' : 'Enter the recipient’s contact details and full delivery address. We’ll use them to prepare your shipping quote.'}</p>}
          <fieldset disabled={saving} className="space-y-5">
            {dispatch ? (
              dispatchFields.map(({ key, label, required, autoComplete, type }) => key === 'country' && international ? (
                <DeliveryCountry key={key} value={dhlDraft?.country ?? savedInternationalCountry?.name ?? initialCountry} internationalOnly />
              ) : (
                <label key={key} className={fieldClass}>
                  <span>{label}</span>
                  <Input name={key} type={type} required={required} autoComplete={autoComplete}
                    defaultValue={dispatchDefaults[key]}
                    placeholder={key === 'phone' ? '+2348031234567' : undefined} />
                </label>
              ))
            ) : <FestivalRsvpFields response={response} profile={{ name: member.name, email: member.email }} />}
          </fieldset>
          <div className={dispatch ? 'space-y-3' : 'space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6'}>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {saved && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-900">{dispatch ? 'Dispatch request saved. The team will review your delivery details.' : 'Your RSVP is saved.'}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving} className="min-h-11 w-full rounded-lg bg-[#f6cf36] px-5 text-neutral-950 hover:bg-[#e9bf23] sm:w-auto">{saving ? 'Please wait…' : dhlEnabled ? 'Get DHL quote' : international ? 'Request shipping quote' : dispatch ? 'Save dispatch request' : 'Save RSVP'}</Button>
              {dhlEnabled && <Button type="submit" value="manual" variant="outline" disabled={saving}>Ask Top100 for a quote</Button>}
            </div>
            {saved && !dispatch && response?.pickup === 'dispatch' && <Link className="block text-sm font-medium underline underline-offset-4" href={dispatchHref}>Get a delivery quote</Link>}
            {!dispatch && <p className="text-sm text-neutral-600">You can save your RSVP before paying. Festival tickets require confirmed award payment.</p>}
          </div>
        </form>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium">
        {international && <Link className="underline underline-offset-4" href="/dashboard/me/award/delivery">Pay or track an existing delivery</Link>}
        <Link className="underline underline-offset-4" href={international ? dispatchHref : dispatch ? rsvpHref : dispatchHref}>{international ? 'Back to award dispatch' : dispatch ? 'Update festival RSVP' : 'Get a delivery quote'}</Link>
        <Link className="underline underline-offset-4" href="/dashboard/festival">Festival tickets</Link>
      </div>
    </RouteSection>
  )
}
