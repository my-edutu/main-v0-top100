import { createAdminClient } from '@/lib/supabase/server'
import { getAwardPaymentView } from '@/lib/awards/payment-server'
import { memberDeliveryPriceKobo } from '@/lib/awards/money'
import { getCourier } from '@/lib/courier'
import { isNigerianCoordinate } from '@/lib/geocoding/geoapify'
import { bachsConfig } from '@/lib/payments/bachs/config'
import { buildCheckoutRequest, createCheckoutSession, isDefinitiveNoSessionError } from '@/lib/payments/bachs/checkout'
import { verifyBachsAwardCheckout } from '@/lib/payments/bachs/settlement'
import { BACHS_DELIVERY_PAYMENT_LINK } from '@/lib/payments/bachs/payment-links'
import type { CreateCheckoutInput } from '@/lib/payments/bachs/types'
import { quoteDomestic, serviceDetails, type DomesticDestination, type CounterDestination, type NipostApiDestination, type DhlDestination } from '@/lib/awards/domestic-couriers'
import { isShipbubbleConfigured, shipbubbleCourier } from '@/lib/courier/shipbubble'
import { parseDeliveryQuoteInput, type DeliveryQuoteInput } from './schema'
import { bookNipost, isNipostMerchantEnabled, NipostBookingReview, quoteNipost } from '@/lib/courier/nipost-merchant'
import { bookDhl, dhlDomesticEnabled, quoteDomesticDhl, dhlInternationalEnabled, DhlRateChanged, quoteDhl } from '@/lib/courier/dhl'
import { internationalDispatchCountry, internationalDispatchSchema } from '@/lib/festival/international-dispatch'
import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import type { NipostQuoteRecipient } from './assistance'
import { DELIVERY_PURPOSE, type DeliveryOrderStatus, type DeliveryOrderView } from './types'
import { applyDeliveryCoupon } from './coupon'

// Supabase has no generated types for these service-only RPCs; keep the injectable adapter boundary local.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DeliveryDB = { from(table: string): any; rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: any }> }
export type DeliveryRow = {
  id: string; order_id: string; member_id: string; quote_input: DeliveryQuoteInput & { email: string }
  resolved_delivery: DomesticDestination | CounterDestination | NipostApiDestination | DhlDestination; amount_minor: number; currency: 'NGN'; expires_at: string
  carrier_quote?: Record<string, unknown> | null
  status: DeliveryOrderStatus; reference: string; checkout_id: string | null; checkout_url: string | null
  checkout_expires_at: string | null; checkout_request: string | null; charge_id: string | null
  payment_evidence?: Record<string, unknown> | null
  paid_at: string | null; waybill: string | null; tracking_url: string | null
  updated_at?: string
  nipost_dispatch_approved_at?: string | null
  tracking_status?: string | null; tracking_description?: string | null
  tracking_checked_at?: string | null; tracking_event_at?: string | null
}
export const EXTERNAL_DELIVERY_CHECKOUT_KIND = 'external_payment_link' as const
// The public Bachs link accepts whole-naira amounts from ₦1 to ₦1,000,000.
// Delivery quotes are stored in kobo, so keep the guard in the same unit.
const EXTERNAL_DELIVERY_MIN_MINOR = 100
const EXTERNAL_DELIVERY_MAX_MINOR = 100_000_000
type ExternalDeliveryCheckoutMarker = {
  kind: typeof EXTERNAL_DELIVERY_CHECKOUT_KIND
  version: 1
  provider: 'bachs'
  checkout_url: typeof BACHS_DELIVERY_PAYMENT_LINK
  purpose: typeof DELIVERY_PURPOSE
}
export class DeliveryError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message) }
}
const GIG_TRACKING_PAGE = 'https://giglogistics.com/track-shipment/'
function safeUrl(value: string | null): string | null {
  try { const url = new URL(value ?? ''); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null } catch { return null }
}
function gigTrackingUrl(value: string | null, waybill: string | null): string | null {
  const saved = safeUrl(value)
  if (saved && new URL(saved).pathname !== '/') return saved
  return waybill ? GIG_TRACKING_PAGE : saved
}
function deliveryTrackingUrl(row: Pick<DeliveryRow, 'waybill' | 'tracking_url' | 'resolved_delivery'>): string | null {
  const provider = (row.resolved_delivery as { provider?: string } | null)?.provider
  const isGig = !provider || provider === 'gig' || provider === 'gig_counter'
  return isGig ? gigTrackingUrl(row.tracking_url, row.waybill) : safeUrl(row.tracking_url)
}
export function buildExternalDeliveryCheckoutRequest(): string {
  const marker: ExternalDeliveryCheckoutMarker = {
    kind: EXTERNAL_DELIVERY_CHECKOUT_KIND,
    version: 1,
    provider: 'bachs',
    checkout_url: BACHS_DELIVERY_PAYMENT_LINK,
    purpose: DELIVERY_PURPOSE,
  }
  return JSON.stringify(marker)
}
export function isExternalDeliveryCheckout(row: Pick<DeliveryRow, 'checkout_url' | 'checkout_request'>): boolean {
  if (row.checkout_url !== BACHS_DELIVERY_PAYMENT_LINK || typeof row.checkout_request !== 'string') return false
  try {
    const marker = JSON.parse(row.checkout_request) as Partial<ExternalDeliveryCheckoutMarker>
    return marker.kind === EXTERNAL_DELIVERY_CHECKOUT_KIND && marker.version === 1 && marker.provider === 'bachs' && marker.checkout_url === BACHS_DELIVERY_PAYMENT_LINK && marker.purpose === DELIVERY_PURPOSE
  } catch {
    return false
  }
}
export function hasDeliveryPaymentEvidence(row: Pick<DeliveryRow, 'amount_minor' | 'checkout_id' | 'reference' | 'charge_id' | 'paid_at' | 'payment_evidence'>): boolean {
  const evidence = row.payment_evidence
  if (!row.checkout_id || !row.charge_id || !row.paid_at || !Number.isFinite(Date.parse(row.paid_at)) || !evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return false
  return evidence.status === 'paid' && evidence.purpose === DELIVERY_PURPOSE && evidence.checkout_id === row.checkout_id && evidence.reference === row.reference && evidence.charge_id === row.charge_id && Number(evidence.amount_minor) === Number(row.amount_minor)
}
function validateExternalDeliveryAmount(row: Pick<DeliveryRow, 'amount_minor'>) {
  const amountMinor = Number(row.amount_minor)
  if (!Number.isSafeInteger(amountMinor) || amountMinor < EXTERNAL_DELIVERY_MIN_MINOR || amountMinor > EXTERNAL_DELIVERY_MAX_MINOR)
    throw new DeliveryError(422, 'This delivery quote is outside the public payment link range of ₦1 to ₦1,000,000. Please request a new quote.')
}
export function deliveryView(row: DeliveryRow): DeliveryOrderView {
  const input = row.quote_input
  const pickup = row.resolved_delivery.provider === 'shipbubble' ? row.resolved_delivery : null
  const externalCheckout = isExternalDeliveryCheckout(row)
  const deliveryPaymentEvidence = hasDeliveryPaymentEvidence(row)
  const discount = row.carrier_quote?.top100gig as { originalAmountMinor?: unknown; discountMinor?: unknown; percent?: unknown } | undefined
  const status: DeliveryOrderStatus = row.status === 'creating' && externalCheckout
    ? 'open'
    : ['paid', 'booking', 'dispatched'].includes(row.status) && !deliveryPaymentEvidence
      ? 'needs_review'
      : row.status
  return {
    id: row.id, status, amountMinor: Number(row.amount_minor), currency: row.currency, expiresAt: row.expires_at,
    ...(discount && Number.isSafeInteger(discount.originalAmountMinor) && Number.isSafeInteger(discount.discountMinor) ? {
      originalAmountMinor: Number(discount.originalAmountMinor), discountMinor: Number(discount.discountMinor), discountPercent: 50,
    } : {}),
    ...(status === 'open' && externalCheckout && row.updated_at ? { paymentWindowEndsAt: new Date(Date.parse(row.updated_at) + 30 * 60_000).toISOString() } : {}),
    recipientName: input.recipientName, phone: input.phone, addressLine1: input.addressLine1, addressLine2: input.addressLine2 ?? '',
    city: input.city, state: input.state, country: input.country, postalCode: input.postalCode ?? '',
    ...(row.resolved_delivery.provider === 'nipost' ? { postalDispatchApprovedAt: row.nipost_dispatch_approved_at ?? null } : {}),
    ...(row.resolved_delivery.mode === 'home' && input.pin ? { pin: input.pin } : {}),
    ...serviceDetails(row.resolved_delivery), pickupDate: pickup?.pickupDate ?? null, pickupEtaTime: pickup?.pickupEtaTime ?? null,
    deliveryMode: row.resolved_delivery.mode, serviceCentreId: row.resolved_delivery.serviceCentreId,
    destination: row.resolved_delivery.formattedAddress || [input.addressLine1, input.city, input.state, input.country].filter(Boolean).join(', '),
    waybill: row.waybill, trackingUrl: deliveryTrackingUrl(row),
    trackingStatus: row.tracking_status ?? null,
    trackingDescription: row.tracking_description ?? null,
    trackingCheckedAt: row.tracking_checked_at ?? null,
    trackingEventAt: row.tracking_event_at ?? null,
    paidAt: deliveryPaymentEvidence ? row.paid_at : null,
    paymentReference: deliveryPaymentEvidence ? row.charge_id : null,
    paymentMode: externalCheckout ? 'external_link' : row.checkout_id ? 'provider' : undefined,
  }
}
function databaseError(error: { code?: string } | null) {
  if (error) throw new DeliveryError(error.code === 'P0001' ? 409 : 503,
    error.code === 'P0001' ? 'This delivery has changed or is not eligible for this action. Refresh to check its payment and delivery status.' : 'Delivery details are temporarily unavailable. Please try again shortly.')
}
async function rpc(db: DeliveryDB, name: string, args: Record<string, unknown>): Promise<DeliveryRow | null> {
  const result = await db.rpc(name, args); databaseError(result.error); return result.data
}
async function memberRow(memberId: string, db: DeliveryDB): Promise<DeliveryRow | null> {
  const { data, error } = await db.from('award_delivery_orders').select('*').eq('member_id', memberId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
  databaseError(error); return data
}
export async function readDelivery(memberId: string, db: DeliveryDB = createAdminClient()) {
  const row = await memberRow(memberId, db)
  if (row) return { delivery: deliveryView(row), includedDelivery: null }
  const { data: order, error } = await db.from('award_orders').select('status,award_payment_status,paid_at,paystack_reference,paystack_status,gig_waybill,gig_tracking_url,gig_tracking_status,gig_last_status,gig_tracking_checked_at,gig_tracking_event_at').eq('profile_id', memberId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
  databaseError(error)
  const included = order && order.status !== 'cancelled' && order.award_payment_status !== 'refunded' && order.paid_at && order.paystack_reference && ['paid', 'success', 'successful', 'succeeded', 'complete', 'completed', 'accepted'].includes(String(order.paystack_status ?? '').toLowerCase())
  return { delivery: null, includedDelivery: included ? {
    waybill: order.gig_waybill || null, trackingUrl: gigTrackingUrl(order.gig_tracking_url, order.gig_waybill || null),
    ...(order.gig_tracking_status ? { trackingStatus: order.gig_tracking_status } : {}),
    ...(order.gig_last_status ? { trackingDescription: order.gig_last_status } : {}),
    ...(order.gig_tracking_checked_at ? { trackingCheckedAt: order.gig_tracking_checked_at } : {}),
    ...(order.gig_tracking_event_at ? { trackingEventAt: order.gig_tracking_event_at } : {}),
  } : null }
}
async function requirePaidAward(memberId: string) {
  const payment = await getAwardPaymentView(memberId)
  if (payment.status !== 'paid' || !payment.confirmedPayment) throw new DeliveryError(409, 'Confirm your award fee payment before arranging delivery.')
}
function validateResolved(delivery: DomesticDestination) {
  if (delivery.provider === 'shipbubble') {
    if (delivery.mode !== 'home' || !delivery.selection?.requestToken || !delivery.selection.serviceCode || !delivery.selection.courierId)
      throw new DeliveryError(502, 'The dispatch service could not confirm this route.')
    return
  }
  if (!Number.isSafeInteger(delivery.stationId) || delivery.stationId <= 0 || !isNigerianCoordinate(delivery.latitude, delivery.longitude))
    throw new DeliveryError(502, 'GIG could not verify the delivery destination. Please try again.')
}
function verifySelectedPrice(expected: number | undefined, actual: number) {
  if (expected !== undefined && expected !== actual) throw new DeliveryError(409, 'The courier price changed. Compare prices again before choosing.', 'rate_changed')
}
export async function saveDeliveryQuote(member: { id: string; email?: string | null }, body: unknown, db: DeliveryDB = createAdminClient()) {
  let input: DeliveryQuoteInput
  let couponCode = ''
  try {
    const data: Record<string, unknown> = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {}
    couponCode = data && typeof data === 'object' && typeof data.couponCode === 'string' ? data.couponCode : ''
    const { couponCode: _couponCode, ...deliveryInput } = data
    input = parseDeliveryQuoteInput(deliveryInput)
  }
  catch (error) { throw new DeliveryError(400, error instanceof Error && !('issues' in error) ? error.message : 'Check the recipient, phone and delivery address.') }
  if (!member.email) throw new DeliveryError(409, 'Your account needs an email address before arranging delivery.')
  await requirePaidAward(member.id)
  const current = await memberRow(member.id, db)
  if (current && !['quoted', 'expired'].includes(current.status)) throw new DeliveryError(409, 'Check your existing delivery payment or shipment before changing the destination.')
  const quote = await quoteDomestic({ ...input, email: member.email })
  if (!quote.ok) throw new DeliveryError(quote.code === 'configuration' ? 503 : quote.code === 'carrier_error' ? 502 : 422, quote.reason, quote.code ?? 'quote_failed')
  const originalAmountMinor = memberDeliveryPriceKobo(quote.shippingKobo, quote.currency)
  if (originalAmountMinor === null) throw new DeliveryError(502, 'GIG did not return a valid naira delivery price.')
  verifySelectedPrice(input.expectedAmountMinor, originalAmountMinor)
  let amountMinor = originalAmountMinor
  let discountMinor = 0
  if (couponCode.trim()) {
    if (input.provider === 'shipbubble' || quote.delivery.provider === 'shipbubble')
      throw new DeliveryError(422, 'TOP100GIG is valid for GIG delivery only.', 'coupon_unavailable')
    try {
      const discounted = applyDeliveryCoupon(originalAmountMinor, couponCode)
      amountMinor = discounted.amountMinor
      discountMinor = discounted.discountMinor
    } catch { throw new DeliveryError(422, 'This delivery coupon is unavailable.', 'coupon_unavailable') }
  }
  validateResolved(quote.delivery)
  const rawQuote = quote.raw && typeof quote.raw === 'object' && !Array.isArray(quote.raw) ? quote.raw as Record<string, unknown> : { raw: quote.raw }
  const carrierQuote = discountMinor ? { ...rawQuote, top100gig: { originalAmountMinor, discountMinor, percent: 50 } } : quote.raw
  const row = await rpc(db, 'save_award_delivery_quote', { p_member: member.id, p_input: { ...input, email: member.email }, p_delivery: quote.delivery, p_amount: amountMinor, p_carrier: carrierQuote })
  if (!row) throw new DeliveryError(503, 'Your delivery quote could not be saved. Please try again.')
  return { delivery: deliveryView(row), quote: { amountMinor: Number(row.amount_minor), ...(discountMinor ? { originalAmountMinor, discountMinor, discountPercent: 50 } : {}), currency: 'NGN' as const, ...serviceDetails(row.resolved_delivery), deliveryMode: row.resolved_delivery.mode, destination: row.resolved_delivery.formattedAddress } }
}
export function priceNipostRecipient(recipient: Pick<NipostQuoteRecipient, 'recipientName' | 'address' | 'city' | 'state' | 'postalCode' | 'phone'>, email: string) {
  const [firstName, ...lastName] = recipient.recipientName.split(/\s+/)
  return quoteNipost({
    first_name: firstName, last_name: lastName.join(' '), street: recipient.address, street_line_2: '',
    city: recipient.city, state: recipient.state, country: 'NG', post_code: recipient.postalCode,
    phone: recipient.phone, email,
  })
}
export async function saveNipostDeliveryQuote(member: { id: string; email?: string | null }, recipient: NipostQuoteRecipient, db: DeliveryDB = createAdminClient(), expectedAmountMinor?: number) {
  if (!isNipostMerchantEnabled()) throw new DeliveryError(503, 'Online NIPOST quotes are unavailable. Request a quote from the dispatch team.')
  if (!member.email) throw new DeliveryError(409, 'Your account needs an email address before arranging delivery.')
  await requirePaidAward(member.id)
  const current = await memberRow(member.id, db)
  if (current && !['quoted', 'expired'].includes(current.status))
    throw new DeliveryError(409, 'Check your existing delivery payment or shipment before changing the destination.')

  const rate = await priceNipostRecipient(recipient, member.email).catch(() => null)
  if (!rate) throw new DeliveryError(502, 'NIPOST could not confirm a price. Check the address or ask the dispatch team for a quote.')
  const amountMinor = memberDeliveryPriceKobo(rate.selection.postageMinor)
  if (!amountMinor || amountMinor > EXTERNAL_DELIVERY_MAX_MINOR) throw new DeliveryError(502, 'NIPOST returned a price outside the delivery checkout range.')
  verifySelectedPrice(expectedAmountMinor, amountMinor)
  const input = {
    recipientName: recipient.recipientName, phone: recipient.phone, email: member.email,
    addressLine1: recipient.address, addressLine2: '', city: recipient.city, state: recipient.state,
    country: 'Nigeria', countryCode: 'NG', postalCode: recipient.postalCode, deliveryMode: 'home',
  }
  const destination: NipostApiDestination = {
    provider: 'nipost_api', mode: 'home',
    formattedAddress: [input.addressLine1, input.city, input.state, input.postalCode, input.country].join(', '),
    ...rate,
  }
  const row = await rpc(db, 'save_award_delivery_quote', {
    p_member: member.id, p_input: input, p_delivery: destination, p_amount: amountMinor,
    p_carrier: { provider: 'nipost_api', serviceCode: rate.selection.serviceCode, postageMinor: rate.selection.postageMinor },
  })
  if (!row) throw new DeliveryError(503, 'Your delivery quote could not be saved. Please try again.')
  return { deliveryId: row.id }
}

function checkoutInput(row: DeliveryRow): CreateCheckoutInput {
  return {
    orderId: row.id, attemptId: row.id, reference: row.reference, idempotencyKey: `award-delivery-${row.id}`, currency: 'NGN',
    purpose: DELIVERY_PURPOSE, deliveryAmountMinor: Number(row.amount_minor),
    customer: { email: row.quote_input.email, name: row.quote_input.recipientName, phoneNumber: row.quote_input.phone },
    successPath: '/dashboard/me/award/delivery?deliveryPayment=done', cancelPath: '/dashboard/me/award/delivery?deliveryPayment=cancelled',
    recover: true, ...(row.resolved_delivery.provider === 'dhl' ? { adaptivePricing: true } : {}),
  }
}

export function dhlCheckoutAvailable(domestic = false) {
  if (process.env.AWARD_DELIVERY_CHECKOUT_ENABLED !== 'true' || !(domestic ? dhlDomesticEnabled() : dhlInternationalEnabled())) return false
  try {
    const config = bachsConfig()
    return Boolean(config.awardWebhookSecret && config.organizationId && config.apiBaseUrl === 'https://api.bachs.io')
  } catch { return false }
}

function internationalAddressLines(street: string) {
  const lines: string[] = []
  let line = ''
  for (const word of street.split(/\s+/)) {
    if (word.length > 45) return []
    const joined = line ? line + ' ' + word : word
    if (joined.length > 45) { lines.push(line); line = word }
    else line = joined
  }
  if (line) lines.push(line)
  return lines.length <= 3 ? lines : []
}

export function priceDomesticDhl(input: DeliveryQuoteInput) {
  const [addressLine1, addressLine2, addressLine3] = internationalAddressLines([input.addressLine1, input.addressLine2].filter(Boolean).join(', '))
  return quoteDomesticDhl({
    postalAddress: { countryCode: 'NG', postalCode: input.postalCode, cityName: input.city, provinceCode: input.state, addressLine1, addressLine2, addressLine3 },
    contactInformation: { fullName: input.recipientName, companyName: input.recipientName, phone: input.phone },
  })
}

export async function saveDomesticDhlQuote(member: { id: string; email?: string | null }, body: unknown, db: DeliveryDB = createAdminClient()) {
  const input = parseDeliveryQuoteInput(body)
  if (!member.email || !dhlCheckoutAvailable(true)) throw new DeliveryError(503, 'Online DHL domestic quotes are unavailable.')
  if (input.deliveryMode !== 'home' || !input.expectedAmountMinor || input.provider || input.pin) throw new DeliveryError(400, 'Choose a DHL street-address quote.')
  await requirePaidAward(member.id)
  const rate = await priceDomesticDhl(input).catch(() => null)
  if (!rate) throw new DeliveryError(422, 'DHL could not reconfirm a price for this address.')
  const amountMinor = memberDeliveryPriceKobo(rate.selection.freightMinor)
  if (!amountMinor || amountMinor > EXTERNAL_DELIVERY_MAX_MINOR) throw new DeliveryError(422, 'DHL returned an unavailable checkout amount.')
  verifySelectedPrice(input.expectedAmountMinor, amountMinor)
  const destination = [input.addressLine1, input.addressLine2, input.city, input.state, input.postalCode].filter(Boolean).join(', ')
  const row = await rpc(db, 'save_award_delivery_quote', {
    p_member: member.id, p_input: { ...input, email: member.email }, p_amount: amountMinor,
    p_delivery: { provider: 'dhl', mode: 'home', formattedAddress: destination, ...rate },
    p_carrier: { freightMinor: rate.selection.freightMinor, productCode: rate.selection.productCode },
  })
  if (!row) throw new DeliveryError(503, 'Your DHL quote could not be saved.')
  return { delivery: deliveryView(row), quote: { amountMinor, currency: 'NGN', deliveryMode: 'home', courierName: 'DHL Express', destination } }
}

export async function saveDhlDeliveryQuote(member: { id: string; email?: string | null }, body: unknown, db: DeliveryDB = createAdminClient()) {
  if (!dhlCheckoutAvailable()) throw new DeliveryError(503, 'Online DHL quotes are unavailable. Save your address for a quote from the team.')
  if (!member.email) throw new DeliveryError(409, 'Your account needs an email address before arranging delivery.')
  const recipient = internationalDispatchSchema.parse(body)
  const country = internationalDispatchCountry(recipient.country)!
  const phone = parsePhoneNumberFromString(recipient.phone, { defaultCountry: country.code, extract: false })
  if (!phone?.isValid() || phone.ext) throw new DeliveryError(400, 'Enter a valid phone number with its country code.')
  const [addressLine1, addressLine2, addressLine3] = internationalAddressLines(recipient.address)
  if (!addressLine1 || recipient.city.length > 45 || recipient.region.length > 35 || recipient.postalCode.length > 12)
    throw new DeliveryError(400, 'DHL needs a street address that fits three 45-character lines, a city up to 45 characters and a postal code up to 12 characters.')
  await requirePaidAward(member.id)
  const current = await memberRow(member.id, db)
  if (current && !['quoted', 'expired'].includes(current.status))
    throw new DeliveryError(409, 'Open your existing delivery before creating another quote.')

  const rate = await quoteDhl({
    postalAddress: {
      countryCode: country.code, cityName: recipient.city, postalCode: recipient.postalCode,
      ...(recipient.region.length >= 2 ? { provinceCode: recipient.region } : {}), addressLine1, addressLine2, addressLine3,
    },
    contactInformation: {
      fullName: recipient.recipient, companyName: recipient.recipient, phone: phone.number,
      ...(member.email.length <= 70 ? { email: member.email } : {}),
    },
  }).catch(() => null)
  if (!rate) throw new DeliveryError(422, 'DHL could not confirm a price. Check the city, region and postal code or ask the team for a quote.')
  const amountMinor = memberDeliveryPriceKobo(rate.selection.freightMinor)
  if (!amountMinor) throw new DeliveryError(502, 'DHL did not return a valid naira rate.')
  const destination: DhlDestination = {
    provider: 'dhl', mode: 'home',
    formattedAddress: [recipient.address, recipient.city, recipient.region, recipient.postalCode, country.name].filter(Boolean).join(', '),
    ...rate,
  }
  const row = await rpc(db, 'save_award_delivery_quote', {
    p_member: member.id, p_amount: amountMinor, p_delivery: destination,
    p_input: {
      recipientName: recipient.recipient, phone: phone.number, email: member.email, addressLine1: recipient.address, addressLine2: '',
      city: recipient.city, state: recipient.region, postalCode: recipient.postalCode,
      country: country.name, countryCode: country.code, deliveryMode: 'home',
    },
    p_carrier: { provider: 'dhl', freightMinor: rate.selection.freightMinor, productCode: rate.selection.productCode },
  })
  if (!row) throw new DeliveryError(503, 'Your DHL quote could not be saved. Please try again.')
  return { delivery: deliveryView(row) }
}
function verifiedCheckoutUrl(row: DeliveryRow) {
  const url = safeUrl(row.checkout_url)
  if (!url || !bachsConfig().checkoutHosts.has(new URL(url).hostname)) throw new DeliveryError(503, 'The delivery payment link is unavailable. Check payment status before trying again.')
  return url
}
async function persistExternalDeliveryCheckout(row: DeliveryRow, db: DeliveryDB): Promise<DeliveryRow> {
  const marker = buildExternalDeliveryCheckoutRequest()
  const saved = await db.from('award_delivery_orders')
    .update({ checkout_request: marker, checkout_url: BACHS_DELIVERY_PAYMENT_LINK })
    .eq('id', row.id)
    .eq('status', 'creating')
    .is('checkout_request', null)
    .is('checkout_url', null)
    .select('*')
    .maybeSingle()
  databaseError(saved.error)
  if (saved.data && isExternalDeliveryCheckout(saved.data)) return saved.data as DeliveryRow

  // Another request may have won the first-write race. Preserve whichever
  // immutable checkout it recorded; never replace an uncertain API request.
  const again = await db.from('award_delivery_orders').select('*').eq('id', row.id).eq('member_id', row.member_id).maybeSingle()
  databaseError(again.error)
  if (again.data && (isExternalDeliveryCheckout(again.data) || again.data.checkout_request)) return again.data as DeliveryRow
  throw new DeliveryError(503, 'Delivery checkout is being prepared. Check again shortly.')
}
export async function startDeliveryCheckout(memberId: string, deliveryId: string, db: DeliveryDB = createAdminClient()) {
  if (process.env.AWARD_DELIVERY_CHECKOUT_ENABLED !== 'true') throw new DeliveryError(503, 'Delivery payment is temporarily unavailable. Please try again shortly.')
  await requirePaidAward(memberId)
  const snapshot = await db.from('award_delivery_orders').select('id,status,resolved_delivery').eq('member_id', memberId).eq('id', deliveryId).maybeSingle()
  databaseError(snapshot.error)
  const current = snapshot.data as DeliveryRow | null
  if (!current) throw new DeliveryError(404, 'Delivery quote not found.')
  if (current.status === 'quoted') {
    const available = current.resolved_delivery.provider === 'dhl' ? dhlCheckoutAvailable(current.resolved_delivery.selection.shipment?.recipient.postalAddress.countryCode === 'NG')
      : current.resolved_delivery.provider === 'nipost_api' ? isNipostMerchantEnabled()
      : current.resolved_delivery.provider === 'nipost' || current.resolved_delivery.provider === 'guo' || current.resolved_delivery.provider === 'gig_counter' || current.resolved_delivery.provider === 'fedex_counter' || current.resolved_delivery.provider === 'dhl_counter' || (current.resolved_delivery.provider === 'shipbubble' ? isShipbubbleConfigured()
      : getCourier().name === 'gig' && process.env.GIG_SENDER_NAME?.trim() && process.env.GIG_SENDER_PHONE?.trim() && process.env.GIG_SENDER_ADDRESS?.trim())
    if (!available) throw new DeliveryError(503, 'Courier pickup is temporarily unavailable. Please try again before paying.')
    if (current.resolved_delivery.provider === 'shipbubble' && current.resolved_delivery.pickupDate < new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }))
      throw new DeliveryError(409, 'The pickup date has passed. Request a fresh delivery quote.')
  }
  const reserved = await rpc(db, 'reserve_award_delivery_checkout', { p_member: memberId, p_delivery_id: deliveryId })
  if (!reserved || reserved.member_id !== memberId) throw new DeliveryError(404, 'Delivery quote not found.')
  let row: DeliveryRow = reserved
  if (row.checkout_id) {
    const config = bachsConfig()
    if (!config.awardWebhookSecret || !config.organizationId) throw new DeliveryError(503, 'Delivery payment confirmation is not configured.')
    row = await reconcileDeliveryRow(row, db)
    if (row.status !== 'open') return { status: row.status }
    return { checkoutUrl: verifiedCheckoutUrl(row), status: row.status }
  }
  if (row.status !== 'creating') throw new DeliveryError(409, 'This delivery is already paid or being processed. Refresh this page.')

  // Manually confirmed international courier offers need a Bachs session tied
  // to this member's immutable quote. The shared public link has no order or
  // reference fields, so it cannot safely reconcile these payments to the
  // awardee's dashboard.
  if (isExternalDeliveryCheckout(row)) {
    if (row.updated_at && Date.now() >= Date.parse(row.updated_at) + 30 * 60_000) {
      throw new DeliveryError(409, 'The payment window has closed. Refresh for the payment check before requesting another quote.')
    }
    validateExternalDeliveryAmount(row)
    return { checkoutUrl: BACHS_DELIVERY_PAYMENT_LINK, status: 'open' as const, checkoutMode: 'external_link' as const, amountMinor: Number(row.amount_minor) }
  }
  const recipientSpecificCounterCheckout = row.resolved_delivery.provider === 'gig_counter' || row.resolved_delivery.provider === 'fedex_counter'
  if (row.resolved_delivery.provider !== 'dhl' && !recipientSpecificCounterCheckout && !row.checkout_request && !row.checkout_id) {
    validateExternalDeliveryAmount(row)
    row = await persistExternalDeliveryCheckout(row, db)
    if (isExternalDeliveryCheckout(row)) {
      return { checkoutUrl: BACHS_DELIVERY_PAYMENT_LINK, status: 'open' as const, checkoutMode: 'external_link' as const, amountMinor: Number(row.amount_minor) }
    }
  }
  const config = bachsConfig()
  if (!config.awardWebhookSecret || !config.organizationId) throw new DeliveryError(503, 'Delivery payment confirmation is not configured.')
  const input = checkoutInput(row)
  const proposed = JSON.stringify(buildCheckoutRequest({ ...input, config }))
  if (!row.checkout_request) {
    const saved = await db.from('award_delivery_orders').update({ checkout_request: proposed }).eq('id', row.id).eq('status', 'creating').is('checkout_request', null).select('*').maybeSingle()
    databaseError(saved.error)
    if (saved.data) row = saved.data
    else {
      const again = await db.from('award_delivery_orders').select('*').eq('id', row.id).eq('member_id', memberId).maybeSingle()
      databaseError(again.error); if (!again.data?.checkout_request) throw new DeliveryError(503, 'Delivery checkout is being prepared. Check again shortly.')
      row = again.data
    }
  }
  let session
  try { session = await createCheckoutSession({ ...input, config, requestBody: row.checkout_request ?? undefined }, { maxAttempts: 2 }) }
  catch (error) {
    // Only an explicit rejection proves that no hosted session exists. Unknown
    // outcomes retain the same immutable body/reference/key for recovery.
    if (isDefinitiveNoSessionError(error)) {
      const failed = await db.from('award_delivery_orders').update({ status: 'expired' }).eq('id', row.id).eq('status', 'creating').is('checkout_id', null)
      databaseError(failed.error)
    }
    throw new DeliveryError(502, 'Delivery checkout could not be opened. Check payment status before trying again.')
  }
  const bound = await rpc(db, 'bind_award_delivery_checkout', { p_id: row.id, p_checkout_id: session.checkoutId, p_url: session.checkoutUrl, p_expires: session.expiresAt, p_status: session.status })
  if (!bound) throw new DeliveryError(503, 'Your payment link could not be saved. Check status before trying again.')
  if (!['creating', 'open'].includes(bound.status)) return { status: bound.status }
  if (session.status !== 'open') {
    const reconciled = await reconcileDeliveryRow(bound, db)
    return { status: reconciled.status }
  }
  return { checkoutUrl: verifiedCheckoutUrl(bound), status: bound.status }
}

export async function dispatchPaidDelivery(row: DeliveryRow, db: DeliveryDB, staffConfirmed = false): Promise<DeliveryRow> {
  if (row.status !== 'paid') return row
  if (!staffConfirmed && row.payment_evidence?.source === 'bachs_public_delivery_link' && row.payment_evidence.automatic_dispatch === false) return row
  if (!hasDeliveryPaymentEvidence(row)) {
    const result = await db.from('award_delivery_orders')
      .update({ status: 'needs_review', booking_response: { reason: 'Delivery payment evidence is not confirmed. No booking was attempted.' } })
      .eq('id', row.id)
      .eq('status', 'paid')
      .select('*')
      .maybeSingle()
    databaseError(result.error)
    const updated = result.data as DeliveryRow | null
    return updated?.status === 'needs_review' ? updated : { ...row, status: 'needs_review' }
  }
  // Staff confirm the packed parcel before booking against a carrier account.
  if (row.resolved_delivery.provider === 'nipost' || row.resolved_delivery.provider === 'guo' || row.resolved_delivery.provider === 'gig_counter' || row.resolved_delivery.provider === 'fedex_counter' || row.resolved_delivery.provider === 'dhl_counter' ||
    (row.resolved_delivery.provider === 'nipost_api' && (!staffConfirmed || !isNipostMerchantEnabled())) ||
    (row.resolved_delivery.provider === 'dhl' && (!staffConfirmed || !(row.quote_input.countryCode === 'NG' ? dhlDomesticEnabled() : dhlInternationalEnabled())))) return row
  // Claim is durable and cannot expire into another automatic booking. Once a
  // request may have reached the carrier, only staff can resolve an uncertain outcome.
  const claimed = await rpc(db, 'claim_award_delivery_dispatch', { p_id: row.id })
  if (!claimed) return row
  if (claimed.status !== 'booking') return claimed
  const destination = claimed.resolved_delivery
  if (destination.provider === 'nipost' || destination.provider === 'guo' || destination.provider === 'gig_counter' || destination.provider === 'fedex_counter' || destination.provider === 'dhl_counter') return claimed
  const courier = getCourier()
  const missedPickupDate = destination.provider === 'shipbubble' && destination.pickupDate < new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
  if ((destination.provider !== 'shipbubble' && destination.provider !== 'nipost_api' && destination.provider !== 'dhl' && courier.name !== 'gig') || missedPickupDate) {
    const reason = missedPickupDate ? 'The quoted pickup date has passed. Confirm a new pickup window with the member.' : 'GIG courier configuration is unavailable. No booking was attempted.'
    const result = await db.from('award_delivery_orders').update({ status: 'needs_review', booking_response: { reason } }).eq('id', claimed.id).eq('status', 'booking')
    databaseError(result.error)
    return { ...claimed, status: 'needs_review' }
  }
  let acceptedBooking: { waybill: string; trackingUrl: string | null; raw: unknown } | null = null
  try {
    let booking: { waybill: string; trackingUrl: string | null; raw: unknown }
    if (destination.provider === 'dhl') {
      booking = await bookDhl(claimed.id, destination.selection)
    } else if (destination.provider === 'nipost_api') {
      booking = await bookNipost(destination.selection)
    } else {
      validateResolved(destination)
      booking = destination.provider === 'shipbubble'
        ? await shipbubbleCourier.book({ orderId: claimed.id, selection: destination.selection })
        : await courier.book({ ...claimed.quote_input, orderId: claimed.id, email: claimed.quote_input.email, quotedDelivery: destination, deliveryMode: destination.mode, serviceCentreId: destination.serviceCentreId })
    }
    acceptedBooking = booking
    if (!booking.waybill?.trim()) throw new Error('No carrier waybill')
    const finished = await rpc(db, 'finish_award_delivery_dispatch', { p_id: claimed.id, p_waybill: booking.waybill, p_url: safeUrl(booking.trackingUrl), p_response: booking.raw })
    if (!finished) throw new Error('Could not record waybill')
    return finished
  } catch (error) {
    // No automatic retry here: an HTTP timeout can still have booked a parcel.
    const result = await db.from('award_delivery_orders').update({ status: 'needs_review', booking_response: acceptedBooking
      ? { reason: 'Carrier accepted booking but the waybill could not be finalized.', waybill: acceptedBooking.waybill, tracking_url: safeUrl(acceptedBooking.trackingUrl), carrier: acceptedBooking.raw }
      : error instanceof DhlRateChanged ? { reason: error.message }
      : error instanceof NipostBookingReview ? { reason: error.message, waybill: error.merchantReference }
      : { reason: 'Carrier booking outcome is uncertain. Check the selected courier before attempting any further booking.', reference: claimed.id },
    }).eq('id', claimed.id).eq('status', 'booking')
    databaseError(result.error)
    return { ...claimed, status: 'needs_review' }
  }
}
export async function reconcileDeliveryRow(row: DeliveryRow, db: DeliveryDB): Promise<DeliveryRow> {
  if (['dispatched', 'booking', 'needs_review'].includes(row.status)) return row
  if (row.status === 'paid') return dispatchPaidDelivery(row, db)
  if (!row.checkout_id) return row
  const verified = await verifyBachsAwardCheckout({ checkoutId: row.checkout_id, reference: row.reference, orderId: row.id, attemptId: row.id, currency: 'NGN', requestedMinor: Number(row.amount_minor), purpose: DELIVERY_PURPOSE }, bachsConfig())
  if (!verified) {
    // Verification also returns null for processing/underpaid charge shapes.
    // Keep the same checkout recoverable until definitive provider evidence is
    // available; never issue another payment link or infer paid from the event.
    throw new DeliveryError(409, 'Your delivery payment could not be confirmed. Please contact the team before paying again.')
  }
  const settled = await rpc(db, 'settle_award_delivery_checkout', { p_id: row.id, p_checkout: {
    checkout_id: row.checkout_id, reference: row.reference, purpose: DELIVERY_PURPOSE, status: verified.status, currency: verified.currency, amount_minor: verified.amountMinor, charge_id: verified.chargeId, charge_currency: verified.chargeCurrency, gross_amount: verified.grossAmount,
  } })
  if (!settled) throw new DeliveryError(503, 'Delivery payment confirmation could not be saved.')
  return dispatchPaidDelivery(settled, db)
}
export async function reconcileMemberDelivery(memberId: string, db: DeliveryDB = createAdminClient()) {
  let row = await memberRow(memberId, db)
  if (row?.status === 'creating' && !row.checkout_id && !isExternalDeliveryCheckout(row)) {
    await startDeliveryCheckout(memberId, row.id, db)
    row = await memberRow(memberId, db)
  }
  if (row) await reconcileDeliveryRow(row, db)
  return readDelivery(memberId, db)
}
