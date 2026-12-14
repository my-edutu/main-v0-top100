import { deliveryApi } from '@/lib/awards/delivery/api'
import { DeliveryError, saveDomesticDhlQuote, saveDhlDeliveryQuote } from '@/lib/awards/delivery/server'
import { isAndroidPlayRequest } from '@/lib/play-distribution'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'

export const runtime = 'nodejs'
export const maxDuration = 30

export function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  return deliveryApi(request, (member, body) => {
    if (isAndroidPlayRequest(request)) throw new DeliveryError(409, 'Use the Top100 website to get a DHL quote and pay for shipping.')
    if (new URL(request.url).searchParams.get('scope') === 'domestic') return saveDomesticDhlQuote(member, body)
    return saveDhlDeliveryQuote(member, body)
  })
}
