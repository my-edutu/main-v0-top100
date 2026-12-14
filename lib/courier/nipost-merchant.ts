import 'server-only'

import { z } from 'zod'
import type { BookResult, TrackResult } from './types'

const reference = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{3,79}$/)
const address = z.object({
  first_name: z.string().trim().min(1).max(150),
  last_name: z.string().trim().max(150),
  street: z.string().trim().min(4).max(402),
  street_line_2: z.string().trim().max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  country: z.literal('NG'),
  post_code: z.string().regex(/^\d{6}$/),
  phone: z.string().regex(/^\+\d{8,15}$/),
  email: z.email(),
})
const config = z.object({
  baseUrl: z.url({ protocol: /^https$/, hostname: /^(?:[a-z0-9-]+\.)+nipost\.gov\.ng$/ }),
  apiKey: z.string().trim().min(1),
  origin: address,
  weight: z.number().finite().positive(),
})
type MerchantConfig = z.infer<typeof config>
export type NipostAddress = z.infer<typeof address>
type Shipment = {
  origin: NipostAddress
  destination: NipostAddress
  weight: number
  delivery_type: 'doorstep'
  pickup_type: 'drop_off'
  package_type: 'general'
  currency: 'NGN'
  channel: 'api'
}
export type NipostSelection = {
  shipment: Shipment
  serviceCode: string
  postageMinor: number
}

function merchantConfig(): MerchantConfig | null {
  let origin: unknown
  try { origin = JSON.parse(process.env.NIPOST_ORIGIN_JSON ?? '{}') } catch { return null }
  const parsed = config.safeParse({
    baseUrl: process.env.NIPOST_API_BASE_URL,
    apiKey: process.env.NIPOST_API_KEY,
    origin,
    weight: Number(process.env.NIPOST_PARCEL_WEIGHT_KG),
  })
  if (!parsed.success) return null
  const url = new URL(parsed.data.baseUrl)
  if (url.username || url.password || url.search || url.hash || url.port) return null
  return parsed.data
}

export function isNipostMerchantEnabled() {
  return process.env.NIPOST_LIVE_ENABLED === 'true' && merchantConfig() !== null
}

async function post(settings: MerchantConfig, path: 'quote' | 'create' | 'track', body: object, live: boolean): Promise<unknown> {
  const url = new URL(settings.baseUrl.replace(/\/+$/, '') + '/shipments/' + path)
  url.searchParams.set('live_mode', String(live))
  const response = await fetch(url, {
    method: 'POST', headers: {
      Authorization: 'Bearer ' + settings.apiKey,
      'Content-Type': 'application/json', Accept: 'application/json',
    },
    redirect: 'error', signal: AbortSignal.timeout(10_000), cache: 'no-store', body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('NIPOST merchant request failed.')
  return response.json()
}

// This response shape is based on the provider's related Sendbox examples.
// Validate against a NIPOST merchant account before enabling live checkout.
const rateResponse = z.object({
  status: z.literal('successful'),
  rate: z.object({
    currency: z.literal('NGN'),
    is_enabled: z.literal(true),
    fee: z.number().positive(),
    service_code: reference,
    sla_description: z.string().trim().max(160).nullish(),
  }),
})

function kobo(naira: number) {
  const amount = Math.round(naira * 100)
  if (!Number.isSafeInteger(amount) || Math.abs(amount / 100 - naira) > 0.0000001) return null
  return amount
}

async function readRate(settings: MerchantConfig, shipment: Shipment, live: boolean, serviceCode?: string) {
  const response = rateResponse.safeParse(await post(settings, 'quote', {
    ...shipment, ...(serviceCode ? { service_code: serviceCode } : {}),
  }, live))
  if (!response.success) throw new Error('NIPOST did not confirm a payable rate.')
  const rate = response.data.rate
  const postageMinor = kobo(rate.fee)
  if (!postageMinor || (serviceCode && serviceCode !== rate.service_code)) throw new Error('NIPOST rate changed.')
  return { postageMinor, serviceCode: rate.service_code, deliveryEta: rate.sla_description ?? null }
}

export async function quoteNipost(destination: NipostAddress) {
  const settings = merchantConfig()
  if (!settings) throw new Error('NIPOST merchant settings are incomplete.')
  const shipment: Shipment = {
    origin: settings.origin, destination: address.parse(destination), weight: settings.weight,
    delivery_type: 'doorstep', pickup_type: 'drop_off', package_type: 'general', currency: 'NGN', channel: 'api',
  }
  const rate = await readRate(settings, shipment, process.env.NIPOST_LIVE_ENABLED === 'true')
  return { selection: { shipment, serviceCode: rate.serviceCode, postageMinor: rate.postageMinor }, deliveryEta: rate.deliveryEta }
}

const createResponse = z.object({
  id: z.union([reference, z.number().int().positive()]).optional(),
  code: reference.optional(),
  currency: z.literal('NGN').optional(),
  paid: z.number().nonnegative().optional(),
  fee: z.number().nonnegative().optional(),
  current_status: z.object({ code: z.string() }).optional(),
})

export class NipostBookingReview extends Error {
  constructor(message: string, readonly merchantReference?: string) { super(message) }
}

export async function bookNipost(selection: NipostSelection): Promise<BookResult> {
  const settings = merchantConfig()
  if (!settings || process.env.NIPOST_LIVE_ENABLED !== 'true') throw new NipostBookingReview('NIPOST merchant booking is disabled.')
  const rate = await readRate(settings, selection.shipment, true, selection.serviceCode).catch(() => null)
  if (!rate || rate.postageMinor !== selection.postageMinor)
    throw new NipostBookingReview('NIPOST could not reconfirm the saved rate. No shipment was created.')
  const result = createResponse.safeParse(await post(settings, 'create', {
    ...selection.shipment, service_code: selection.serviceCode,
    auto_pay: true, payment_source_code: 'wallet', auto_generate_label: true,
  }, true))
  if (!result.success) throw new NipostBookingReview('NIPOST returned an unrecognised booking result. Check the merchant portal before booking again.')
  const shipment = result.data
  const merchantReference = shipment.code ?? shipment.id?.toString()
  if (!shipment.code || shipment.current_status?.code !== 'pending' || shipment.currency !== 'NGN' ||
      shipment.paid === undefined || shipment.fee === undefined ||
      kobo(shipment.paid) !== selection.postageMinor || kobo(shipment.fee) !== selection.postageMinor)
    throw new NipostBookingReview('NIPOST did not confirm the shipment and wallet charge. Check the merchant portal before booking again.', merchantReference)
  return { waybill: shipment.code, trackingUrl: null, raw: { provider: 'nipost_api', shipmentCode: shipment.code, shipmentId: shipment.id ?? null } }
}

const trackingItem = z.object({
  code: reference,
  status_code: z.string().optional(),
  status: z.object({ code: z.string() }).nullish(),
  last_updated: z.string().optional(),
})
const trackingResponse = z.union([z.array(trackingItem), trackingItem])

export async function trackNipost(waybill: string): Promise<TrackResult> {
  const settings = merchantConfig()
  if (!settings) throw new Error('NIPOST merchant settings are incomplete.')
  const data = trackingResponse.parse(await post(settings, 'track', { shipment_codes: [reference.parse(waybill)] }, true))
  const entry = Array.isArray(data) ? data.find(item => item.code === waybill) : data.code === waybill ? data : null
  const code = entry?.status_code ?? entry?.status?.code
  const raw = { updatedAt: entry?.last_updated }
  switch (code) {
    case 'pending': return { status: 'dispatched', description: 'NIPOST shipment booked', raw }
    case 'pickup_completed': return { status: 'dispatched', carrierStatus: 'collected', description: 'NIPOST collected the parcel', raw }
    case 'in_delivery':
    case 'in_transit': return { status: 'in_transit', description: 'Parcel in transit with NIPOST', raw }
    case 'delivered': return { status: 'delivered', description: 'NIPOST delivered the parcel', raw }
    default: return { status: 'unknown', description: '', raw }
  }
}
