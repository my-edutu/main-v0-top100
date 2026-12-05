import 'server-only'
import { z } from 'zod'
import type { CourierStatus, TrackResult } from './types'

const baseUrl = 'https://api-docs.ecommerce.nipost.gov.ng'
const eventSchema = z.object({
  status: z.string().nullish(),
  description: z.string().nullish(),
  timestamp: z.string().nullish(),
})
const trackingSchema = z.object({
  shipments: z.array(z.object({
    tracking_number: z.string().nullish(),
    status: z.string().nullish(),
    date_delivered: z.string().nullish(),
    last_tracking_event: eventSchema.nullish(),
  })).nullish(),
})
const statuses: Record<string, CourierStatus> = {
  delivered: 'delivered', delivery_completed: 'delivered',
  in_delivery: 'in_transit', delivery_started: 'in_transit',
  in_transit: 'in_transit', delivery_in_transit: 'in_transit', in_transfer: 'in_transit',
  shipped: 'in_transit', arrived_at_destination_hub: 'in_transit',
}

export function nipostApiConfigured(env = process.env) {
  return Boolean(env.NIPOST_API_KEY?.trim())
}

async function nipostRequest(path: '/accounts/balance' | '/shipments/track', body?: object, fetcher = fetch) {
  const key = process.env.NIPOST_API_KEY?.trim()
  if (!key) throw new Error('NIPOST API is not configured.')
  const query = new URLSearchParams({ live_mode: 'true' })
  const entityId = process.env.NIPOST_ENTITY_ID?.trim()
  if (entityId) query.set('entity_id', entityId)
  const response = await fetcher(baseUrl + path + '?' + query, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(6_000),
  })
  if (!response.ok) throw new Error('NIPOST API request failed (' + response.status + ').')
  return response.json()
}

export async function verifyNipostApiAccess() {
  const result = await nipostRequest('/accounts/balance')
  return z.object({ account_id: z.string(), currency: z.string() }).safeParse(result).success
}

export const nipostTracking = {
  name: 'nipost',
  async track(waybill: string, fetcher = fetch): Promise<TrackResult> {
    const code = waybill.toUpperCase()
    const result = trackingSchema.parse(await nipostRequest('/shipments/track', { shipment_codes: [code] }, fetcher))
    const shipment = result.shipments?.find(item => item.tracking_number?.toUpperCase() === code)
    const event = shipment?.last_tracking_event
    const carrierStatus = event?.status ?? shipment?.status ?? null
    const status = shipment?.date_delivered ? 'delivered' : (carrierStatus && statuses[carrierStatus]) || 'unknown'
    return { status, carrierStatus: ['pickup_completed', 'drop_off_completed', 'accepted'].includes(carrierStatus ?? '') ? 'collected' : carrierStatus, description: event?.description ?? 'No NIPOST tracking update yet.',
      raw: { eventAt: status === 'delivered' ? shipment?.date_delivered ?? event?.timestamp : event?.timestamp } }
  },
}
