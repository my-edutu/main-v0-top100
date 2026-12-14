import 'server-only'

import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { BookResult, TrackResult } from './types'

const baseUrl = 'https://express.api.dhl.com/mydhlapi'
const countryCode = z.string().regex(/^[A-Z]{2}$/)
const postalAddress = z.object({
  countryCode, postalCode: z.string().trim().max(12), cityName: z.string().trim().min(1).max(45),
  provinceCode: z.string().trim().min(2).max(35).optional(), addressLine1: z.string().trim().min(1).max(45),
  addressLine2: z.string().trim().min(1).max(45).optional(), addressLine3: z.string().trim().min(1).max(45).optional(),
})
const contact = z.object({
  fullName: z.string().trim().min(1).max(100), companyName: z.string().trim().min(1).max(100),
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/), email: z.email().max(70).optional(),
})
const party = z.object({ postalAddress, contactInformation: contact })
const parcel = z.object({
  weight: z.number().positive().max(70),
  dimensions: z.object({ length: z.number().positive().max(120), width: z.number().positive().max(80), height: z.number().positive().max(80) }),
})
const customs = z.object({
  description: z.string().trim().min(4).max(70), hsCode: z.string().regex(/^\d{6,12}$/),
  manufacturerCountry: countryCode, netWeight: z.number().positive(), valueNaira: z.number().positive(),
  exportReasonType: z.enum(['permanent', 'commercial_purpose_or_sale', 'gift']),
})
const shipment = z.object({ origin: party, recipient: party, parcel, customs: customs.optional() }).refine(value => (value.recipient.postalAddress.countryCode !== 'NG') === Boolean(value.customs), 'Check customs details for the destination.')
export type DhlAddress = z.infer<typeof postalAddress>
export type DhlParty = z.infer<typeof party>
export type DhlSelection = {
  shipment: z.infer<typeof shipment>
  productCode: string
  localProductCode?: string
  freightMinor: number
}

function readJson(value: string | undefined) {
  try { return JSON.parse(value ?? 'null') as unknown } catch { return null }
}

function credentials() {
  const username = process.env.DHL_API_USERNAME?.trim()
  const password = process.env.DHL_API_PASSWORD?.trim()
  if (!username || username.includes(':') || !password) return null
  return Buffer.from(username + ':' + password, 'utf8').toString('base64')
}

function settings(domestic = false) {
  const auth = credentials()
  const account = process.env.DHL_ACCOUNT_NUMBER?.trim()
  const origin = party.safeParse(readJson(process.env.DHL_AWARD_ORIGIN_JSON))
  const box = parcel.safeParse(readJson(process.env.DHL_AWARD_PARCEL_JSON))
  const declaration = customs.safeParse(readJson(process.env.DHL_AWARD_CUSTOMS_JSON))
  if (!auth || !account || !/^\d{9}$/.test(account) || !origin.success || !box.success ||
    origin.data.postalAddress.countryCode !== 'NG' || (!domestic && (!declaration.success || declaration.data.netWeight > box.data.weight))) return null
  return { auth, account, origin: origin.data, parcel: box.data, customs: domestic ? undefined : declaration.data }
}

export function dhlInternationalEnabled() {
  return process.env.DHL_AWARD_LIVE_ENABLED === 'true' && settings() !== null
}

export function dhlDomesticEnabled() {
  return process.env.DHL_DOMESTIC_LIVE_ENABLED === 'true' && settings(true) !== null
}

async function callDhl(auth: string, resource: string, body?: object, test = false, reference?: string) {
  const response = await fetch(baseUrl + (test ? '/test' : '') + resource, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + auth, Accept: 'application/json', 'Content-Type': 'application/json',
      'Message-Reference': reference ?? randomUUID().replace(/-/g, ''),
      'Message-Reference-Date': new Date().toUTCString(),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8_000),
  })
  if (!response.ok) throw new Error('DHL request failed.')
  return response.json() as Promise<unknown>
}

function plannedShippingDate(now: Date) {
  const lagos = new Date(now.getTime() + 60 * 60_000)
  do { lagos.setUTCDate(lagos.getUTCDate() + 1) } while ([0, 6].includes(lagos.getUTCDay()))
  return lagos.toISOString().slice(0, 10) + 'T12:00:00GMT+01:00'
}

const productCode = z.string().trim().regex(/^[A-Z0-9]{1,6}$/)
const rateResponse = z.object({ products: z.array(z.object({
  productCode, localProductCode: productCode.nullish(),
  totalPrice: z.array(z.object({ currencyType: z.string(), priceCurrency: z.string(), price: z.number().positive() })),
  deliveryCapabilities: z.object({ estimatedDeliveryDateAndTime: z.string().optional() }).nullish(),
})) })

function minorAmount(naira: number) {
  const value = Math.round(naira * 100)
  return Number.isSafeInteger(value) && value > 0 && Math.abs(naira - value / 100) < 0.0000001 ? value : null
}

async function rates(config: NonNullable<ReturnType<typeof settings>>, details: DhlSelection['shipment'],
  planned: string, test: boolean, selected?: Pick<DhlSelection, 'productCode' | 'localProductCode'>) {
  const result = rateResponse.parse(await callDhl(config.auth, '/rates', {
    customerDetails: { shipperDetails: details.origin.postalAddress, receiverDetails: details.recipient.postalAddress },
    accounts: [{ typeCode: 'shipper', number: config.account }],
    plannedShippingDateAndTime: planned, unitOfMeasurement: 'metric', isCustomsDeclarable: Boolean(details.customs),
    packages: [details.parcel],
    ...(details.customs ? { monetaryAmount: [{ typeCode: 'declaredValue', currency: 'NGN', value: details.customs.valueNaira }] } : {}),
    estimatedDeliveryDate: { isRequested: true, typeCode: 'QDDC' },
    ...(selected ?? { returnStandardProductsOnly: true }),
  }, test))
  return result.products.flatMap(product => {
    if (selected && (selected.productCode !== product.productCode || selected.localProductCode !== (product.localProductCode ?? undefined))) return []
    const charges = product.totalPrice.filter(price => price.currencyType === 'BILLC' && price.priceCurrency === 'NGN')
    const freightMinor = charges.length === 1 ? minorAmount(charges[0].price) : null
    if (!freightMinor) return []
    const date = product.deliveryCapabilities?.estimatedDeliveryDateAndTime?.slice(0, 10)
    return [{
      productCode: product.productCode, localProductCode: product.localProductCode ?? undefined, freightMinor,
      deliveryEta: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    }]
  }).sort((a, b) => a.freightMinor - b.freightMinor)
}

export async function quoteDhl(recipient: DhlParty, now = new Date()) {
  const config = settings()
  if (!config || recipient.postalAddress.countryCode === 'NG') throw new Error('DHL international shipping is unavailable.')
  return quoteRoute(config, recipient, now, !dhlInternationalEnabled())
}

export async function quoteDomesticDhl(recipient: DhlParty, now = new Date()) {
  const config = settings(true)
  if (!config || !dhlDomesticEnabled() || recipient.postalAddress.countryCode !== 'NG') throw new Error('DHL domestic shipping is unavailable.')
  return quoteRoute(config, recipient, now, false)
}

async function quoteRoute(config: NonNullable<ReturnType<typeof settings>>, recipient: DhlParty, now: Date, test: boolean) {
  const details = shipment.parse({ origin: config.origin, recipient, parcel: config.parcel, customs: config.customs })
  const [rate] = await rates(config, details, plannedShippingDate(now), test)
  if (!rate) throw new Error('DHL did not return a usable rate in naira.')
  const { deliveryEta, ...selected } = rate
  return { selection: { shipment: details, ...selected }, deliveryEta }
}

const waybillFormat = z.string().regex(/^\d{10}$/)
const bookingResponse = z.object({
  shipmentTrackingNumber: waybillFormat,
  documents: z.array(z.object({ typeCode: z.string(), imageFormat: z.string(), content: z.string() })).optional(),
})
export const dhlDocumentType = z.enum(['label', 'invoice', 'waybillDoc'])

export function dhlDocument(value: unknown, type: z.infer<typeof dhlDocumentType>): Uint8Array | null {
  if (!value || typeof value !== 'object') return null
  const documents = (value as { documents?: unknown }).documents
  if (!documents || typeof documents !== 'object') return null
  const content = (documents as Partial<Record<typeof type, unknown>>)[type]
  if (typeof content !== 'string' || content.length > 1_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) return null
  const pdf = Buffer.from(content, 'base64')
  return pdf.subarray(0, 5).toString() === '%PDF-' ? new Uint8Array(pdf) : null
}

export class DhlRateChanged extends Error {}

export async function bookDhl(deliveryId: string, selection: DhlSelection, now = new Date()): Promise<BookResult> {
  const details = shipment.parse(selection.shipment)
  const domestic = details.recipient.postalAddress.countryCode === 'NG'
  const config = settings(domestic)
  if (!config || !(domestic ? dhlDomesticEnabled() : dhlInternationalEnabled())) throw new DhlRateChanged('DHL booking is unavailable. No shipment was created.')
  const planned = plannedShippingDate(now)
  const selected = { productCode: productCode.parse(selection.productCode), localProductCode: selection.localProductCode }
  const [current] = await rates(config, details, planned, false, selected).catch(() => [])
  if (!current || current.freightMinor !== selection.freightMinor)
    throw new DhlRateChanged('DHL did not reconfirm the paid rate. No shipment was created.')

  const { customs: declaration, recipient, origin, parcel: box } = details
  const merchantReference = z.guid().parse(deliveryId).replace(/-/g, '').toUpperCase()
  const response = bookingResponse.parse(await callDhl(config.auth, '/shipments', {
    plannedShippingDateAndTime: planned, pickup: { isRequested: false }, ...selected,
    accounts: [{ typeCode: 'shipper', number: config.account }],
    customerReferences: [{ typeCode: 'CU', value: merchantReference }],
    customerDetails: { shipperDetails: origin, receiverDetails: { ...recipient, typeCode: 'private' } },
    outputImageProperties: { encodingFormat: 'pdf', imageOptions: [
      { typeCode: 'label', isRequested: true, hideAccountNumber: true },
      ...(declaration ? [{ typeCode: 'invoice', isRequested: true, invoiceType: 'commercial' }] : []),
    ] },
    content: declaration ? {
      packages: [box], description: declaration.description, isCustomsDeclarable: true,
      declaredValue: declaration.valueNaira, declaredValueCurrency: 'NGN', incoterm: 'DAP', unitOfMeasurement: 'metric',
      exportDeclarations: [{
        incoterm: 'DAP', exportReasonType: declaration.exportReasonType,
        invoice: { number: merchantReference, date: planned.slice(0, 10) },
        lineItems: [{
          number: 1, description: declaration.description, price: declaration.valueNaira,
          quantity: { value: 1, unitOfMeasurement: 'PCS' },
          commodityCodes: [{ typeCode: 'outbound', value: declaration.hsCode }],
          manufacturerCountry: declaration.manufacturerCountry,
          weight: { netValue: declaration.netWeight, grossValue: box.weight },
        }],
      }],
    } : { packages: [box], description: 'Award plaque', isCustomsDeclarable: false, unitOfMeasurement: 'metric' },
  }, false, merchantReference))
  const waybill = response.shipmentTrackingNumber
  const documents: Record<string, string> = {}
  for (const document of response.documents ?? []) {
    const type = dhlDocumentType.safeParse(document.typeCode)
    if (type.success && document.imageFormat.toUpperCase() === 'PDF' &&
      dhlDocument({ documents: { [type.data]: document.content } }, type.data)) documents[type.data] = document.content
  }
  return { waybill, trackingUrl: 'https://www.dhl.com/ng-en/home/tracking.html?tracking-id=' + waybill,
    raw: { provider: 'dhl', merchantReference, documentTypes: Object.keys(documents), documents } }
}

const tracker = z.object({ shipments: z.array(z.object({
  shipmentTrackingNumber: waybillFormat,
  events: z.array(z.object({ typeCode: z.string(), date: z.string(), time: z.string(), gmtOffset: z.string().optional() })).optional(),
})) })
const events: Record<string, { status: TrackResult['status']; description: string; rank: number; carrierStatus?: string }> = {
  OK: { status: 'delivered', description: 'DHL delivered the parcel', rank: 3 },
  DF: { status: 'in_transit', description: 'Parcel departed a DHL facility', rank: 2 },
  AF: { status: 'in_transit', description: 'Parcel arrived at a DHL facility', rank: 2 },
  WC: { status: 'in_transit', description: 'Parcel is out for delivery with DHL', rank: 2 },
  PU: { status: 'dispatched', carrierStatus: 'collected', description: 'DHL collected the parcel', rank: 1 },
}

export async function trackDhl(waybill: string): Promise<TrackResult> {
  const auth = credentials()
  if (!auth) throw new Error('DHL tracking credentials are unavailable.')
  const id = waybillFormat.parse(waybill)
  const response = tracker.parse(await callDhl(auth, '/shipments/' + id + '/tracking?requestGMTOffsetPerEvent=true'))
  const tracking = response.shipments.find(item => item.shipmentTrackingNumber === id)
  const [latest] = (tracking?.events ?? []).flatMap(event => {
    const state = events[event.typeCode]
    if (!state) return []
    return [{ ...state, date: event.date, time: event.time, offset: event.gmtOffset }]
  }).sort((a, b) => b.rank - a.rank || (b.date + b.time).localeCompare(a.date + a.time))
  if (!latest) return { status: 'unknown', description: '', raw: null }
  const { status, carrierStatus, description, date, time, offset } = latest
  const eventAt = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? date + 'T' + time + offset : null
  return { status, carrierStatus, description, raw: { eventAt } }
}
