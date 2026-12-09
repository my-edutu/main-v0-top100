'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, LoaderCircle, MapPin, Truck } from 'lucide-react'
import Link from 'next/link'

import { nigeriaStates } from '@/lib/awards/locations'
import type { DeliveryMode } from '@/lib/courier/types'
import { deliveryCountry, type DeliveryPreviewQuote } from '@/lib/awards/delivery-preview'
import { isIwoDelivery } from '@/lib/festival/iwo-dispatch'
import { DeliveryAssistance } from './delivery-assistance'
import { ContinueToAwardDelivery } from './continue-to-award-delivery'
import { DeliveryPinPicker, distanceKm, type DeliveryPin } from './delivery-pin'
import { DeliveryCountry } from './delivery-country'
import { DeliveryCityInput } from './delivery-city-input'
import { IwoDispatchRequest } from './iwo-dispatch-request'
import type { DeliveryLocationOptions } from '@/lib/awards/delivery-locations'
import './delivery-cost.css'

type ServiceCentre = { id: number; name: string; address: string; latitude?: number; longitude?: number }
// GIG's public directory supplies street details for these Osun locations.
const osunLocations = [
  { name: 'Ile-Ife', address: 'Exodus Filling Station, opposite Airtel Office, Mayfair', match: /\bile[- ]ife\b.*\bmayfair\b/i },
  { name: 'Osogbo', address: 'NIPCO Filling Station, Km 3 Gbongan–Ibadan Road, Ogo Oluwa', match: /\bosh?ogbo\b.*\bnipco\b/i },
]
const quoteRecoveryCodes = new Set([
  'destination_unavailable', 'carrier_error', 'configuration', 'quote_failed',
  'service_centre_unavailable', 'service_centre_invalid', 'geocoding_disabled',
  'no_match', 'not_specific', 'invalid_address', 'outside_nigeria', 'timeout', 'network', 'http_error', 'invalid_response',
])

/**
 * The destination fields currently shown by the checker. Keeping this shape
 * public lets a workflow that owns the quote endpoint add its own required
 * fields (for example, a recipient and phone number) without re-implementing
 * the address and service-centre UI.
 */
export type DeliveryQuoteDraft = {
  deliveryMode: DeliveryMode
  country: string
  countryCode: string
  provinceCode: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
  serviceCentreId?: number
  serviceCentre?: ServiceCentre
  provider?: 'shipbubble'
  pin?: DeliveryPin
  recipientName?: string
  phone?: string
}

type DeliveryQuoteFields =
  | Record<string, unknown>
  | ((draft: DeliveryQuoteDraft) => Record<string, unknown>)

function money(amountMinor: number, currency: string) {
  return new Intl.NumberFormat(currency === 'NGN' ? 'en-NG' : 'en', {
    style: 'currency', currency, minimumFractionDigits: 2,
  }).format(amountMinor / 100)
}

export function DeliveryCostChecker({
  standalone = false,
  recipientName,
  backHref,
  backLabel = 'Back to dashboard',
  quoteEndpoint = '/api/member/award/delivery-quote',
  quoteFields,
  onQuoted,
  renderQuoteNextStep,
  additionalFields,
  internationalRequestHref,
  nigeriaOnly = false,
  quoteDisclaimer,
  eyebrow = 'Award delivery',
  title = 'Check delivery cost',
  description = 'Delivery within Nigeria or abroad, priced separately from your award fee.',
  initialDraft,
}: {
  standalone?: boolean
  recipientName?: string
  backHref?: string
  backLabel?: string
  /** Override the price-only preview endpoint for a workflow that persists a quote. */
  quoteEndpoint?: string
  /** Add workflow-specific fields to the checker request without duplicating its form. */
  quoteFields?: DeliveryQuoteFields
  /** Receives the server response after a valid quote is returned. */
  onQuoted?: (quote: DeliveryPreviewQuote, body: Record<string, unknown>) => void
  /** Optional action after a price is returned or the carrier cannot issue one. */
  renderQuoteNextStep?: (draft: DeliveryQuoteDraft, quote: DeliveryPreviewQuote | null) => ReactNode
  /** Optional fields rendered inside the same form, before destination fields. */
  additionalFields?: ReactNode
  /** Send international destinations to a manual request instead of quoting in this form. */
  internationalRequestHref?: string
  /** Lock the checker to Nigeria while retaining the existing all-country checker elsewhere. */
  nigeriaOnly?: boolean
  quoteDisclaimer?: ReactNode
  eyebrow?: string
  title?: string
  description?: string
  /** Restore a previously saved destination when the member edits a quote. */
  initialDraft?: Partial<DeliveryQuoteDraft>
}) {
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(initialDraft?.deliveryMode ?? 'home')
  const [country, setCountry] = useState(initialDraft?.country ?? 'Nigeria')
  const [provinceCode, setProvinceCode] = useState(initialDraft?.provinceCode ?? '')
  const [addressLine1, setAddressLine1] = useState(initialDraft?.addressLine1 ?? '')
  const [addressLine2, setAddressLine2] = useState(initialDraft?.addressLine2 ?? '')
  const [city, setCity] = useState(initialDraft?.city ?? '')
  const [state, setState] = useState(initialDraft?.state ?? '')
  const [postalCode, setPostalCode] = useState(initialDraft?.postalCode ?? '')
  const [centres, setCentres] = useState<ServiceCentre[]>(initialDraft?.serviceCentre ? [initialDraft.serviceCentre] : [])
  const [serviceCentreId, setServiceCentreId] = useState(initialDraft?.serviceCentreId ? String(initialDraft.serviceCentreId) : '')
  const [centresLoaded, setCentresLoaded] = useState(Boolean(initialDraft?.serviceCentre))
  const [centresLoading, setCentresLoading] = useState(false)
  const [centreError, setCentreError] = useState('')
  const [quote, setQuote] = useState<DeliveryPreviewQuote | null>(null)
  const [assisted, setAssisted] = useState(false)
  const [alternate, setAlternate] = useState(initialDraft?.provider === 'shipbubble')
  const [contactName, setContactName] = useState(initialDraft?.recipientName ?? recipientName ?? '')
  const [contactPhone, setContactPhone] = useState(initialDraft?.phone ?? '')
  const [couponCode, setCouponCode] = useState('')
  const [carrierUnavailable, setCarrierUnavailable] = useState(false)
  const [manualIwo, setManualIwo] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [locationData, setLocationData] = useState<{ countryCode: string; options: DeliveryLocationOptions } | null>(null)
  const [locationError, setLocationError] = useState<{ countryCode: string; message: string } | null>(null)
  const busy = useRef(false)
  const quoteRef = useRef<HTMLHeadingElement>(null)
  const formTitleRef = useRef<HTMLHeadingElement>(null)
  const editingQuote = useRef(false)
  const selectedCountry = nigeriaOnly ? 'Nigeria' : country
  const countryCode = deliveryCountry(selectedCountry)?.code ?? 'NG'
  const domestic = countryCode === 'NG'
  const manualInternational = !domestic && Boolean(internationalRequestHref)
  const options = locationData?.countryCode === countryCode ? locationData.options : null
  const locationMessage = locationError?.countryCode === countryCode ? locationError.message : ''
  const locationsLoading = !options && !locationMessage
  const regions = domestic ? nigeriaStates.map(item => ({ name: item.name, code: item.code })) : options?.regions ?? []
  const selectedRegion = regions.find(region => region.name === state)
  const quoteUnavailable = !domestic && !!options?.quoteCountries && !options.quoteCountries.includes(countryCode)
  const pinKey = JSON.stringify([deliveryMode, countryCode, state, city, addressLine1, addressLine2, postalCode])
  const [locationPin, setLocationPin] = useState<{ key: string; point: DeliveryPin } | null>(() =>
    initialDraft?.pin ? { key: pinKey, point: initialDraft.pin } : null)
  const pin = locationPin?.key === pinKey ? locationPin.point : null
  const allowAlternate = domestic && deliveryMode === 'home' && options?.alternateDoorstep
  const preview = quoteEndpoint === '/api/member/award/delivery-quote'
  const selectedCentre = centres.find(centre => String(centre.id) === serviceCentreId)
  const draft: DeliveryQuoteDraft = {
    deliveryMode, country: selectedCountry, countryCode, provinceCode, addressLine1, addressLine2, city, state, postalCode,
    ...(deliveryMode === 'service_centre' && selectedCentre ? { serviceCentreId: selectedCentre.id, serviceCentre: selectedCentre } : {}),
    ...(deliveryMode === 'home' && pin ? { pin } : {}),
    ...(allowAlternate && alternate ? { provider: 'shipbubble', recipientName: contactName, phone: contactPhone } : {}),
  }
  const orderedCentres = centres.map(centre => ({ centre, km: pin ? distanceKm(pin, centre.latitude, centre.longitude) : Infinity }))
  if (pin) orderedCentres.sort((a, b) => a.km - b.km)
  const changePin = (point: DeliveryPin | null) => {
    setLocationPin(point ? { key: pinKey, point } : null)
    setQuote(null)
    setError('')
  }
  useEffect(() => {
    if (manualInternational) return
    const controller = new AbortController()
    fetch(`/api/member/award/delivery-options?${new URLSearchParams({ countryCode })}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => { const body = await response.json(); if (!response.ok || !Array.isArray(body.regions)) throw new Error('Unavailable'); return body as DeliveryLocationOptions })
      .then(data => { if (!controller.signal.aborted) { setLocationData({ countryCode, options: data }); setLocationError(null) } })
      .catch(() => { if (!controller.signal.aborted) setLocationError({ countryCode, message: 'Location choices could not be loaded. You can enter your region and city manually.' }) })
    return () => controller.abort()
  }, [countryCode, manualInternational])

  useEffect(() => {
    const heading = quote ? quoteRef.current : editingQuote.current ? formTitleRef.current : null
    if (!heading) return
    editingQuote.current = false
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [quote])

  function resetCentres() {
    setCentres([])
    setServiceCentreId('')
    setCentresLoaded(false)
    setCentreError('')
  }

  function chooseDeliveryMode(mode: DeliveryMode) {
    setDeliveryMode(mode)
    resetCentres()
    setQuote(null)
    setError('')
    setCarrierUnavailable(false)
  }

  async function findCentres() {
    if (busy.current) return
    busy.current = true
    setCentresLoading(true)
    setCarrierUnavailable(false)
    setCentreError('')
    setQuote(null)
    setError('')
    try {
      const params = new URLSearchParams({ state })
      const response = await fetch(`/api/member/award/service-centres?${params}`, { cache: 'no-store' })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.message || 'We could not check GIG collection centres right now.')
      if (!Array.isArray(body.serviceCentres)) throw new Error('We could not check GIG collection centres right now.')
      const found: ServiceCentre[] = body.serviceCentres
      setCentres(found)
      setServiceCentreId(current => found.some(centre => String(centre.id) === current) ? current : '')
      setCentresLoaded(true)
    } catch (cause) {
      setCentreError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : 'We could not check GIG collection centres right now.')
    } finally {
      busy.current = false
      setCentresLoading(false)
    }
  }

  async function requestQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (quoteUnavailable || manualInternational) return
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setCarrierUnavailable(false)
    setError('')
    setQuote(null)
    try {
      const extraFields = typeof quoteFields === 'function' ? quoteFields(draft) : quoteFields ?? {}
      const response = await fetch(quoteEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({
          deliveryMode, state, country: selectedCountry, countryCode, provinceCode,
          ...(deliveryMode === 'home'
            ? { city, addressLine1, addressLine2, postalCode, ...(domestic && pin ? { pin } : {}),
                ...(allowAlternate && alternate ? { provider: 'shipbubble' } : {}),
                ...(allowAlternate && preview && alternate ? { contact: { recipientName: contactName, phone: contactPhone } } : {}) }
            : { serviceCentreId: Number(serviceCentreId) }),
          ...(quoteEndpoint === '/api/member/award/delivery' && couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
          ...extraFields,
        }),
      }).catch(() => {
        setCarrierUnavailable(true)
        throw new Error('We could not check delivery prices right now. Please try again.')
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setCarrierUnavailable(response.status >= 500 || quoteRecoveryCodes.has(body.code))
        throw new Error(body.message || 'We could not calculate delivery. Please try again.')
      }
      if (!body.quote || !Number.isSafeInteger(body.quote.amountMinor) || body.quote.amountMinor <= 0 || body.quote.currency !== 'NGN') {
        setCarrierUnavailable(true)
        throw new Error('The courier could not confirm a delivery price. Please try again.')
      }
      const nextQuote = body.quote as DeliveryPreviewQuote
      setQuote(nextQuote)
      onQuoted?.(nextQuote, body as Record<string, unknown>)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not calculate delivery. Please try again.')
    } finally {
      busy.current = false
      setLoading(false)
    }
  }

  const fieldClass = 'min-h-12 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-base text-[#171412] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500'
  const actionClass = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ffdf45] px-5 text-sm font-medium text-[#171412] transition hover:bg-[#ffd62b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto'
  const secondaryActionClass = 'inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-left text-sm font-medium text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 disabled:opacity-50'
  const noCentres = centresLoaded && !centreError && centres.length === 0
  const showOsunLocations = deliveryMode === 'service_centre' && state === 'Osun' && !centres.length && (Boolean(centreError) || noCentres)
  const needsDeliveryHelp = carrierUnavailable || Boolean(centreError) || noCentres
  const iwoDelivery = isIwoDelivery(countryCode, state, city)
  const deliveryHelpHref = `mailto:nigeriatop100@gmail.com?subject=${encodeURIComponent(`Award delivery help for ${[city.trim(), state, selectedCountry].filter(Boolean).join(', ')}`)}`

  if (assisted) {
    const fields = typeof quoteFields === 'function' ? quoteFields(draft) : quoteFields
    return <DeliveryAssistance draft={draft} recipientName={String(fields?.recipientName || recipientName || contactName)} phone={String(fields?.phone || contactPhone)} onBack={() => setAssisted(false)} />
  }
  if (manualIwo) return <IwoDispatchRequest address={[addressLine1, addressLine2].filter(Boolean).join(', ')} postalCode={postalCode} onBack={() => setManualIwo(false)} />

  if (quote) {
    return (
      <section className="delivery-cost-checker max-w-xl space-y-6 py-2">
        <header>
          <h2 ref={quoteRef} tabIndex={-1} className="scroll-mt-24 text-2xl font-semibold tracking-tight">Delivery estimate</h2>
        </header>
        <div className="space-y-4 rounded-2xl bg-emerald-50 p-5 text-emerald-950">
          <div>
            <p className="text-sm font-medium">{quote.sample ? 'Sample delivery estimate' : quote.international ? 'International delivery estimate' : (quote.courierName || 'GIG') + ' delivery quote'}</p>
            {quote.originalAmountMinor ? <p className="mt-1 text-sm text-emerald-800"><span className="line-through">{money(quote.originalAmountMinor, quote.currency)}</span> · {quote.discountPercent}% off with TOP100GIG</p> : null}
            <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight">{quote.international && <span className="text-base">From </span>}{money(quote.amountMinor, quote.currency)}</p>
          </div>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-emerald-800">Delivery method</dt><dd className="font-medium">{quote.deliveryMode === 'home' ? 'Home delivery' : 'Collection from a GIG centre'}</dd></div>
            {(quote.destination || selectedCentre) && <div><dt className="text-emerald-800">Destination</dt><dd className="break-words font-medium">{quote.destination || selectedCentre?.name}</dd></div>}
            {quote.deliveryEta && <div><dt className="text-emerald-800">Estimated arrival</dt><dd>{quote.deliveryEta}</dd></div>}
          </dl>
        </div>
        {quote.international && <p className="text-sm text-stone-600">The final shipping price depends on packaging.</p>}
        {renderQuoteNextStep ? renderQuoteNextStep(draft, quote) : preview && domestic ? <ContinueToAwardDelivery draft={draft} /> : null}
        <button type="button" className="block min-h-11 text-sm font-medium underline underline-offset-4" onClick={() => { editingQuote.current = true; setQuote(null) }}>Edit delivery details</button>
      </section>
    )
  }

  return (
    <section className="delivery-cost-checker min-w-0 max-w-2xl space-y-6">
      {backHref ? <Link href={backHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-orange-800 underline underline-offset-4">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />{backLabel}
      </Link> : null}

      <div className={standalone ? 'py-2' : 'rounded-[22px] border border-stone-200 bg-white p-5 sm:p-8'}>
        <div className="flex items-start gap-4">
          {standalone ? (
            <svg className="h-12 w-12 shrink-0" viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
              <rect width="48" height="48" rx="14" fill="#FFF1E0" />
              <g stroke="#873B19" strokeWidth="1.5" strokeLinejoin="round">
                <path d="m24 8 15 8-15 8-15-8Z" fill="#FFD89E" />
                <path d="m9 16 15 8v16L9 32Z" fill="#FFB96F" />
                <path d="m24 24 15-8v16l-15 8Z" fill="#F29650" />
              </g>
              <path d="m15 13 5-2.7 15 8-5 2.7Z" fill="#A74720" />
              <path d="m30 21 5-2.7v6.5l-2.5-.7-2.5 3Z" fill="#A74720" />
              <path d="m16.5 23 1.5 3.1 2.7 1.2-2 1.3.6 3-2.8-2.4-2.3.4.5-2.5-2-2.7 2.7.8Z" fill="#813719" />
            </svg>
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] bg-orange-100 text-orange-700">
              <Truck className="h-6 w-6" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-orange-700">{eyebrow}</p>
            <h2 ref={formTitleRef} tabIndex={-1} className="mt-2 scroll-mt-24 text-2xl font-semibold tracking-tight text-[#171412] sm:text-3xl">{title}</h2>
            <p className="delivery-cost-description">
              {description}
            </p>
          </div>
        </div>

        <form onSubmit={requestQuote} onChange={() => { setQuote(null); setError(''); setCarrierUnavailable(false) }} className="mt-7">
          <fieldset disabled={loading || centresLoading} className="min-w-0 space-y-5 disabled:opacity-70">
            <legend className="sr-only">Delivery destination and method</legend>
            {!nigeriaOnly ? <DeliveryCountry value={country} onChange={(value) => {
              setQuote(null); setError(''); setCarrierUnavailable(false); setCountry(value); setLocationError(null); setState(''); setProvinceCode(''); setCity(''); setAddressLine1(''); setAddressLine2(''); setPostalCode(''); setDeliveryMode('home'); resetCentres()
            }} /> : <div className="space-y-2">
              <span className="block text-sm font-medium text-[#292521]">Country</span>
              <div className="flex min-h-12 items-center rounded-xl border border-stone-300 bg-stone-50 px-3 text-base text-[#171412]">Nigeria</div>
              <p className="text-xs leading-5 text-stone-600">Online award delivery checkout is currently available within Nigeria.</p>
            </div>}
            {manualInternational ? (
              <div className="space-y-3">
                <p className="text-sm leading-6 text-stone-700">Our team is preparing international shipping quotes. Submit your recipient and address details for {country} so we can follow up with your quote.</p>
                <Link href={`${internationalRequestHref}?country=${countryCode}`} className={actionClass}>Enter international delivery details</Link>
              </div>
            ) : <>
            {options?.quoteCountries && <div className="delivery-coverage">
              {quoteUnavailable && <p role="status">GIG automatic pricing is not enabled for {country} on our account. {!renderQuoteNextStep && <a href={`mailto:nigeriatop100@gmail.com?subject=${encodeURIComponent(`Award delivery quote to ${country}`)}`}>Contact Top100 for a delivery quote.</a>}</p>}
              <details><summary>Countries with automatic pricing</summary><p>{options.quoteCountries.map(code => deliveryCountry(code)?.name ?? code).join(', ')}. Rates depend on your exact destination.</p></details>
            </div>}
            {options && options.quoteCountries === null && <p className="text-xs leading-5 text-stone-600">Automatic-pricing availability has not been confirmed. You can still try a delivery quote.</p>}
            {domestic ? <fieldset className="min-w-0 space-y-3">
            <legend className="text-sm font-medium text-[#292521]">How would you receive your award?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([{ value: 'home', label: 'Home delivery' }, { value: 'service_centre', label: 'Collect from a GIG centre' }] as const).map((mode) => (
                <label key={mode.value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-sm ${deliveryMode === mode.value ? 'border-orange-500 bg-orange-50 text-orange-950' : 'border-stone-300 text-stone-700'}`}>
                  <input type="radio" name="delivery-mode" value={mode.value} checked={deliveryMode === mode.value} onChange={() => chooseDeliveryMode(mode.value)} className="h-4 w-4 shrink-0 accent-orange-700" />
                  {mode.label}
                </label>
              ))}
            </div>
            </fieldset> : <div className="delivery-cost-international">
              <Truck size={20} aria-hidden="true" />
              <div><p>International home delivery</p><span>From Nigeria to your address in {country}.</span></div>
            </div>}

            {recipientName ? <div className="space-y-2">
              <label htmlFor="delivery-recipient" className="text-sm font-medium text-[#292521]">Recipient</label>
              <input id="delivery-recipient" value={recipientName} readOnly className={`${fieldClass} bg-stone-50`} />
            </div> : null}

            {additionalFields}
            {allowAlternate && <div className="space-y-2">
              <label className="block text-sm font-medium">Doorstep courier<select className={fieldClass} value={alternate ? 'alternate' : 'default'} onChange={e => setAlternate(e.target.value === 'alternate')}>
                <option value="default">{preview ? 'GIG Logistics' : 'Try GIG first, then another courier'}</option>
                <option value="alternate">Check another courier via Shipbubble</option>
              </select></label>
              {alternate && preview && <>
                <p className="text-sm">Shipbubble uses your account email and the recipient details below to check this address.</p>
                <label className="block text-sm">Recipient name<input className={fieldClass} required minLength={2} value={contactName} onChange={e => setContactName(e.target.value)} /></label>
                <label className="block text-sm">Phone<input type="tel" className={fieldClass} required value={contactPhone} onChange={e => setContactPhone(e.target.value)} /></label>
              </>}
            </div>}

            {deliveryMode === 'home' ? <>
              <div className="space-y-2">
                <label htmlFor="delivery-address-line1" className="text-sm font-medium text-[#292521]">Street address</label>
                <input id="delivery-address-line1" autoComplete="address-line1" required minLength={4} maxLength={domestic ? 200 : 100} value={addressLine1} onChange={(event) => setAddressLine1(event.target.value)} placeholder="House number and street" aria-describedby="delivery-street-help" className={fieldClass} />
                <p id="delivery-street-help" className="text-xs leading-5 text-stone-600">Use a full street address so we can locate your destination accurately.</p>
              </div>
              <div className="space-y-2">
                <label htmlFor="delivery-address-line2" className="text-sm font-medium text-[#292521]">Area or landmark <span className="font-normal text-stone-500">(optional)</span></label>
                <input id="delivery-address-line2" autoComplete="address-line2" maxLength={200} value={addressLine2} onChange={(event) => setAddressLine2(event.target.value)} placeholder="Neighbourhood or nearby landmark" className={fieldClass} />
              </div>
            </> : null}

            <div className={`grid gap-4 ${deliveryMode === 'home' ? 'sm:grid-cols-2' : ''}`}>
              <div className="min-w-0 space-y-2">
                <label htmlFor="delivery-state" className="text-sm font-medium text-[#292521]">{domestic ? 'State' : 'State or region (optional)'}</label>
                {regions.length > 0 || locationsLoading ?
                <select id="delivery-state" autoComplete="address-level1" required={domestic} disabled={!domestic && locationsLoading} value={state} onChange={(event) => { const region = regions.find(item => item.name === event.target.value); setState(event.target.value); setProvinceCode(domestic ? '' : region?.code ?? ''); setCity(''); resetCentres() }} className={fieldClass}>
                  <option value="">{locationsLoading && !domestic ? 'Loading regions…' : domestic ? 'Select your state' : 'Select your state or region'}</option>
                  {regions.map((item) => <option key={item.code || item.name} value={item.name}>{item.name}</option>)}
                </select> : <input id="delivery-state" autoComplete="address-level1" maxLength={100} value={state} onChange={event => { setState(event.target.value); setProvinceCode(''); setCity(''); resetCentres() }} className={fieldClass} />}
                {locationMessage && <p role="status" className="text-xs leading-5 text-stone-600">{locationMessage}</p>}
                {!domestic && selectedRegion?.code && <p className="text-xs leading-5 text-stone-600">Province code: {selectedRegion.code}</p>}
              </div>
              {deliveryMode === 'home' && <div className="min-w-0 space-y-2">
                <label htmlFor="delivery-city" className="text-sm font-medium text-[#292521]">City or town</label>
                <DeliveryCityInput key={`${countryCode}:${state}`} countryCode={countryCode} region={state} value={city} onChange={value => { setCity(value); setQuote(null); setError(''); setCarrierUnavailable(false) }} className={fieldClass} />
              </div>}
            </div>

            {!domestic && !locationsLoading && !selectedRegion?.code && (regions.length === 0 || !!state) && <div className="space-y-2">
              <label htmlFor="delivery-province-code" className="text-sm font-medium text-[#292521]">State / province code <span className="font-normal text-stone-500">(optional)</span></label>
              <input id="delivery-province-code" maxLength={10} value={provinceCode} onChange={event => setProvinceCode(event.target.value.toUpperCase())} aria-describedby="delivery-province-help" className={fieldClass} />
              <p id="delivery-province-help" className="text-xs leading-5 text-stone-600">Use your address’s state or province code, if required. Choosing a listed region fills this automatically.</p>
            </div>}

            {domestic && state && (deliveryMode === 'home' || centres.length > 0) && <DeliveryPinPicker key={pinKey} home={deliveryMode === 'home'} pin={pin} onChange={changePin} />}
            {quoteEndpoint === '/api/member/award/delivery' && <div className="space-y-2">
              <label htmlFor="delivery-coupon-code" className="text-sm font-medium text-[#292521]">Discount code <span className="font-normal text-stone-500">(optional)</span></label>
              <input id="delivery-coupon-code" autoComplete="off" maxLength={40} value={couponCode} onChange={event => { setCouponCode(event.target.value); setQuote(null) }} placeholder="Enter your code" className={fieldClass} />
              <p className="text-xs leading-5 text-stone-600">TOP100GIG gives eligible GIG deliveries 50% off. The discounted total is confirmed with your quote.</p>
            </div>}
            {deliveryMode === 'home' ? <div className="space-y-2">
              <label htmlFor="delivery-postal-code" className="text-sm font-medium text-[#292521]">Postal code <span className="font-normal text-stone-500">(optional)</span></label>
              <input id="delivery-postal-code" autoComplete="postal-code" maxLength={32} value={postalCode} onChange={(event) => setPostalCode(event.target.value)} className={fieldClass} />
            </div> : <div className="space-y-3">
              <button type="button" onClick={() => void findCentres()} disabled={!state} className={secondaryActionClass}>
                {centresLoading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {centresLoading ? 'Finding centres…' : centreError ? 'Retry finding centres' : 'Find GIG centres'}
              </button>
              {centreError && !showOsunLocations && (
                <p role="status" className="text-sm leading-6 text-stone-600">
                  {centres.length > 0 ? 'Showing centres from your last search. Retry to refresh the list.' : centreError}
                </p>
              )}
              {noCentres && !showOsunLocations && <p role="status" className="text-sm leading-6 text-stone-600">GIG returned no results for online collection in {state}. Check GIG’s location directory or ask Top100 for help.</p>}
              {centres.length > 0 && (
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-medium text-[#292521]">Choose a GIG collection centre for {state}</legend>
                  <div className="grid max-h-[24rem] gap-2 overflow-y-auto overscroll-contain p-1">
                    {orderedCentres.map(({ centre, km }) => {
                      const checked = String(centre.id) === serviceCentreId
                      const published = state === 'Osun' ? osunLocations.find(location => location.match.test(centre.name)) : undefined
                      const name = published?.name || centre.name
                      const address = published?.address || centre.address
                      return (
                        <label key={centre.id} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-[10px] border px-3 py-3 focus-within:ring-2 focus-within:ring-orange-500 ${checked ? 'border-orange-500 bg-orange-50' : 'border-stone-300 bg-white'}`}>
                          <input type="radio" name="delivery-centre" value={centre.id} required checked={checked} onChange={() => setServiceCentreId(String(centre.id))} className="mt-0.5 size-4 shrink-0 accent-orange-700" />
                          <span className="min-w-0 break-words">
                            <span className="block text-sm font-medium leading-snug">{name || address}</span>
                            {Number.isFinite(km) && <span className="block text-xs text-stone-600">{km.toFixed(1)} km straight-line distance</span>}
                            {name && address && address !== name && <span className="mt-1 block text-sm font-normal leading-snug text-stone-600">{address}</span>}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </div>}

            {iwoDelivery && deliveryMode === 'home' && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm leading-6 text-stone-700">For doorstep delivery to Iwo, request a manual quote through GIG Osogbo.</p>
                <button type="button" onClick={() => setManualIwo(true)} className={actionClass}>Request doorstep delivery to Iwo</button>
              </div>
            )}

            {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800">{error}</p> : null}

            {needsDeliveryHelp && !quoteUnavailable && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                {domestic && <div className="flex flex-wrap items-center gap-2">
                  {deliveryMode === 'home' && state ? (
                    <button type="button" className={secondaryActionClass} onClick={() => { chooseDeliveryMode('service_centre'); void findCentres() }}>Find collection centres in {state}</button>
                  ) : deliveryMode === 'service_centre' ? (
                    <button type="button" className={secondaryActionClass} onClick={() => chooseDeliveryMode('home')}>Try home delivery</button>
                  ) : null}
                  {deliveryMode === 'service_centre' && iwoDelivery && <button type="button" className={secondaryActionClass} onClick={() => setManualIwo(true)}>Request doorstep delivery to Iwo</button>}
                </div>}
                {domestic && deliveryMode === 'service_centre' && (
                  <div className="space-y-2 text-sm leading-6 text-stone-700">
                    {showOsunLocations && (
                      <>
                        <p role="status">GIG lists these Osun locations. Ask Top100 to confirm collection before travelling.</p>
                        <ul className="space-y-2">
                          {osunLocations.map(location => (
                            <li key={location.name}><span className="block font-medium">{location.name}</span>{location.address}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    <a href="https://giglogistics.com/locations/" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-orange-800 underline underline-offset-4">View GIG locations</a>
                  </div>
                )}
                {renderQuoteNextStep ? renderQuoteNextStep(draft, null) : (
                  <a href={deliveryHelpHref} className="inline-flex min-h-11 items-center text-sm font-medium text-orange-800 underline underline-offset-4">Contact Top100 for delivery help</a>
                )}
              </div>
            )}
            {quoteUnavailable ? (renderQuoteNextStep ? renderQuoteNextStep(draft, null) : <a className={`${actionClass} delivery-manual-quote`} href={`mailto:nigeriatop100@gmail.com?subject=${encodeURIComponent(`Award delivery quote to ${country}`)}`}>Request a delivery quote</a>) : (deliveryMode === 'home' || centres.length > 0) && <button type="submit" disabled={deliveryMode === 'service_centre' && !selectedCentre} className={actionClass}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MapPin className="h-4 w-4" aria-hidden="true" />}
              {loading ? 'Checking delivery cost…' : 'Check delivery cost'}
            </button>}
            </>}
          </fieldset>
          {!manualInternational && <p className="mt-4 text-xs leading-5 text-stone-600">{quoteDisclaimer ?? (quoteEndpoint === '/api/member/award/delivery-quote' ? 'This check does not save your address, take payment or book delivery. Prices can change before delivery is arranged.' : 'Your destination is saved with this quote. No payment is taken and delivery is not booked until you confirm payment.')}</p>}
        </form>
        {domestic && <button type="button" disabled={loading || centresLoading} className={secondaryActionClass + ' mt-4'} onClick={() => setAssisted(true)}>Ask Top100 to arrange delivery or view my request</button>}
      </div>
    </section>
  )
}
