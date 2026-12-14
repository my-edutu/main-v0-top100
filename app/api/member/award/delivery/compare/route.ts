import { z } from 'zod'
import { deliveryApi } from '@/lib/awards/delivery/api'
import { parseDeliveryQuoteInput } from '@/lib/awards/delivery/schema'
import { getLiveDeliveryCentres, getLiveDeliveryPreview } from '@/lib/awards/delivery-preview-server'
import { isShipbubbleConfigured } from '@/lib/courier/shipbubble'
import { isNipostMerchantEnabled } from '@/lib/courier/nipost-merchant'
import { dhlCheckoutAvailable, priceDomesticDhl, priceNipostRecipient } from '@/lib/awards/delivery/server'
import { memberDeliveryPriceKobo } from '@/lib/awards/money'
import type { ComparisonChoice, PickupCentre } from '@/lib/awards/delivery/comparison'

export const maxDuration = 60
export function POST(request: Request) {
  return deliveryApi(request, async (member, body) => {
    const { address, pickupId } = z.object({ address: z.unknown(), pickupId: z.number().int().positive().optional() }).strict().parse(body)
    const input = parseDeliveryQuoteInput(address)
    const contact = { recipientName: input.recipientName, phone: input.phone, email: member.email }
    const destination = [input.addressLine1, input.addressLine2, input.city, input.state, input.postalCode].filter(Boolean).join(', ')
    const home = input.deliveryMode === 'home'
    let centres: PickupCentre[] = []
    async function gig(centre?: PickupCentre): Promise<ComparisonChoice[]> {
      const details = centre ? { ...input, pin: undefined, provider: undefined, deliveryMode: 'service_centre' as const, serviceCentreId: centre.id }
        : { ...input, provider: 'gig' as const }
      const result = await getLiveDeliveryPreview(details, contact)
      if (!result.ok) return []
      return [{ provider: 'gig', courier: 'GIG Logistics', amountMinor: result.quote.amountMinor,
        destination: centre ? [centre.name, centre.address].filter(Boolean).join(' · ') : destination, centreId: centre?.id }]
    }
    async function pickup() {
      centres = await getLiveDeliveryCentres(input.state, input.city)
      const selected = pickupId ?? input.serviceCentreId
      // Price two centres initially. Members can price any other listed centre on demand.
      const selectedCentres = selected ? centres.filter(c => c.id === selected) : centres.slice(0, 2)
      return (await Promise.all(selectedCentres.map(c => gig(c).catch(() => [])))).flat()
    }
    async function partners(): Promise<ComparisonChoice[]> {
      if (!home || !isShipbubbleConfigured()) return []
      const result = await getLiveDeliveryPreview({ ...input, provider: 'shipbubble' }, contact)
      if (!result.ok) return []
      return (result.quote.services ?? []).map(rate => ({ provider: 'shipbubble', courier: rate.courierName,
        destination, amountMinor: rate.amountMinor, eta: rate.deliveryEta,
        rate: { courierId: rate.courierId, serviceCode: rate.serviceCode, amountMinor: rate.amountMinor } }))
    }
    async function postal(): Promise<ComparisonChoice[]> {
      if (!home || !isNipostMerchantEnabled() || !member.email || !/^\d{6}$/.test(input.postalCode)) return []
      const rate = await priceNipostRecipient({ ...input, address: [input.addressLine1, input.addressLine2].filter(Boolean).join(', ') }, member.email)
      const amountMinor = memberDeliveryPriceKobo(rate.selection.postageMinor)
      return amountMinor ? [{ provider: 'nipost', courier: 'NIPOST', amountMinor, destination, eta: rate.deliveryEta }] : []
    }
    async function dhl(): Promise<ComparisonChoice[]> {
      if (!home || !dhlCheckoutAvailable(true)) return []
      const rate = await priceDomesticDhl(input)
      const amountMinor = memberDeliveryPriceKobo(rate.selection.freightMinor)
      return amountMinor ? [{ provider: 'dhl', courier: 'DHL Express', destination, amountMinor, eta: rate.deliveryEta }] : []
    }
    const results = await Promise.allSettled([home ? gig() : [], pickup(), partners(), postal(), dhl()])
    const choices = results.flatMap(r => r.status === 'fulfilled' ? r.value : [])
      .filter(c => c.amountMinor >= 100 && c.amountMinor <= 100_000_000).sort((a,b) => a.amountMinor - b.amountMinor)
    return { centres: centres.map(({ id, name, address }) => ({ id, name, address })), choices }
  })
}
