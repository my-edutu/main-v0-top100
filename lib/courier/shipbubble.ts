// lib/courier/shipbubble.ts
//
// Shipbubble's Nigeria doorstep fallback adapter. This module is intentionally
// independent of the existing GIG adapter: the Shipbubble quote token and the
// selected courier are part of the paid-order contract and must be persisted
// unchanged until booking.
//
// API facts verified against https://docs.shipbubble.com on 2026-12-02:
//   POST /shipping/address/validate
//   POST /shipping/fetch_rates
//   POST /shipping/labels
//   GET  /shipping/labels
// Requests are relative to https://api.shipbubble.com/v1 and use a Bearer API
// key. The rates API uses the intentionally misspelled `reciever_address_code`
// field. Only `service_type: pickup` rates are accepted by this adapter.
//
// Keep this module in a server-only import graph. The API key is read from
// process.env and must never be prefixed with NEXT_PUBLIC_.

import {
  shipbubbleEnv,
  shipbubbleEnvFlag,
  shipbubbleEnvNumber,
  shipbubbleRequest,
  type ShipbubbleHttpResult,
} from './shipbubble-http'

export type ShipbubbleCourierId = string | number

export type ShipbubbleAddressInput = {
  name: string
  email: string
  phone: string
  /** A complete address string; include town/state/country for best matching. */
  address: string
  latitude?: number
  longitude?: number
}

/** Input shape deliberately mirrors the existing courier quote fields. */
export type ShipbubbleQuoteInput = {
  recipientName: string
  email: string
  phone: string
  addressLine1: string
  addressLine2?: string
  city: string
  state: string
  country: string
  postalCode?: string
  latitude?: number
  longitude?: number
  /** Shipbubble accepts a YYYY-MM-DD pickup date, at most seven days ahead. */
  pickupDate?: string
  deliveryInstructions?: string
}

export type ShipbubbleValidatedAddress = {
  addressCode: number
  name: string
  email: string
  phone: string
  formattedAddress: string | null
  country: string | null
  countryCode: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  latitude: number | null
  longitude: number | null
}

/**
 * Persist this exact object with the paid order. `requestToken`, `courierId`
 * and `serviceCode` are the physical-carrier selection; changing any of them
 * after payment would book a different carrier than the member selected.
 */
export type ShipbubbleSelection = {
  provider: 'shipbubble'
  requestToken: string
  courierId: ShipbubbleCourierId
  serviceCode: string
  serviceType: 'pickup'
  shippingKobo: number
  currency: 'NGN'
}

export type ShipbubbleServiceOption = {
  courierId: ShipbubbleCourierId
  courierName: string
  serviceCode: string
  serviceType: 'pickup'
  shippingNaira: number
  shippingKobo: number
  currency: 'NGN'
  pickupEta: string | null
  pickupEtaTime: string | null
  deliveryEta: string | null
  deliveryEtaTime: string | null
  trackingLevel: number | null
  selection: ShipbubbleSelection
}

export type ShipbubbleFailureCode =
  | 'disabled'
  | 'configuration'
  | 'invalid_recipient'
  | 'outside_nigeria'
  | 'outside_pilot'
  | 'invalid_pickup_date'
  | 'invalid_address'
  | 'address_validation'
  | 'no_doorstep_service'
  | 'no_rates'
  | 'invalid_response'
  | 'carrier_error'
  | 'timeout'
  | 'network'
  | 'http_error'

export type ShipbubbleFailure = {
  ok: false
  code: ShipbubbleFailureCode
  reason: string
  raw: unknown
}

export type ShipbubbleAddressResult =
  | { ok: true; address: ShipbubbleValidatedAddress; raw: unknown }
  | ShipbubbleFailure

export type ShipbubbleQuoteResult =
  | {
      ok: true
      shippingKobo: number
      currency: 'NGN'
      /** Cheapest verified pickup option; callers may persist another option from `services`. */
      selected: ShipbubbleSelection
      services: ShipbubbleServiceOption[]
      senderAddress: ShipbubbleValidatedAddress
      recipientAddress: ShipbubbleValidatedAddress
      pickupDate: string
      raw: unknown
    }
  | ShipbubbleFailure

export type ShipbubbleBookInput = {
  orderId: string
  /** Must be the server-persisted selection from a successful quote. */
  selection: ShipbubbleSelection
}

export type ShipbubbleBookResult = {
  providerOrderId: string
  /** Tracking code when supplied, otherwise the provider order id. */
  waybill: string
  trackingCode: string | null
  trackingUrl: string | null
  courierName: string | null
  carrierStatus: string | null
  raw: unknown
}

export type ShipbubbleCourierStatus = 'dispatched' | 'in_transit' | 'delivered' | 'unknown'

export type ShipbubbleTrackResult = {
  status: ShipbubbleCourierStatus
  description: string
  carrierStatus: string | null
  trackingUrl: string | null
  raw: unknown
}

export interface ShipbubbleAdapter {
  readonly name: 'shipbubble'
  validateAddress(input: ShipbubbleAddressInput): Promise<ShipbubbleAddressResult>
  quote(input: ShipbubbleQuoteInput): Promise<ShipbubbleQuoteResult>
  book(input: ShipbubbleBookInput): Promise<ShipbubbleBookResult>
  track(identifier: string): Promise<ShipbubbleTrackResult>
}

type ShipbubbleOrigin = ShipbubbleAddressInput & {
  country: string
  addressCode: number | null
}

type ShipbubbleParcel = {
  categoryId: number
  name: string
  description: string
  unitWeightKg: number
  unitAmountNaira: number
  quantity: number
  lengthCm: number
  widthCm: number
  heightCm: number
}

type ShipbubbleConfiguration = {
  apiKey: string
  baseUrl: string
  origin: ShipbubbleOrigin
  parcel: ShipbubbleParcel
  pilotLocations: string[]
  retries: number
  timeoutMs: number
}

type ApiConfiguration = {
  apiKey: string
  baseUrl: string
  retries: number
  timeoutMs: number
}

type ConfigurationResult =
  | { ok: true; configuration: ShipbubbleConfiguration }
  | ShipbubbleFailure

type ApiConfigurationResult =
  | { ok: true; configuration: ApiConfiguration }
  | ShipbubbleFailure

const MEMBER_CONFIGURATION_FAILURE =
  'Shipbubble doorstep delivery is not configured for this pilot. Contact Top100 for a delivery option.'
const MEMBER_DISABLED_FAILURE =
  'Shipbubble doorstep delivery is not enabled for this pilot. Contact Top100 for a delivery option.'
const MEMBER_QUOTE_FAILURE =
  'Shipbubble could not calculate a doorstep delivery cost for these details. Try again or contact Top100 for help.'
const MEMBER_ADDRESS_FAILURE =
  'We could not verify this delivery address. Check the address and try again.'
const MEMBER_NO_DOORSTEP_SERVICE =
  'No Shipbubble doorstep courier is available for this address. Try another delivery option or contact Top100 for help.'

const RATE_PATH = 'shipping/fetch_rates'
const VALIDATE_ADDRESS_PATH = 'shipping/address/validate'
const BOOK_PATH = 'shipping/labels'
const TRACK_PATH = 'shipping/labels'
const MAX_TRACK_PAGES = 100

let originAddressCache:
  | { fingerprint: string; address: ShipbubbleValidatedAddress; expiresAt: number }
  | null = null

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function scalarString(value: unknown): string | null {
  if (typeof value === 'string') return nonEmptyString(value)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/[₦,\s]/g, '')
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function positiveInteger(value: unknown): number | null {
  const parsed = finiteNumber(value)
  return parsed !== null && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function positiveNumber(value: unknown): number | null {
  const parsed = finiteNumber(value)
  return parsed !== null && parsed > 0 ? parsed : null
}

function emailLooksValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function normalizeLocation(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\bstate\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeState(value: string): string {
  const normalized = normalizeLocation(value)
  return normalized === 'fct' || normalized === 'federal capital territory' || normalized === 'abuja fct'
    ? 'abuja'
    : normalized
}

function isNigeria(value: string | null | undefined): boolean {
  const normalized = normalizeLocation(value ?? '')
  return normalized === 'ng' || normalized === 'nigeria' || normalized === 'nigerian'
}

function requiredEnv(name: string): string | null {
  const value = process.env[name]?.trim()
  return value ? value : null
}

function parseOptionalCoordinate(name: string): { value: number | null; present: boolean; valid: boolean } {
  const raw = process.env[name]?.trim() ?? ''
  if (!raw) return { value: null, present: false, valid: true }
  const value = Number(raw)
  return { value: Number.isFinite(value) ? value : null, present: true, valid: Number.isFinite(value) }
}

function parsePilotLocations(): { values: string[]; error: string | null } {
  const raw = process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON?.trim()
  if (!raw) return { values: [], error: 'must be configured' }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return { values: [], error: 'must be a non-empty array of location names' }
    if (parsed.some((value) => typeof value !== 'string' || !normalizeLocation(value))) {
      return { values: [], error: 'must contain only non-empty location names' }
    }
    const values = parsed.map((value) => normalizeState(value as string)).filter(Boolean)
    return { values: [...new Set(values)], error: null }
  } catch {
    return { values: [], error: 'must be valid JSON' }
  }
}

function disabledFailure(): ShipbubbleFailure {
  return { ok: false, code: 'disabled', reason: MEMBER_DISABLED_FAILURE, raw: null }
}

function configurationFailure(message = MEMBER_CONFIGURATION_FAILURE): ShipbubbleFailure {
  return { ok: false, code: 'configuration', reason: message, raw: null }
}

function apiConfiguration(): ApiConfigurationResult {
  if (!shipbubbleEnvFlag('SHIPBUBBLE_ENABLED', false)) return disabledFailure()

  const apiKey = requiredEnv('SHIPBUBBLE_API_KEY')
  if (!apiKey) return configurationFailure()

  return {
    ok: true,
    configuration: {
      apiKey,
      baseUrl: shipbubbleEnv('SHIPBUBBLE_API_BASE_URL', 'https://api.shipbubble.com/v1'),
      retries: Math.max(0, Math.floor(shipbubbleEnvNumber('SHIPBUBBLE_RETRIES', 1))),
      timeoutMs: Math.max(1, Math.floor(shipbubbleEnvNumber('SHIPBUBBLE_TIMEOUT_MS', 12_000))),
    },
  }
}

function fullConfiguration(): ConfigurationResult {
  const api = apiConfiguration()
  if (!api.ok) return api

  const originName = requiredEnv('SHIPBUBBLE_ORIGIN_NAME')
  const originEmail = requiredEnv('SHIPBUBBLE_ORIGIN_EMAIL')
  const originPhone = requiredEnv('SHIPBUBBLE_ORIGIN_PHONE')
  const originAddress = requiredEnv('SHIPBUBBLE_ORIGIN_ADDRESS')
  const originCountry = requiredEnv('SHIPBUBBLE_ORIGIN_COUNTRY')
  if (!originName || !originEmail || !originPhone || !originAddress || !originCountry || !emailLooksValid(originEmail)) {
    return configurationFailure()
  }
  if (!isNigeria(originCountry)) return configurationFailure()

  const originLatitude = parseOptionalCoordinate('SHIPBUBBLE_ORIGIN_LATITUDE')
  const originLongitude = parseOptionalCoordinate('SHIPBUBBLE_ORIGIN_LONGITUDE')
  if (!originLatitude.valid || !originLongitude.valid || originLatitude.present !== originLongitude.present) {
    return configurationFailure()
  }

  const rawOriginAddressCode = requiredEnv('SHIPBUBBLE_ORIGIN_ADDRESS_CODE')
  const originAddressCode = rawOriginAddressCode ? positiveInteger(rawOriginAddressCode) : null
  if (rawOriginAddressCode && originAddressCode === null) return configurationFailure()

  const categoryId = positiveInteger(requiredEnv('SHIPBUBBLE_PACKAGE_CATEGORY_ID'))
  const name = requiredEnv('SHIPBUBBLE_PACKAGE_NAME')
  const description = requiredEnv('SHIPBUBBLE_PACKAGE_DESCRIPTION')
  const unitWeightKg = positiveNumber(requiredEnv('SHIPBUBBLE_PACKAGE_UNIT_WEIGHT_KG'))
  const unitAmountNaira = positiveNumber(requiredEnv('SHIPBUBBLE_PACKAGE_UNIT_AMOUNT_NAIRA'))
  const quantity = positiveInteger(requiredEnv('SHIPBUBBLE_PACKAGE_QUANTITY'))
  const lengthCm = positiveNumber(requiredEnv('SHIPBUBBLE_PACKAGE_LENGTH_CM'))
  const widthCm = positiveNumber(requiredEnv('SHIPBUBBLE_PACKAGE_WIDTH_CM'))
  const heightCm = positiveNumber(requiredEnv('SHIPBUBBLE_PACKAGE_HEIGHT_CM'))
  if (
    categoryId === null ||
    !name ||
    !description ||
    unitWeightKg === null ||
    unitAmountNaira === null ||
    quantity === null ||
    lengthCm === null ||
    widthCm === null ||
    heightCm === null
  ) {
    return configurationFailure()
  }

  const pilot = parsePilotLocations()
  if (pilot.error) return configurationFailure()

  return {
    ok: true,
    configuration: {
      ...api.configuration,
      origin: {
        name: originName,
        email: originEmail,
        phone: originPhone,
        address: originAddress,
        country: originCountry,
        addressCode: originAddressCode,
        ...(originLatitude.value === null ? {} : { latitude: originLatitude.value }),
        ...(originLongitude.value === null ? {} : { longitude: originLongitude.value }),
      },
      parcel: {
        categoryId,
        name,
        description,
        unitWeightKg,
        unitAmountNaira,
        quantity,
        lengthCm,
        widthCm,
        heightCm,
      },
      pilotLocations: pilot.values,
    },
  }
}

/** Explicit opt-in flag; credentials alone never activate this adapter. */
export function isShipbubbleEnabled(): boolean {
  return shipbubbleEnvFlag('SHIPBUBBLE_ENABLED', false)
}

/** True only when the opt-in, API key, real origin and real parcel are present. */
export function isShipbubbleConfigured(): boolean {
  return fullConfiguration().ok
}

/** Clear the module-level origin validation cache in tests or after config rotation. */
export function resetShipbubbleOriginAddressCache(): void {
  originAddressCache = null
}

function inputAddress(input: ShipbubbleQuoteInput): ShipbubbleAddressInput {
  return {
    name: input.recipientName,
    email: input.email,
    phone: input.phone,
    address: [
      input.addressLine1,
      input.addressLine2,
      input.city,
      input.state,
      input.postalCode,
      input.country,
    ]
      .map((value) => value?.trim() ?? '')
      .filter(Boolean)
      .join(', '),
    ...(input.latitude === undefined ? {} : { latitude: input.latitude }),
    ...(input.longitude === undefined ? {} : { longitude: input.longitude }),
  }
}

function validateAddressInput(input: ShipbubbleAddressInput): string | null {
  if (!nonEmptyString(input.name) || !nonEmptyString(input.email) || !nonEmptyString(input.phone) || !nonEmptyString(input.address)) {
    return 'required fields are missing'
  }
  if (!emailLooksValid(input.email.trim())) return 'email is invalid'

  const hasLatitude = input.latitude !== undefined
  const hasLongitude = input.longitude !== undefined
  if (hasLatitude !== hasLongitude) return 'latitude and longitude must be supplied together'
  if (hasLatitude && (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude))) {
    return 'coordinates are invalid'
  }
  return null
}

function validatedAddressFromPayload(
  input: ShipbubbleAddressInput,
  payload: unknown,
): ShipbubbleValidatedAddress | null {
  const data = record(payload)
  if (!data) return null
  const addressCode = positiveInteger(data.address_code)
  if (addressCode === null) return null

  return {
    addressCode,
    name: nonEmptyString(data.name) ?? input.name.trim(),
    email: nonEmptyString(data.email) ?? input.email.trim(),
    phone: nonEmptyString(data.phone) ?? input.phone.trim(),
    formattedAddress: nonEmptyString(data.formatted_address),
    country: nonEmptyString(data.country),
    countryCode: nonEmptyString(data.country_code)?.toUpperCase() ?? null,
    city: nonEmptyString(data.city),
    state: nonEmptyString(data.state),
    postalCode: scalarString(data.postal_code),
    latitude: finiteNumber(data.latitude),
    longitude: finiteNumber(data.longitude),
  }
}

function resultFailure(
  scope: string,
  result: Extract<ShipbubbleHttpResult, { ok: false }>,
  raw: unknown = result.data,
): ShipbubbleFailure {
  console.error(`[shipbubble] ${scope} failed (${result.kind}${result.status ? ` ${result.status}` : ''}): ${result.error}`)
  const code: ShipbubbleFailureCode =
    result.kind === 'configuration'
      ? 'configuration'
      : result.kind === 'timeout'
        ? 'timeout'
        : result.kind === 'network'
          ? 'network'
          : 'carrier_error'
  return {
    ok: false,
    code,
    reason: scope === 'address' ? MEMBER_ADDRESS_FAILURE : MEMBER_QUOTE_FAILURE,
    raw,
  }
}

function providerData(payload: unknown): { data: unknown; successful: boolean } {
  const body = record(payload)
  return { data: body?.data, successful: body?.status === 'success' }
}

/** Convert a provider amount in naira into safe integer kobo. */
export function shipbubbleNairaToKobo(naira: unknown): number | null {
  const amount = finiteNumber(naira)
  if (amount === null || amount <= 0) return null
  const kobo = Math.round(amount * 100)
  return Number.isSafeInteger(kobo) && kobo > 0 ? kobo : null
}

function fingerprintOrigin(origin: ShipbubbleOrigin): string {
  return [
    origin.name,
    origin.email,
    origin.phone,
    origin.address,
    origin.country,
    origin.latitude ?? '',
    origin.longitude ?? '',
    origin.addressCode ?? '',
  ].join('|')
}

async function originAddress(configuration: ShipbubbleConfiguration): Promise<ShipbubbleAddressResult> {
  const origin = configuration.origin
  if (origin.addressCode !== null) {
    return {
      ok: true,
      address: {
        addressCode: origin.addressCode,
        name: origin.name,
        email: origin.email,
        phone: origin.phone,
        formattedAddress: origin.address,
        country: origin.country,
        countryCode: 'NG',
        city: null,
        state: null,
        postalCode: null,
        latitude: origin.latitude ?? null,
        longitude: origin.longitude ?? null,
      },
      raw: null,
    }
  }

  const fingerprint = fingerprintOrigin(origin)
  if (originAddressCache && originAddressCache.fingerprint === fingerprint && originAddressCache.expiresAt > Date.now()) {
    return { ok: true, address: originAddressCache.address, raw: null }
  }

  const result = await shipbubbleCourier.validateAddress(origin)
  if (!result.ok) return result
  if (result.address.countryCode && result.address.countryCode !== 'NG' && !isNigeria(result.address.country)) {
    return { ok: false, code: 'outside_nigeria', reason: MEMBER_CONFIGURATION_FAILURE, raw: result.raw }
  }

  originAddressCache = {
    fingerprint,
    address: result.address,
    expiresAt: Date.now() + Math.max(60_000, shipbubbleEnvNumber('SHIPBUBBLE_ORIGIN_ADDRESS_CACHE_MS', 86_400_000)),
  }
  return result
}

function pilotAllows(input: ShipbubbleQuoteInput, pilotLocations: string[]): boolean {
  const candidateLocations = [normalizeLocation(input.city), normalizeState(input.state)].filter(Boolean)
  return pilotLocations.some((location) => candidateLocations.includes(location))
}

/** GIG is the primary carrier; Shipbubble is only a fallback, never a duplicate offer. */
function isGigOffer(courierName: string, serviceCode: string): boolean {
  const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
  return [courierName, serviceCode].some((value) => {
    const normalized = compact(value)
    return normalized === 'gig' || normalized === 'gigl' || normalized.startsWith('giglogistic')
  })
}

function validatedRecipientMatchesInput(input: ShipbubbleQuoteInput, address: ShipbubbleValidatedAddress): boolean {
  // The provider must confirm both country fields. Do not infer Nigeria from
  // the member's form or silently quote an address whose country is unknown.
  const countryCode = normalizeLocation(address.countryCode ?? '')
  const country = normalizeLocation(address.country ?? '')
  if (countryCode !== 'ng' || !isNigeria(country)) return false

  // When the member supplied a state, Shipbubble must return the same state.
  // FCT and Abuja are the same Nigerian jurisdiction for this comparison.
  const requestedState = normalizeState(input.state)
  if (requestedState) {
    const validatedState = normalizeState(address.state ?? '')
    if (!validatedState || validatedState !== requestedState) return false
  }
  return true
}

function nigeriaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function pickupDate(input: ShipbubbleQuoteInput): string | ShipbubbleFailure {
  const value = input.pickupDate?.trim() || nigeriaDate()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { ok: false, code: 'invalid_pickup_date', reason: MEMBER_QUOTE_FAILURE, raw: null }
  }
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
    return { ok: false, code: 'invalid_pickup_date', reason: MEMBER_QUOTE_FAILURE, raw: null }
  }
  const today = nigeriaDate()
  const [todayYear, todayMonth, todayDay] = today.split('-').map(Number)
  const daysFromToday = (date.getTime() - Date.UTC(todayYear, todayMonth - 1, todayDay)) / 86_400_000
  if (daysFromToday < 0 || daysFromToday > 7) {
    return { ok: false, code: 'invalid_pickup_date', reason: MEMBER_QUOTE_FAILURE, raw: null }
  }
  return value
}

function ratesBody(
  configuration: ShipbubbleConfiguration,
  senderAddressCode: number,
  recipientAddressCode: number,
  date: string,
  deliveryInstructions?: string,
): Record<string, unknown> {
  const parcel = configuration.parcel
  return {
    sender_address_code: senderAddressCode,
    // The spelling is Shipbubble's documented API field, including "reciever".
    reciever_address_code: recipientAddressCode,
    pickup_date: date,
    category_id: parcel.categoryId,
    package_items: [
      {
        name: parcel.name,
        description: parcel.description,
        unit_weight: parcel.unitWeightKg,
        unit_amount: parcel.unitAmountNaira,
        quantity: parcel.quantity,
      },
    ],
    // Doorstep only. Dropoff rates are deliberately filtered out as well.
    service_type: 'pickup',
    ...(deliveryInstructions?.trim() ? { delivery_instructions: deliveryInstructions.trim() } : {}),
    package_dimension: {
      length: parcel.lengthCm,
      width: parcel.widthCm,
      height: parcel.heightCm,
    },
  }
}

function parseServiceOption(
  value: unknown,
  requestToken: string,
): ShipbubbleServiceOption | null {
  const row = record(value)
  if (!row) return null
  const serviceType = nonEmptyString(row.service_type)?.toLowerCase()
  if (serviceType !== 'pickup') return null

  const courierId = typeof row.courier_id === 'number' && Number.isFinite(row.courier_id)
    ? row.courier_id
    : nonEmptyString(row.courier_id)
  const serviceCode = nonEmptyString(row.service_code)
  if (courierId === null || courierId === undefined || !serviceCode) return null
  const courierName = nonEmptyString(row.courier_name) ?? serviceCode
  if (isGigOffer(courierName, serviceCode)) return null

  const rateCardAmount = positiveNumber(row.rate_card_amount)
  const totalAmount = positiveNumber(row.total)
  const shippingNaira = rateCardAmount ?? totalAmount
  if (shippingNaira === null) return null
  const shippingKobo = shipbubbleNairaToKobo(shippingNaira)
  if (shippingKobo === null) return null

  const currency = (nonEmptyString(row.rate_card_currency) ?? nonEmptyString(row.currency))?.toUpperCase()
  if (currency !== 'NGN') return null

  const selection: ShipbubbleSelection = {
    provider: 'shipbubble',
    requestToken,
    courierId,
    serviceCode,
    serviceType: 'pickup',
    shippingKobo,
    currency: 'NGN',
  }

  return {
    courierId,
    courierName,
    serviceCode,
    serviceType: 'pickup',
    shippingNaira,
    shippingKobo,
    currency: 'NGN',
    pickupEta: nonEmptyString(row.pickup_eta),
    pickupEtaTime: nonEmptyString(row.pickup_eta_time),
    deliveryEta: nonEmptyString(row.delivery_eta),
    deliveryEtaTime: nonEmptyString(row.delivery_eta_time),
    trackingLevel: finiteNumber(row.tracking_level),
    selection,
  }
}

function parseRates(payload: unknown):
  | { ok: true; requestToken: string; services: ShipbubbleServiceOption[] }
  | ShipbubbleFailure {
  const envelope = providerData(payload)
  const data = record(envelope.data)
  const requestToken = data ? nonEmptyString(data.request_token) : null
  if (!envelope.successful || !data || !requestToken) {
    return { ok: false, code: 'carrier_error', reason: MEMBER_QUOTE_FAILURE, raw: payload }
  }

  const rows = Array.isArray(data.couriers) ? data.couriers : []
  const services = rows
    .map((row) => parseServiceOption(row, requestToken))
    .filter((service): service is ShipbubbleServiceOption => service !== null)
    .sort((left, right) => left.shippingKobo - right.shippingKobo)

  if (services.length === 0) {
    const hadRows = rows.length > 0
    return {
      ok: false,
      code: hadRows ? 'no_doorstep_service' : 'no_rates',
      reason: hadRows ? MEMBER_NO_DOORSTEP_SERVICE : MEMBER_QUOTE_FAILURE,
      raw: payload,
    }
  }
  return { ok: true, requestToken, services }
}

function validSelection(value: ShipbubbleSelection): ShipbubbleSelection | null {
  if (!value || value.provider !== 'shipbubble' || value.serviceType !== 'pickup' || value.currency !== 'NGN') return null
  if (!nonEmptyString(value.requestToken) || !nonEmptyString(value.serviceCode)) return null
  if (typeof value.courierId !== 'string' && typeof value.courierId !== 'number') return null
  if (typeof value.courierId === 'string' && !value.courierId.trim()) return null
  if (typeof value.courierId === 'number' && (!Number.isSafeInteger(value.courierId) || value.courierId <= 0)) return null
  if (!Number.isSafeInteger(value.shippingKobo) || value.shippingKobo <= 0) return null
  return {
    provider: 'shipbubble',
    requestToken: value.requestToken.trim(),
    courierId: typeof value.courierId === 'string' ? value.courierId.trim() : value.courierId,
    serviceCode: value.serviceCode.trim(),
    serviceType: 'pickup',
    shippingKobo: value.shippingKobo,
    currency: 'NGN',
  }
}

function trackingPagePath(basePath: string, page: number, perPage: number): string {
  const separator = basePath.includes('?') ? '&' : '?'
  return `${basePath}${separator}Page=${page}&PerPage=${perPage}`
}

function shipmentMatchesIdentifier(value: unknown, identifier: string): boolean {
  const row = record(value)
  if (!row) return false
  const courier = record(row.courier)
  return [row.order_id, row.tracking_code, row.waybill, courier?.tracking_code]
    .map(scalarString)
    .some((candidate) => candidate === identifier)
}

function nextTrackingPage(data: Record<string, unknown>, currentPage: number): number | null {
  const pagination = record(data.pagination)
  if (!pagination) return null
  const next = finiteNumber(pagination.next)
  if (next === null || !Number.isSafeInteger(next) || next <= currentPage) return null
  return next
}

/**
 * Pick one option from a successful quote. Callers should persist the returned
 * object, not reconstruct it from a courier name or a fresh quote.
 */
export function selectShipbubbleService(
  quote: Extract<ShipbubbleQuoteResult, { ok: true }>,
  requested: { serviceCode: string; courierId: ShipbubbleCourierId },
): ShipbubbleSelection | null {
  const serviceCode = requested.serviceCode.trim()
  const option = quote.services.find(
    (service) =>
      service.serviceCode === serviceCode &&
      String(service.courierId) === String(requested.courierId),
  )
  return option ? { ...option.selection } : null
}

export const validateShipbubbleAddress = async (input: ShipbubbleAddressInput): Promise<ShipbubbleAddressResult> => {
  const api = apiConfiguration()
  if (!api.ok) return api
  const inputError = validateAddressInput(input)
  if (inputError) return { ok: false, code: 'invalid_address', reason: MEMBER_ADDRESS_FAILURE, raw: null }

  const body = {
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    ...(input.latitude === undefined ? {} : { latitude: input.latitude }),
    ...(input.longitude === undefined ? {} : { longitude: input.longitude }),
  }
  const response = await shipbubbleRequest(
    VALIDATE_ADDRESS_PATH,
    { method: 'POST', body: JSON.stringify(body) },
    { apiKey: api.configuration.apiKey, baseUrl: api.configuration.baseUrl, retries: api.configuration.retries, timeoutMs: api.configuration.timeoutMs },
  )
  if (!response.ok) return resultFailure('address', response)

  const envelope = providerData(response.data)
  if (!envelope.successful) {
    return { ok: false, code: 'invalid_address', reason: MEMBER_ADDRESS_FAILURE, raw: response.data }
  }
  const address = validatedAddressFromPayload(input, envelope.data)
  if (!address) return { ok: false, code: 'invalid_response', reason: MEMBER_ADDRESS_FAILURE, raw: response.data }
  return { ok: true, address, raw: response.data }
}

export const shipbubbleCourier: ShipbubbleAdapter = {
  name: 'shipbubble',

  validateAddress: validateShipbubbleAddress,

  async quote(input: ShipbubbleQuoteInput): Promise<ShipbubbleQuoteResult> {
    const configuration = fullConfiguration()
    if (!configuration.ok) return configuration
    if (!isNigeria(input.country)) {
      return {
        ok: false,
        code: 'outside_nigeria',
        reason: 'Shipbubble doorstep delivery is available only for Nigerian addresses in this pilot.',
        raw: null,
      }
    }
    if (!pilotAllows(input, configuration.configuration.pilotLocations)) {
      return {
        ok: false,
        code: 'outside_pilot',
        reason: 'Shipbubble doorstep delivery is not available in this pilot location.',
        raw: null,
      }
    }

    const recipientInput = inputAddress(input)
    const recipientError = validateAddressInput(recipientInput)
    if (recipientError) {
      return { ok: false, code: 'invalid_recipient', reason: MEMBER_ADDRESS_FAILURE, raw: null }
    }

    const date = pickupDate(input)
    if (typeof date !== 'string') return date

    const sender = await originAddress(configuration.configuration)
    if (!sender.ok) return sender

    const recipient = await validateShipbubbleAddress(recipientInput)
    if (!recipient.ok) return recipient
    if (!validatedRecipientMatchesInput(input, recipient.address)) {
      return {
        ok: false,
        code: 'invalid_address',
        reason: MEMBER_ADDRESS_FAILURE,
        raw: recipient.raw,
      }
    }

    const response = await shipbubbleRequest(
      RATE_PATH,
      {
        method: 'POST',
        body: JSON.stringify(
          ratesBody(
            configuration.configuration,
            sender.address.addressCode,
            recipient.address.addressCode,
            date,
            input.deliveryInstructions,
          ),
        ),
      },
      {
        apiKey: configuration.configuration.apiKey,
        baseUrl: configuration.configuration.baseUrl,
        retries: configuration.configuration.retries,
        timeoutMs: configuration.configuration.timeoutMs,
      },
    )
    if (!response.ok) return resultFailure('quote', response)

    const parsed = parseRates(response.data)
    if (!parsed.ok) return parsed
    const selected = parsed.services[0].selection
    return {
      ok: true,
      shippingKobo: selected.shippingKobo,
      currency: 'NGN',
      selected: { ...selected },
      services: parsed.services,
      senderAddress: sender.address,
      recipientAddress: recipient.address,
      pickupDate: date,
      raw: response.data,
    }
  },

  async book(input: ShipbubbleBookInput): Promise<ShipbubbleBookResult> {
    const api = apiConfiguration()
    if (!api.ok) {
      throw new Error(`Shipbubble could not book order ${input.orderId}: ${api.reason}`)
    }
    const selection = validSelection(input.selection)
    if (!selection) {
      throw new Error(
        `Shipbubble could not book order ${input.orderId}: the paid order has no valid persisted pickup selection.`,
      )
    }

    // IMPORTANT: retries must remain zero. A timeout may mean Shipbubble
    // accepted the label; repeating this POST could create a duplicate parcel.
    const response = await shipbubbleRequest(
      BOOK_PATH,
      {
        method: 'POST',
        body: JSON.stringify({
          request_token: selection.requestToken,
          service_code: selection.serviceCode,
          courier_id: selection.courierId,
        }),
      },
      { apiKey: api.configuration.apiKey, baseUrl: api.configuration.baseUrl, retries: 0, timeoutMs: api.configuration.timeoutMs },
    )
    if (!response.ok) {
      resultFailure('book', response)
      throw new Error(
        `Shipbubble could not book order ${input.orderId}. Check the Shipbubble dashboard before attempting any manual recovery.`,
      )
    }

    const envelope = providerData(response.data)
    const data = record(envelope.data)
    if (!envelope.successful || !data) {
      throw new Error(
        `Shipbubble did not confirm booking order ${input.orderId}. Check the Shipbubble dashboard before attempting any manual recovery.`,
      )
    }

    const providerOrderId = nonEmptyString(data.order_id)
    if (!providerOrderId) {
      console.error('[shipbubble] book returned 2xx without an order_id; do not retry automatically.')
      throw new Error(
        `Shipbubble accepted order ${input.orderId} but returned no provider order id. Check the Shipbubble dashboard before retrying.`,
      )
    }
    const courier = record(data.courier)
    const trackingCode = courier ? scalarString(courier.tracking_code) : null
    const trackingUrl = nonEmptyString(data.tracking_url)
    const courierName = courier ? nonEmptyString(courier.name) : null
    const carrierStatus = nonEmptyString(data.status)

    return {
      providerOrderId,
      waybill: trackingCode ?? providerOrderId,
      trackingCode,
      trackingUrl,
      courierName,
      carrierStatus,
      raw: response.data,
    }
  },

  async track(identifier: string): Promise<ShipbubbleTrackResult> {
    const api = apiConfiguration()
    if (!api.ok) {
      return { status: 'unknown', description: 'Tracking is temporarily unavailable.', carrierStatus: null, trackingUrl: null, raw: null }
    }
    const normalizedIdentifier = identifier.trim()
    if (!normalizedIdentifier) {
      return { status: 'unknown', description: 'Tracking is temporarily unavailable.', carrierStatus: null, trackingUrl: null, raw: null }
    }

    // Shipbubble documents only a paginated label list for this lookup; there
    // is no direct GET /labels/:order_id endpoint. Walk `pagination.next` so a
    // shipment older than the first page is still trackable.
    const perPage = Math.max(1, Math.min(100, Math.floor(shipbubbleEnvNumber('SHIPBUBBLE_TRACK_PER_PAGE', 100))))
    const basePath = shipbubbleEnv('SHIPBUBBLE_PATH_TRACK', TRACK_PATH)
    const requestOptions = {
      apiKey: api.configuration.apiKey,
      baseUrl: api.configuration.baseUrl,
      retries: Math.max(0, Math.floor(shipbubbleEnvNumber('SHIPBUBBLE_TRACK_RETRIES', api.configuration.retries))),
      timeoutMs: api.configuration.timeoutMs,
    }
    let page = 1
    let lastRaw: unknown = null

    for (let pageCount = 0; pageCount < MAX_TRACK_PAGES; pageCount += 1) {
      const response = await shipbubbleRequest(trackingPagePath(basePath, page, perPage), { method: 'GET' }, requestOptions)
      if (!response.ok) {
        resultFailure('track', response)
        return { status: 'unknown', description: 'Tracking is temporarily unavailable.', carrierStatus: null, trackingUrl: null, raw: response.data }
      }

      lastRaw = response.data
      const envelope = providerData(response.data)
      const data = record(envelope.data)
      if (!envelope.successful || !data) {
        return { status: 'unknown', description: 'No tracking update is available yet.', carrierStatus: null, trackingUrl: null, raw: response.data }
      }

      const rows = Array.isArray(data.results) ? data.results : []
      const shipment = record(rows.find((value) => shipmentMatchesIdentifier(value, normalizedIdentifier)))
      if (shipment) {
        const courier = record(shipment.courier)
        const carrierStatus = nonEmptyString(shipment.status)
        const packageStatuses = Array.isArray(shipment.package_status) ? shipment.package_status : []
        const latestPackageStatus = packageStatuses.length > 0 ? record(packageStatuses[packageStatuses.length - 1]) : null
        const description =
          (courier ? nonEmptyString(courier.tracking_message) : null) ??
          (latestPackageStatus ? nonEmptyString(latestPackageStatus.status) : null) ??
          carrierStatus ??
          'No tracking update is available yet.'
        return {
          status: mapShipbubbleStatus(carrierStatus),
          description,
          carrierStatus,
          trackingUrl: nonEmptyString(shipment.tracking_url),
          raw: response.data,
        }
      }

      const nextPage = nextTrackingPage(data, page)
      if (nextPage === null) break
      page = nextPage
    }

    return { status: 'unknown', description: 'No tracking update is available yet.', carrierStatus: null, trackingUrl: null, raw: lastRaw }
  },
}

/** Map only Shipbubble's documented shipment statuses; unknown text stays unknown. */
export function mapShipbubbleStatus(value: unknown): ShipbubbleCourierStatus {
  if (typeof value !== 'string') return 'unknown'
  const status = value.trim().toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')
  switch (status) {
    case 'pending':
    case 'confirmed':
      return 'dispatched'
    case 'picked up':
    case 'in transit':
      return 'in_transit'
    case 'completed':
      return 'delivered'
    default:
      return 'unknown'
  }
}
