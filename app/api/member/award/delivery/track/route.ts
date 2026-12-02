import { z } from 'zod'

import { deliveryApi } from '@/lib/awards/delivery/api'
import { trackMemberDelivery } from '@/lib/awards/delivery/tracking-worker'

export const runtime = 'nodejs'
export const maxDuration = 60

export function POST(request: Request) {
  return deliveryApi(request, (member, body) => {
    z.object({}).strict().parse(body)
    return trackMemberDelivery(member.id)
  })
}
