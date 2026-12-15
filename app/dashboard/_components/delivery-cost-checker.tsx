'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, LoaderCircle, MapPin, Truck } from 'lucide-react'
import Link from 'next/link'

import { nigeriaStates } from '@/lib/awards/locations'
import type { DeliveryMode } from '@/lib/courier/types'
import { deliveryCountry, type DeliveryPreviewQuote, type DoorstepRate, type RequestedRate } from '@/lib/awards/delivery-preview'
import { isIwoDelivery } from '@/lib/festival/iwo-dispatch'
import { DeliveryAssistance } from './delivery-assistance'
import { ContinueToAwardDelivery } from './continue-to-award-delivery'
import { DeliveryPinPicker, distanceKm } from './delivery-pin'
import { isWithinDeliveryPinBounds, type DeliveryPin } from '@/lib/awards/delivery-pin'
import { DeliveryCountry } from './delivery-country'
import { DeliveryCityInput } from './delivery-city-input'
import { assistanceNames } from '@/lib/awards/delivery/assistance'
import type { ComparisonChoice, DeliveryComparison } from '@/lib/awards/delivery/comparison'
import type { DeliveryLocationOptions } from '@/lib/awards/delivery-locations'
import type { AssistanceCarrier, AssistanceOffer } from '@/lib/awards/delivery/assistance'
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
  requestedRate?: RequestedRate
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
  initialAssistanceCarrier,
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
  initialAssistanceCarrier?: AssistanceCarrier
}) {
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(initialDraft?.deliveryMode ?? 'home')
  const [country, setCountry] = useState(initialDraft?.country ?? (standalone ? '' : 'Nigeria'))
  const [flowStep, setFlowStep] = useState<'country' | 'options' | 'details'>(initialDraft ? 'details' : 'country')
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
  const [assisted, setAssisted] = useState<AssistanceCarrier | null>(initialAssistanceCarrier ?? null)
  const [offers, setOffers] = useState<AssistanceOffer[]>([])
  const [alternate, setAlternate] = useState(true)
  const [services, setServices] = useState<DoorstepRate[] | null>(null)
  const [chosenRate, setChosenRate] = useState<RequestedRate | undefined>(initialDraft?.requestedRate)
  const [contactName, setContactName] = useState(initialDraft?.recipientName ?? recipientName ?? '')
  const [contactPhone, setContactPhone] = useState(initialDraft?.phone ?? '')
  const [couponCode, setCouponCode] = useState('')
  const [carrierUnavailable, setCarrierUnavailable] = useState(false)
  const [comparison, setComparison] = useState<DeliveryComparison | null>(null)
  const checkoutComparison = nigeriaOnly && quoteEndpoint === '/api/member/award/delivery'
  const [otherCentre, setOtherCentre] = useState('')
  const [error, setError] = useState('')
  const [pinRejected, setPinRejected] = useState(false)
  const [loading, setLoading] = useState(false)
  const [locationData, setLocationData] = useState<{ countryCode: string; options: DeliveryLocationOptions } | null>(null)
  const [locationError, setLocationError] = useState<{ countryCode: string; message: string } | null>(null)
  const busy = useRef(false)
  const quoteRef = useRef<HTMLHeadingElement>(null)
  const formTitleRef = useRef<HTMLHeadingElement>(null)
  const carrierOptionsRef = useRef<HTMLHeadingElement>(null)
  const quoteFormId = useId()
  const returningFromAssistance = useRef(false)
  const editingQuote = useRef(false)
  const selectedCountry = nigeriaOnly ? 'Nigeria' : country
  const countryCode = selectedCountry ? deliveryCountry(selectedCountry)?.code ?? 'NG' : ''
  const domestic = countryCode === 'NG'
  const manualInternational = !domestic && Boolean(internationalRequestHref)
  const options = locationData?.countryCode === countryCode ? locationData.options : null
  const locationMessage = locationError?.countryCode === countryCode ? locationError.message : ''
  const locationsLoading = !options && !locationMessage
  const regions = domestic ? nigeriaStates.map(item => ({ name: item.name, code: item.code })) : options?.regions ?? []
  const selectedRegion = regions.find(region => region.name === state)
  const quoteUnavailable = !domestic && !!options?.quoteCountries && !options.quoteCountries.includes(countryCode)
  const pinKey = JSON.stringify([deliveryMode, countryCode, state, city.trim(), addressLine1.trim()])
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
    ...(allowAlternate && alternate ? { provider: 'shipbubble', requestedRate: chosenRate, recipientName: contactName, phone: contactPhone } : {}),
  }
  const orderedCentres = centres.map(centre => ({ centre, km: pin ? distanceKm(pin, centre.latitude, centre.longitude) : Infinity }))
  if (pin) orderedCentres.sort((a, b) => a.km - b.km)
  const canSortCentres = centres.some(({ latitude, longitude }) =>
    latitude !== undefined && longitude !== undefined && isWithinDeliveryPinBounds({ latitude, longitude }))
  const changePin = (point: DeliveryPin | null) => {
    setLocationPin(point ? { key: pinKey, point } : null)
    setQuote(null)
    setError('')
    setPinRejected(false)
  }
  useEffect(() => {
    if (!selectedCountry || manualInternational) return
    const controller = new AbortController()
    fetch(`/api/member/award/delivery-options?${new URLSearchParams({ countryCode })}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => { const body = await response.json(); if (!response.ok || !Array.isArray(body.regions)) throw new Error('Unavailable'); return body as DeliveryLocationOptions })
      .then(data => { if (!controller.signal.aborted) { setLocationData({ countryCode, options: data }); setLocationError(null) } })
      .catch(() => { if (!controller.signal.aborted) setLocationError({ countryCode, message: 'Location choices could not be loaded. You can enter your region and city manually.' }) })
    return () => controller.abort()
  }, [countryCode, manualInternational, selectedCountry])

  useEffect(() => {
    const heading = quote || services || comparison ? quoteRef.current : editingQuote.current ? formTitleRef.current : null
    if (!heading) return
    editingQuote.current = false
    heading.focus({ preventScroll: true })
    heading.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [quote, services, comparison])

  useEffect(() => {
    if (assisted) return
    if (returningFromAssistance.current) {
      returningFromAssistance.current = false
      carrierOptionsRef.current?.focus()
    }
    const controller = new AbortController()
    fetch('/api/member/award/delivery-assistance?offers=1', { cache: 'no-store', signal: controller.signal })
      .then(async response => response.ok ? (await response.json()).offers : null)
      .then(data => { if (!controller.signal.aborted && Array.isArray(data)) setOffers(data) })
      .catch(() => { /* The individual quote forms still show their current status. */ })
    return () => controller.abort()
  }, [assisted])

  function resetCentres() {
    setCentres([])
    setServiceCentreId('')
    setCentresLoaded(false)
    setCentreError('')
  }

  function changeCountry(value: string) {
    setQuote(null)
    setError('')
    setCarrierUnavailable(false)
    setCountry(value)
    setLocationError(null)
    setState('')
    setProvinceCode('')
    setCity('')
    setAddressLine1('')
    setAddressLine2('')
    setPostalCode('')
    setDeliveryMode('home')
    setAlternate(false)
    resetCentres()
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

  async function compareDelivery(choice?: ComparisonChoice, pickupId?: number) {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setError('')
    try {
      const contact = typeof quoteFields === 'function' ? quoteFields(draft) : quoteFields
      const base = { recipientName: contact?.recipientName, phone: contact?.phone, city, state,
        addressLine1, addressLine2, postalCode, country: 'Nigeria', countryCode: 'NG' }
      const mode = choice ? (choice.centreId ? 'service_centre' : 'home') : deliveryMode
      const address = { ...base, deliveryMode: mode, ...(mode === 'service_centre'
        ? { serviceCentreId: choice?.centreId ?? Number(serviceCentreId) }
        : { ...(pin && choice?.provider !== 'dhl' ? { pin } : {}), ...(choice && choice.provider !== 'dhl' ? { provider: choice.provider, requestedRate: choice.rate } : {}) }) }
      const postal = choice?.provider === 'nipost'
      const payload = postal ? { action: 'nipost_api_quote', expectedAmountMinor: choice.amountMinor,
        recipient: { recipientName: base.recipientName, phone: base.phone, city, state, postalCode,
          countryCode: 'NG', carrier: 'nipost', preference: 'home', address: [addressLine1, addressLine2].filter(Boolean).join(', ') } }
        : choice ? { ...address, expectedAmountMinor: choice.amountMinor } : { address, pickupId }
      const response = await fetch(postal ? '/api/member/award/delivery-assistance' : choice?.provider === 'dhl' ? '/api/member/award/delivery/dhl?scope=domestic' : choice ? quoteEndpoint : '/api/member/award/delivery/compare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Could not check delivery prices.')
      if (postal && result.deliveryId) { window.location.assign('/dashboard/me/award/delivery'); return }
      if (choice) {
        if (!result.delivery || result.quote?.amountMinor !== choice.amountMinor) throw new Error('Refresh prices before choosing this delivery.')
        onQuoted?.(result.quote, result)
      } else {
        if (!Array.isArray(result.choices) || !Array.isArray(result.centres)) throw new Error('Delivery prices could not be loaded.')
        setComparison(result)
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Delivery prices could not be loaded.') }
    finally { busy.current = false; setLoading(false) }
  }

  async function requestQuote(rate?: DoorstepRate) {
    if (quoteUnavailable || manualInternational) return
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setCarrierUnavailable(false)
    setError('')
    setQuote(null)
    setPinRejected(false)
    try {
      const extraFields = typeof quoteFields === 'function' ? quoteFields(draft) : quoteFields ?? {}
      const comparing = allowAlternate && alternate && !rate
      const readOnly = comparing || preview
      const contact = preview ? { recipientName: contactName, phone: contactPhone }
        : { recipientName: extraFields.recipientName, phone: extraFields.phone }
      const requestedRate = rate && { courierId: rate.courierId, serviceCode: rate.serviceCode, amountMinor: rate.amountMinor }
      const response = await fetch(comparing ? '/api/member/award/delivery-quote' : quoteEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({
          deliveryMode, state, country: selectedCountry, countryCode, provinceCode,
          ...(deliveryMode === 'home'
            ? { city, addressLine1, addressLine2, postalCode, ...(domestic && pin ? { pin } : {}),
                ...(allowAlternate ? { provider: alternate ? 'shipbubble' : 'gig' } : {}),
                ...(requestedRate ? { requestedRate } : {}),
                ...(allowAlternate && readOnly && alternate ? { contact } : {}) }
            : { serviceCentreId: Number(serviceCentreId) }),
          ...(comparing ? {} : extraFields),
          ...(quoteEndpoint === '/api/member/award/delivery' && !comparing && couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
        }),
      }).catch(() => {
        setCarrierUnavailable(true)
        throw new Error('We could not check delivery prices right now. Please try again.')
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setCarrierUnavailable(response.status >= 500 || quoteRecoveryCodes.has(body.code))
        setPinRejected(body.code === 'pin_state_mismatch' || (Boolean(pin) && body.code === 'outside_nigeria'))
        throw new Error(body.message || 'We could not calculate delivery. Please try again.')
      }
      if (!body.quote || !Number.isSafeInteger(body.quote.amountMinor) || body.quote.amountMinor <= 0 || body.quote.currency !== 'NGN') {
        setCarrierUnavailable(true)
        throw new Error('The courier could not confirm a delivery price. Please try again.')
      }
      const nextQuote = body.quote as DeliveryPreviewQuote
      if (comparing) {
        if (!nextQuote.services?.length) throw new Error('No courier returned a doorstep price for this address.')
        setServices(nextQuote.services)
        return
      }
      setServices(null)
      setChosenRate(requestedRate)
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
  const carrierOptionClass = 'flex min-h-12 flex-col justify-center rounded-xl border border-stone-300 px-4 py-2 text-left text-sm font-medium text-stone-800 hover:border-orange-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 disabled:opacity-50'
  const noCentres = centresLoaded && !centreError && centres.length === 0
  const showOsunLocations = deliveryMode === 'service_centre' && state === 'Osun' && !centres.length && (Boolean(centreError) || noCentres)
  const needsDeliveryHelp = carrierUnavailable || Boolean(centreError) || noCentres
  const iwoDelivery = isIwoDelivery(countryCode, state, city)


  function offerLabel(carrier: AssistanceOffer['carrier'], fallback: string) {
    const offer = offers.find(item => item.carrier === carrier)
    if (!offer) return fallback
    const handoff = offer.preference === 'service_centre' ? 'Pickup' : 'Doorstep'
    const destination = offer.route_description || [offer.address, offer.city, offer.state].filter(Boolean).join(', ')
    if (offer.status === 'requested') return ['Quote requested', handoff, destination].filter(Boolean).join(' · ')
    if (offer.amount_minor) return [money(offer.amount_minor, 'NGN'), handoff, destination].filter(Boolean).join(' · ')
    return fallback
  }

  if (assisted) {
    const fields = typeof quoteFields === 'function' ? quoteFields(draft) : quoteFields
    return <DeliveryAssistance draft={draft} carrier={assisted} recipientName={String(fields?.recipientName || recipientName || contactName)} phone={String(fields?.phone || contactPhone)} onBack={() => {
      returningFromAssistance.current = true
      setAssisted(null)
    }} />
  }
  if (comparison) return <section className="max-w-2xl space-y-4">
    <h2 ref={quoteRef} tabIndex={-1} className="text-xl font-semibold">Choose your delivery</h2>
    <p>{[addressLine1, addressLine2, city, state].filter(Boolean).join(', ')}</p>
    <p className="text-sm text-stone-600">Prices include the Top100 delivery fee. Check the handoff location before choosing.</p>
    {comparison.choices.map(choice => <button type="button" disabled={loading}
      key={JSON.stringify([choice.provider, choice.centreId, choice.rate])} onClick={() => void compareDelivery(choice)}
      className={carrierOptionClass + ' w-full'}>
      <span>{choice.courier} · {choice.centreId ? 'Terminal pickup' : 'Doorstep'} · {money(choice.amountMinor, 'NGN')}</span>
      <span className="font-normal">{choice.destination}</span>
      {choice.eta && <span className="font-normal">{choice.eta}</span>}
    </button>)}
    {!comparison.choices.length && <p role="status">No instant price is available for this search. Review your courier offers below or request a quote.</p>}
    {comparison.centres.length > 0 && <div className="space-y-2">
      <label className="block text-sm">Check another pickup location<select className={fieldClass} value={otherCentre} disabled={loading} onChange={e => setOtherCentre(e.target.value)}>
        <option value="">Choose a terminal</option>{comparison.centres.map(c => <option value={c.id} key={c.id}>{c.name} · {c.address}</option>)}
      </select></label>
      <button type="button" disabled={loading || !otherCentre} className={secondaryActionClass} onClick={() => void compareDelivery(undefined, Number(otherCentre))}>Check this pickup price</button>
    </div>}
    <h3 className="font-semibold">Request or review a courier quote</h3>
    <p className="text-sm">Choose a courier and tell us where you want to receive the plaque. Confirmed offers appear here.</p>
    <div className="grid gap-2 sm:grid-cols-2">{(['gig_counter','fedex_counter','dhl_counter','nipost','guo'] as const).map(carrier =>
      <button key={carrier} disabled={loading} type="button" className={carrierOptionClass} onClick={() => setAssisted(carrier)}>
        <span>{assistanceNames[carrier]}</span><span>{offerLabel(carrier, 'Request a quote')}</span>
      </button>)}</div>
    {error && <p role="alert">{error}</p>}
    <button disabled={loading} type="button" className={secondaryActionClass} onClick={() => void compareDelivery()}>Refresh prices</button>
    <button disabled={loading} type="button" className={secondaryActionClass} onClick={() => { setComparison(null); setOtherCentre(''); setError('') }}>Edit address or delivery method</button>
  </section>

  if (services) return <section className="max-w-xl space-y-4">
    <h2 ref={quoteRef} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold">Choose a doorstep courier</h2>
    <p className="text-sm">{[addressLine1, city, state].filter(Boolean).join(', ')}</p>
    {services.map(service => <button key={JSON.stringify([service.courierId, service.serviceCode, service.amountMinor])} type="button"
      disabled={loading} onClick={() => void requestQuote(service)} className={carrierOptionClass + ' w-full'}>
      <span>{service.courierName} · {money(service.amountMinor, 'NGN')}</span>
      {service.deliveryEta && <span className="text-xs">{service.deliveryEta}</span>}
      {chosenRate?.courierId === service.courierId && chosenRate.serviceCode === service.serviceCode &&
        chosenRate.amountMinor === service.amountMinor && <span className="text-xs">Previously selected</span>}
    </button>)}
    {loading && <p role="status">Confirming the selected price…</p>}
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={loading} className={secondaryActionClass} onClick={() => {
      editingQuote.current = true
      setServices(null)
      setError('')
    }}>Back to address and prices</button>
  </section>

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

        {standalone && <p className="mt-6 text-xs font-medium text-stone-500" aria-live="polite">
          Step {flowStep === 'country' ? '1' : flowStep === 'options' ? '2' : '3'} of 3 · {flowStep === 'country' ? 'Choose a country' : flowStep === 'options' ? 'Choose delivery' : 'Enter delivery details'}
        </p>}

        {standalone && flowStep === 'country' && <section aria-labelledby="delivery-country-step-title" className="mt-3 space-y-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <div>
            <h3 id="delivery-country-step-title" className="text-lg font-semibold tracking-tight">Where should we send your award?</h3>
            <p className="mt-1 text-sm leading-6 text-stone-600">Choose the country receiving your award. We’ll show delivery options for that destination.</p>
          </div>
          <DeliveryCountry value={country} onChange={changeCountry} />
          <button type="button" disabled={!country} className={actionClass} onClick={() => setFlowStep('options')}>
            Continue to delivery options
          </button>
        </section>}

        {(!standalone || flowStep === 'options') && <section aria-labelledby="delivery-couriers" className="mt-6 space-y-3">
          {standalone && <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="delivery-couriers" ref={carrierOptionsRef} tabIndex={-1} className="text-lg font-semibold tracking-tight">Choose a delivery option for {selectedCountry}</h3>
            <button type="button" className="min-h-11 text-sm font-medium text-orange-800 underline underline-offset-4" onClick={() => setFlowStep('country')}>Change country</button>
          </div>}
          {!standalone && <h3 id="delivery-couriers" ref={carrierOptionsRef} tabIndex={-1} className="text-sm font-semibold">Delivery options</h3>}
          {standalone && <p className="text-sm leading-6 text-stone-600">{domestic ? 'GIG Logistics and GUO Logistics deliver within Nigeria. Choose a courier to continue.' : `GIG Logistics and GUO Logistics are not available for delivery to ${selectedCountry}. Choose an available international option.`}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {!manualInternational && (standalone ? <>
              <button type="button" className={carrierOptionClass + ' border-orange-400 bg-orange-50'} onClick={() => { setAlternate(false); setFlowStep('details') }}>
                <span className="font-medium text-orange-950">GIG Logistics</span>
                <span className="text-xs font-normal text-stone-600">Get a delivery estimate</span>
              </button>
              {domestic && allowAlternate && <button type="button" className={carrierOptionClass} onClick={() => { setAlternate(true); setFlowStep('details') }}>
                <span>Compare doorstep couriers</span>
                <span className="text-xs font-normal text-stone-600">Compare available prices</span>
              </button>}
            </> : <a href={'#' + quoteFormId} className={carrierOptionClass + ' border-orange-400 bg-orange-50'}>
              <span className="font-medium text-orange-950">{checkoutComparison ? 'Compare doorstep and pickup prices' : allowAlternate && alternate ? 'Compare doorstep couriers' : 'GIG Logistics'}</span>
              <span className="text-xs text-orange-950">Check prices below</span>
            </a>)}
            <button type="button" disabled={loading || centresLoading} className={carrierOptionClass} onClick={() => setAssisted('nipost')}>
              <span>NIPOST</span><span className="text-xs font-normal text-stone-600">{offerLabel('nipost', 'Check postage or request a quote')}</span>
            </button>
            {domestic && <button type="button" disabled={loading || centresLoading} className={carrierOptionClass} onClick={() => setAssisted('guo')}>
              <span>GUO Logistics</span><span className="text-xs font-normal text-stone-600">{offerLabel('guo', 'Request a Nigerian delivery quote')}</span>
            </button>}
            {domestic && <button type="button" className={carrierOptionClass} disabled={loading} onClick={() => setAssisted('dhl_counter')}><span>DHL Express · Nigeria</span><span>{offerLabel('dhl_counter', 'Request a quote')}</span></button>}
            {manualInternational && <>
              <button type="button" className={carrierOptionClass} disabled={loading} onClick={() => setAssisted('gig_counter')}><span>GIG Logistics</span><span>{offerLabel('gig_counter', 'Request a quote')}</span></button>
              <button type="button" className={carrierOptionClass} disabled={loading} onClick={() => setAssisted('fedex_counter')}><span>FedEx</span><span>{offerLabel('fedex_counter', 'Request a quote')}</span></button>
            </>}
            {internationalRequestHref && <Link href={manualInternational ? `${internationalRequestHref}?country=${countryCode}` : internationalRequestHref} className={carrierOptionClass}>
              <span>DHL Express</span><span className="text-xs font-normal text-stone-600">{manualInternational ? 'Enter international delivery details' : 'Check international shipping'}</span>
            </Link>}
          </div>
        </section>}
        {standalone && flowStep === 'details' && <div className="mt-6 space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Delivery country</p>
              <p className="mt-1 font-medium text-[#171412]">{selectedCountry}</p>
            </div>
            <button type="button" className="min-h-11 text-sm font-medium text-orange-800 underline underline-offset-4" onClick={() => setFlowStep('options')}>Back to delivery options</button>
          </div>
          <button type="button" className="min-h-11 text-sm font-medium text-stone-600 underline underline-offset-4" onClick={() => setFlowStep('country')}>Change country</button>
        </div>}
        {(!standalone || flowStep === 'details') && <form id={quoteFormId} tabIndex={-1} onSubmit={event => { event.preventDefault(); if (checkoutComparison) void compareDelivery(); else void requestQuote() }} onChange={() => { setQuote(null); setError(''); setCarrierUnavailable(false) }} className="mt-7 scroll-mt-24">
          <fieldset disabled={loading || centresLoading} className="min-w-0 space-y-5 disabled:opacity-70">
            <legend className="sr-only">Delivery destination and method</legend>
            {!nigeriaOnly && !standalone ? <DeliveryCountry value={country} onChange={changeCountry} /> : nigeriaOnly ? <div className="space-y-2">
              <span className="block text-sm font-medium text-[#292521]">Country</span>
              <div className="flex min-h-12 items-center rounded-xl border border-stone-300 bg-stone-50 px-3 text-base text-[#171412]">Nigeria</div>
              <p className="text-xs leading-5 text-stone-600">Online award delivery checkout is currently available within Nigeria.</p>
            </div> : null}
            {manualInternational ? (
              <p className="text-sm leading-6 text-stone-700">Select DHL Express or NIPOST above to check delivery to {country}.</p>
            ) : <>
            {options?.quoteCountries && <div className="delivery-coverage">
              {quoteUnavailable && <p role="status">GIG automatic pricing is not enabled for {country} on our account. {!renderQuoteNextStep && <button type="button" onClick={() => setAssisted('nipost')}>Request a NIPOST quote</button>}</p>}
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
            {allowAlternate && !checkoutComparison && <div className="space-y-2">
              <label className="block text-sm font-medium">Doorstep courier<select className={fieldClass} value={alternate ? 'alternate' : 'default'} onChange={e => setAlternate(e.target.value === 'alternate')}>
                <option value="default">GIG Logistics</option>
                <option value="alternate">Compare available Shipbubble couriers</option>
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
              {domestic && state && canSortCentres && <DeliveryPinPicker key={pinKey} home={false} pin={pin} state={state} onChange={changePin} />}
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
                <p className="text-sm leading-6 text-stone-700">You can request a courier-confirmed doorstep quote for this address in Iwo.</p>
                <button type="button" onClick={() => setAssisted('gig_counter')} className={actionClass}>Request doorstep delivery to Iwo</button>
              </div>
            )}

            {domestic && state && deliveryMode === 'home' &&
              <DeliveryPinPicker key={pinKey} home pin={pin} state={state} onChange={changePin} />}
            {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800">
              <p role="alert">{error}</p>
              {pinRejected && pin && <button type="button" className="min-h-11 font-medium underline underline-offset-4" onClick={() => changePin(null)}>Remove pin and use street address</button>}
            </div> : null}

            {needsDeliveryHelp && !quoteUnavailable && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                {domestic && <div className="flex flex-wrap items-center gap-2">
                  {deliveryMode === 'home' && state ? (
                    <button type="button" className={secondaryActionClass} onClick={() => { chooseDeliveryMode('service_centre'); void findCentres() }}>Find collection centres in {state}</button>
                  ) : deliveryMode === 'service_centre' ? (
                    <button type="button" className={secondaryActionClass} onClick={() => chooseDeliveryMode('home')}>Try home delivery</button>
                  ) : null}
                  {deliveryMode === 'service_centre' && iwoDelivery && <button type="button" className={secondaryActionClass} onClick={() => setAssisted('gig_counter')}>Request doorstep delivery to Iwo</button>}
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
                  <button type="button" className={secondaryActionClass} onClick={() => setAssisted(domestic ? 'gig_counter' : 'nipost')}>Request a courier quote</button>
                )}
              </div>
            )}
            {quoteUnavailable ? (renderQuoteNextStep ? renderQuoteNextStep(draft, null) : <button type="button" className={actionClass} onClick={() => setAssisted('nipost')}>Request a delivery quote</button>) : (deliveryMode === 'home' || centres.length > 0) && <button type="submit" disabled={deliveryMode === 'service_centre' && !selectedCentre} className={actionClass}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <MapPin className="h-4 w-4" aria-hidden="true" />}
              {loading ? 'Checking delivery cost…' : checkoutComparison ? 'Compare delivery prices' : 'Check delivery cost'}
            </button>}
            </>}
          </fieldset>
          {!manualInternational && <p className="mt-4 text-xs leading-5 text-stone-600">{quoteDisclaimer ?? (quoteEndpoint === '/api/member/award/delivery-quote' ? 'This check does not save your address, take payment or book delivery. Prices can change before delivery is arranged.' : 'Your destination is saved with this quote. No payment is taken and delivery is not booked until you confirm payment.')}</p>}
        </form>}
        {(!standalone || flowStep === 'details') && domestic && <button type="button" disabled={loading || centresLoading} className={secondaryActionClass + ' mt-4'} onClick={() => setAssisted('local')}>Ask Top100 to arrange delivery or view my request</button>}
      </div>
    </section>
  )
}
