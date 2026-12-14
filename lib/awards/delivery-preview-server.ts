import { quoteDomestic, serviceDetails } from './domestic-couriers'
import { getCourier } from '@/lib/courier'
import { listGigServiceCentres } from '@/lib/courier/gig'
import { quoteGigInternationalDelivery } from '@/lib/courier/gig-international'
import type { DeliveryPreviewInput, DeliveryPreviewQuote } from './delivery-preview'
import { memberDeliveryPriceKobo } from './money'

type PreviewResult = { ok: true; quote: DeliveryPreviewQuote } | { ok: false; status: number; code: string; message: string }

/** Shared read-only delivery pricing for authenticated members and opted-in local previews. */
export async function getLiveDeliveryPreview(details: DeliveryPreviewInput, contact?: { recipientName: string; phone: string; email?: string | null }): Promise<PreviewResult> {
  if (details.countryCode !== 'NG') {
    const result = await quoteGigInternationalDelivery(details)
    if (!result.ok) return result
    const amountMinor = memberDeliveryPriceKobo(result.quote.amountMinor, result.quote.currency)
    if (amountMinor === null) return {
      ok: false, status: 502, code: 'carrier_error',
      message: 'International delivery pricing is temporarily unavailable. Please try again shortly or contact Top100.',
    }
    return { ok: true, quote: { ...result.quote, amountMinor } }
  }
  try {
    const quote = await quoteDomestic({ ...details, recipientName: contact?.recipientName ?? 'Award recipient', phone: contact?.phone ?? '', email: contact?.email })
    if (!quote.ok) return {
      ok: false, status: quote.code === 'configuration' ? 503 : quote.code === 'carrier_error' ? 502 : 422,
      code: quote.code ?? 'quote_failed', message: quote.reason,
    }
    const amountMinor = memberDeliveryPriceKobo(quote.shippingKobo, quote.currency)
    if (amountMinor === null) throw new Error('Unusable carrier price')
    return { ok: true, quote: {
      amountMinor, currency: 'NGN', ...(quote.services ? { services: quote.services } : {}), ...serviceDetails(quote.delivery),
      deliveryMode: quote.delivery.mode, destination: quote.delivery.formattedAddress,
    } }
  } catch {
    return { ok: false, status: 502, code: 'carrier_error', message: 'GIG delivery pricing is temporarily unavailable. Please try again shortly.' }
  }
}

export async function getLiveDeliveryCentres(state: string, city?: string) {
  if (getCourier().name !== 'gig') throw new Error('Carrier is unavailable')
  const centres = await listGigServiceCentres({ state, city })
  return centres.map(({ id, name, address, latitude, longitude }) => ({ id, name, address, latitude, longitude }))
}
