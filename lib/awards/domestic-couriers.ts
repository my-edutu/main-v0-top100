import { memberDeliveryPriceKobo } from './money'
import { getCourier } from '@/lib/courier'
import type { QuoteInput, ResolvedDelivery } from '@/lib/courier/types'
import { isShipbubbleConfigured, shipbubbleCourier, type ShipbubbleSelection } from '@/lib/courier/shipbubble'

export type ShipbubbleDelivery = {
  provider: 'shipbubble'
  mode: 'home'
  formattedAddress: string
  selection: ShipbubbleSelection
  courierName: string
  deliveryEta: string | null
  pickupDate: string
  pickupEtaTime: string | null
  serviceCentreId?: never
}
export type DomesticDestination = ShipbubbleDelivery | (ResolvedDelivery & { provider?: 'gig' })
type Quote = {
  ok: true; shippingKobo: number; currency?: string; raw: unknown; delivery: DomesticDestination
} | { ok: false; reason: string; raw: unknown; code?: string }

export type PostalDestination = {
  provider: 'nipost'
  mode: 'home' | 'service_centre'
  formattedAddress: string
  assistanceId: string
  serviceCentreId?: never
}

export function serviceDetails(destination: DomesticDestination | PostalDestination) {
  if (destination.provider === 'nipost') return { courierName: 'NIPOST', postalCounter: true as const }
  return destination.provider === 'shipbubble' ? { courierName: destination.courierName, deliveryEta: destination.deliveryEta } : {}
}

export async function quoteDomestic(input: QuoteInput & { email?: string | null; provider?: 'gig' | 'shipbubble' }): Promise<Quote> {
  const gig = getCourier()
  let first: Quote = { ok: false, code: 'configuration', reason: 'Live delivery quotes are temporarily unavailable. Our team can help with pricing.', raw: null }
  if (input.provider !== 'shipbubble' && gig.name === 'gig') {
    try {
      first = await gig.quote(input)
      if (first.ok && memberDeliveryPriceKobo(first.shippingKobo, first.currency) === null)
        first = { ok: false, code: 'carrier_error', reason: 'GIG could not confirm a naira delivery price.', raw: null }
    }
    catch { first = { ok: false, code: 'carrier_error', reason: 'We could not check GIG delivery prices right now.', raw: null } }
  }
  if (first.ok || input.deliveryMode === 'service_centre' || input.provider === 'gig' || !isShipbubbleConfigured()) return first
  if (!input.email || !input.phone) return first
  const fallback = await shipbubbleCourier.quote({ ...input, email: input.email, ...input.pin })
  if (!fallback.ok) {
    if (input.provider === 'shipbubble') return fallback
    if (fallback.code === 'outside_pilot') return first
    return { ok: false, code: 'quote_failed', reason: 'We could not confirm a doorstep price. Choose a collection centre or ask Top100 to arrange delivery.', raw: null }
  }
  const service = fallback.services[0]
  return { ok: true, shippingKobo: service.shippingKobo, currency: 'NGN', raw: fallback.raw, delivery: {
    mode: 'home', provider: 'shipbubble', selection: service.selection, courierName: service.courierName,
    deliveryEta: service.deliveryEta, pickupEtaTime: service.pickupEtaTime, pickupDate: fallback.pickupDate,
    formattedAddress: fallback.recipientAddress.formattedAddress || [input.addressLine1, input.addressLine2, input.city, input.state, 'Nigeria'].filter(Boolean).join(', '),
  } }
}
