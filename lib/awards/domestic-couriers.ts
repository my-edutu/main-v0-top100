import type { DoorstepRate, RequestedRate } from './delivery-preview'
import { memberDeliveryPriceKobo } from './money'
import { getCourier } from '@/lib/courier'
import type { QuoteInput, ResolvedDelivery } from '@/lib/courier/types'
import { isShipbubbleConfigured, shipbubbleCourier, type ShipbubbleSelection } from '@/lib/courier/shipbubble'
import type { NipostSelection } from '@/lib/courier/nipost-merchant'
import type { DhlSelection } from '@/lib/courier/dhl'
import { geocodeNigerianAddress } from '@/lib/geocoding/geoapify'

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
  ok: true; shippingKobo: number; currency?: string; raw: unknown; services?: DoorstepRate[]; delivery: DomesticDestination
} | { ok: false; reason: string; raw: unknown; code?: string }

type CounterDestinationFor<P extends 'nipost' | 'guo' | 'gig_counter' | 'fedex_counter' | 'dhl_counter'> = {
  mode: 'home' | 'service_centre'
  formattedAddress: string
  assistanceId: string
  serviceCentreId?: never
  provider: P
}

export type CounterDestination = CounterDestinationFor<'nipost'> | CounterDestinationFor<'guo'> | CounterDestinationFor<'gig_counter'> | CounterDestinationFor<'fedex_counter'> | CounterDestinationFor<'dhl_counter'>
export type PostalDestination = CounterDestinationFor<'nipost'>

export type NipostApiDestination = {
  provider: 'nipost_api'
  mode: 'home'
  formattedAddress: string
  deliveryEta: string | null
  selection: NipostSelection
  serviceCentreId?: never
}

export type DhlDestination = {
  provider: 'dhl'
  mode: 'home'
  formattedAddress: string
  deliveryEta: string | null
  selection: DhlSelection
  serviceCentreId?: never
}

export function serviceDetails(destination: DomesticDestination | CounterDestination | NipostApiDestination | DhlDestination) {
  if (destination.provider === 'dhl') return { courierName: 'DHL Express', deliveryEta: destination.deliveryEta, ...(destination.selection.shipment?.recipient.postalAddress.countryCode === 'NG' ? {} : { receiverPaysImportCharges: true as const }) }
  if (destination.provider === 'nipost_api') return { courierName: 'NIPOST', deliveryEta: destination.deliveryEta }
  if (destination.provider === 'nipost') return { courierName: 'NIPOST', postalCounter: true as const }
  if (destination.provider === 'gig_counter' || destination.provider === 'fedex_counter' || destination.provider === 'dhl_counter') return { counterProvider: destination.provider, courierName: destination.provider === 'gig_counter' ? 'GIG Logistics' : destination.provider === 'fedex_counter' ? 'FedEx' : 'DHL Express' }
  if (destination.provider === 'guo') return { courierName: 'GUO Logistics' }
  if (destination.provider === 'gig' || !destination.provider) return { courierName: 'GIG Logistics' }
  return destination.provider === 'shipbubble' ? { courierName: destination.courierName, deliveryEta: destination.deliveryEta } : {}
}

export async function quoteDomestic(input: QuoteInput & { email?: string | null; provider?: 'gig' | 'shipbubble'; requestedRate?: RequestedRate }): Promise<Quote> {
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
  if (input.pin) {
    if (first.code === 'pin_state_mismatch' || first.code === 'outside_nigeria') return first
    const verified = await geocodeNigerianAddress(input)
    if (!verified.ok) return { ok: false, reason: verified.message, code: verified.code, raw: null }
  }
  const fallback = await shipbubbleCourier.quote({ ...input, email: input.email, ...input.pin })
  if (!fallback.ok) {
    if (input.provider === 'shipbubble') return fallback
    if (fallback.code === 'outside_pilot') return first
    return { ok: false, code: 'quote_failed', reason: 'We could not confirm a doorstep price. Choose a collection centre or ask Top100 to arrange delivery.', raw: null }
  }
  const requested = input.requestedRate
  const service = requested ? fallback.services.find(option =>
    String(option.courierId) === requested.courierId && option.serviceCode === requested.serviceCode &&
    memberDeliveryPriceKobo(option.shippingKobo, option.currency) === requested.amountMinor
  ) : fallback.services[0]
  if (!service) return { ok: false, code: 'rate_changed', reason: 'This service or price has changed. Check delivery prices again.', raw: null }
  const services = fallback.services.flatMap(option => {
    const amountMinor = memberDeliveryPriceKobo(option.shippingKobo, option.currency)
    return amountMinor === null ? [] : [{
      courierId: String(option.courierId), serviceCode: option.serviceCode, amountMinor,
      courierName: option.courierName, deliveryEta: option.deliveryEta,
    }]
  })
  return { ok: true, shippingKobo: service.shippingKobo, currency: 'NGN', raw: fallback.raw, services, delivery: {
    mode: 'home', provider: 'shipbubble', selection: service.selection, courierName: service.courierName,
    deliveryEta: service.deliveryEta, pickupEtaTime: service.pickupEtaTime, pickupDate: fallback.pickupDate,
    formattedAddress: fallback.recipientAddress.formattedAddress || [input.addressLine1, input.addressLine2, input.city, input.state, 'Nigeria'].filter(Boolean).join(', '),
  } }
}
