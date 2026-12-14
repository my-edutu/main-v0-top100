import type { AwardPaymentView } from '@/lib/awards/payment'
import type { DeliveryOrderView, IncludedDeliveryView } from './types'

export { isHostedCheckoutUrl } from '@/lib/payments/bachs/payment-links'

export function deliveryQuoteExpired(delivery: Pick<DeliveryOrderView, 'expiresAt'>, now = Date.now()) {
  const expiresAt = new Date(delivery.expiresAt).getTime()
  return !Number.isFinite(expiresAt) || expiresAt <= now
}

export function canEditDelivery(delivery: Pick<DeliveryOrderView, 'status' | 'expiresAt'> | null, now = Date.now()) {
  if (!delivery) return true
  return delivery.status === 'expired' || (delivery.status === 'quoted' && deliveryQuoteExpired(delivery, now)) || delivery.status === 'quoted'
}

export function canPayDelivery(delivery: Pick<DeliveryOrderView, 'status' | 'expiresAt'> | null, now = Date.now()) {
  return Boolean(delivery && delivery.status === 'quoted' && !deliveryQuoteExpired(delivery, now))
}

/** An open hosted checkout can be resumed; the server re-verifies its status. */
export function canResumeDelivery(delivery: Pick<DeliveryOrderView, 'status'> | null) {
  return delivery?.status === 'open'
}

const LOCKED_DELIVERY_STATUSES: DeliveryOrderView['status'][] = [
  'creating', 'open', 'paid', 'booking', 'dispatched', 'needs_review',
]

/** A quote handoff must never replace an order whose payment or shipment is active. */
export function isLockedDelivery(delivery: Pick<DeliveryOrderView, 'status'> | null) {
  return Boolean(delivery && LOCKED_DELIVERY_STATUSES.includes(delivery.status))
}

/**
 * A preview handoff represents a fresh member intent. While an old row is
 * still editable, require that intent to be quoted before exposing its pay
 * action. The member can explicitly choose the old quote in the page UI.
 */
export function shouldRequireFreshDeliveryQuote(
  delivery: Pick<DeliveryOrderView, 'status' | 'expiresAt'> | null,
  hasHandoffDraft: boolean,
  now = Date.now(),
) {
  return Boolean(hasHandoffDraft && delivery && canEditDelivery(delivery, now))
}

/** Legacy combined-payment delivery is terminal for this member-facing flow. */
export function shouldDiscardDeliveryHandoff(
  delivery: Pick<DeliveryOrderView, 'status'> | null,
  hasIncludedDelivery: boolean,
) {
  return isLockedDelivery(delivery) || (hasIncludedDelivery && !delivery)
}

function nullableText(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return null
  const result = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength)
  return result || null
}

/** Parse the additive legacy-delivery response without trusting URL schemes from the browser. */
export function parseIncludedDelivery(value: unknown): IncludedDeliveryView | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const waybill = nullableText(record.waybill, 160)
  let trackingUrl: string | null = null
  const rawTrackingUrl = nullableText(record.trackingUrl, 2_048)
  if (rawTrackingUrl) {
    try {
      const url = new URL(rawTrackingUrl)
      if (url.protocol === 'https:' && !url.username && !url.password) trackingUrl = url.href
    } catch {
      trackingUrl = null
    }
  }
  const trackingStatus = nullableText(record.trackingStatus, 80)
  const trackingDescription = nullableText(record.trackingDescription, 500)
  const trackingCheckedAt = nullableText(record.trackingCheckedAt, 80)
  const trackingEventAt = nullableText(record.trackingEventAt, 80)
  return {
    waybill,
    trackingUrl,
    ...(trackingStatus ? { trackingStatus } : {}),
    ...(trackingDescription ? { trackingDescription } : {}),
    ...(trackingCheckedAt ? { trackingCheckedAt } : {}),
    ...(trackingEventAt ? { trackingEventAt } : {}),
  }
}

export function shouldShowIncludedDelivery(includedDelivery: IncludedDeliveryView | null, delivery: DeliveryOrderView | null) {
  return Boolean(includedDelivery && !delivery)
}

export function deliveryCheckoutBody(deliveryId: string) {
  return { deliveryId }
}

export function deliveryReconcileRequest() {
  return { method: 'POST' as const }
}

export function shouldReconcileDeliveryReturn(search: string) {
  return new URLSearchParams(search).get('deliveryPayment') === 'done'
}

export function formatDeliveryAmount(amountMinor: number, currency: string) {
  return new Intl.NumberFormat(currency === 'NGN' ? 'en-NG' : 'en', {
    style: 'currency',
    currency,
    // Delivery quotes are stored in minor units. GIG can return kobo, so do
    // not let Intl round a quote such as ₦5,135.50 to ₦5,136.
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountMinor / 100)
}

export function deliveryPaymentWarning(input: { amountMinor: number; email: string; deliveryId: string }) {
  const amount = formatDeliveryAmount(input.amountMinor, 'NGN')
  const decimalAmount = `${Math.floor(input.amountMinor / 100)}.${String(input.amountMinor % 100).padStart(2, '0')}`
  const kobo = input.amountMinor.toLocaleString('en-NG')
  const email = input.email.trim() || 'the email on your Top100 account'
  return `Before you pay, enter exactly ${decimalAmount} NGN (naira; ${amount}; ${kobo} kobo) on the Bachs payment page. Bachs may show a different country. That is okay. Do not change the delivery price. Use your Top100 account email: ${email}. We match each payment to the price saved for this delivery. Wait up to five minutes, then refresh your delivery status. If it is still not confirmed, contact nigeriatop100@gmail.com with your Bachs transaction reference and delivery ID ${input.deliveryId}. Do not pay again while we check.`
}

export function deliveryMethodLabel(delivery: Pick<DeliveryOrderView, 'deliveryMode' | 'postalCounter' | 'courierName'>) {
  if (delivery.postalCounter) return delivery.deliveryMode === 'service_centre' ? 'NIPOST collection point' : 'NIPOST home delivery'
  if (delivery.courierName === 'GUO Logistics') return delivery.deliveryMode === 'service_centre' ? 'GUO terminal collection' : 'GUO home delivery'
  return delivery.deliveryMode === 'service_centre' ? 'Service centre collection' : 'Home delivery'
}

export function deliveryDestinationLabel(delivery: Pick<DeliveryOrderView, 'deliveryMode' | 'destination' | 'addressLine1' | 'addressLine2' | 'city' | 'state' | 'postalCode' | 'country'>) {
  if (delivery.deliveryMode === 'service_centre' && delivery.destination.trim()) return delivery.destination.trim()
  const parts = [delivery.addressLine1, delivery.addressLine2, delivery.city, delivery.state, delivery.postalCode, delivery.country]
    .map(value => value.trim())
    .filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : delivery.destination
}

export function awardDeliveryBill(
  awardPayment: NonNullable<AwardPaymentView['confirmedPayment']> | null,
  delivery: Pick<DeliveryOrderView, 'amountMinor' | 'currency'> | null,
) {
  return {
    award: awardPayment
      ? { label: 'Award fee', amountMinor: awardPayment.amountMinor, currency: awardPayment.currency, status: 'paid' as const }
      : null,
    delivery: delivery
      ? { label: 'Delivery fee', amountMinor: delivery.amountMinor, currency: delivery.currency, status: 'separate' as const }
      : null,
  }
}
