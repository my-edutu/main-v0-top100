// tests/courier/shipbubble.test.ts
// Network-free tests for the Shipbubble fallback. Every provider call is
// intercepted; no sandbox or live booking is sent from this suite.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isShipbubbleConfigured,
  mapShipbubbleStatus,
  resetShipbubbleOriginAddressCache,
  selectShipbubbleService,
  shipbubbleCourier,
  type ShipbubbleQuoteInput,
} from '@/lib/courier/shipbubble'

const ENV_KEYS = [
  'SHIPBUBBLE_ENABLED',
  'SHIPBUBBLE_API_KEY',
  'SHIPBUBBLE_API_BASE_URL',
  'SHIPBUBBLE_TIMEOUT_MS',
  'SHIPBUBBLE_RETRIES',
  'SHIPBUBBLE_RETRY_BASE_MS',
  'SHIPBUBBLE_PILOT_LOCATIONS_JSON',
  'SHIPBUBBLE_ORIGIN_NAME',
  'SHIPBUBBLE_ORIGIN_EMAIL',
  'SHIPBUBBLE_ORIGIN_PHONE',
  'SHIPBUBBLE_ORIGIN_ADDRESS',
  'SHIPBUBBLE_ORIGIN_COUNTRY',
  'SHIPBUBBLE_ORIGIN_LATITUDE',
  'SHIPBUBBLE_ORIGIN_LONGITUDE',
  'SHIPBUBBLE_ORIGIN_ADDRESS_CODE',
  'SHIPBUBBLE_PACKAGE_CATEGORY_ID',
  'SHIPBUBBLE_PACKAGE_NAME',
  'SHIPBUBBLE_PACKAGE_DESCRIPTION',
  'SHIPBUBBLE_PACKAGE_UNIT_WEIGHT_KG',
  'SHIPBUBBLE_PACKAGE_UNIT_AMOUNT_NAIRA',
  'SHIPBUBBLE_PACKAGE_QUANTITY',
  'SHIPBUBBLE_PACKAGE_LENGTH_CM',
  'SHIPBUBBLE_PACKAGE_WIDTH_CM',
  'SHIPBUBBLE_PACKAGE_HEIGHT_CM',
  'SHIPBUBBLE_PATH_TRACK',
  'SHIPBUBBLE_TRACK_PER_PAGE',
  'SHIPBUBBLE_TRACK_RETRIES',
  'SHIPBUBBLE_ORIGIN_ADDRESS_CACHE_MS',
]

const BASE = 'https://shipbubble.test/v1'

function nigeriaDateOffset(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const [year, month, day] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

const PICKUP_DATE = nigeriaDateOffset(1)

const ADDRESS: ShipbubbleQuoteInput = {
  recipientName: 'Ada Obi',
  email: 'ada@example.com',
  phone: '+2348030000000',
  addressLine1: '12 Adeola Odeku Street',
  city: 'Victoria Island',
  state: 'Lagos',
  country: 'Nigeria',
  postalCode: '101241',
  pickupDate: PICKUP_DATE,
}

const RECIPIENT_ADDRESS = {
  status: 'success',
  message: 'Validation successful',
  data: {
    name: 'Ada Obi',
    email: 'ada@example.com',
    phone: '+2348030000000',
    formatted_address: '12 Adeola Odeku Street, Victoria Island, Lagos, Nigeria',
    country: 'Nigeria',
    country_code: 'NG',
    city: 'Lagos',
    city_code: 'Lagos',
    state: 'Lagos',
    state_code: 'LA',
    postal_code: '101241',
    latitude: 6.4281,
    longitude: 3.4219,
    address_code: 2002,
  },
}

const RATE_RESPONSE = {
  status: 'success',
  message: 'Retrieved successfully',
  data: {
    request_token: 'request-token-1',
    couriers: [
      {
        courier_id: 'dropoff-only',
        courier_name: 'Dropoff Courier',
        service_code: 'dropoff-only',
        service_type: 'dropoff',
        rate_card_amount: 900,
        rate_card_currency: 'NGN',
        total: 900,
      },
      {
        courier_id: 'gig',
        courier_name: 'GIG Logistics',
        service_code: 'gig',
        service_type: 'pickup',
        rate_card_amount: 1200,
        rate_card_currency: 'NGN',
        total: 1200,
      },
      {
        courier_id: 'courier-slow',
        courier_name: 'Courier Slow',
        service_code: 'slow',
        service_type: 'pickup',
        rate_card_amount: 2500,
        rate_card_currency: 'NGN',
        total: 2500,
        pickup_eta: 'Within 24 hours',
        delivery_eta: 'Within 1 - 2 working days',
        tracking_level: 6,
      },
      {
        courier_id: 7,
        courier_name: 'Courier Fast',
        service_code: 'fast',
        service_type: 'pickup',
        rate_card_amount: 1800,
        rate_card_currency: 'NGN',
        total: 1900,
        pickup_eta: 'Within 3 hours',
        delivery_eta: 'Within 23 hrs',
        tracking_level: 8,
      },
    ],
  },
}

type Call = { url: string; init: RequestInit }
let calls: Call[] = []
let originalEnv: Record<string, string | undefined> = {}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function stubFetch(routes: Record<string, unknown>) {
  const queues = new Map<string, unknown[]>()
  const fetchMock = vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    const href = String(url)
    calls.push({ url: href, init })
    for (const [fragment, configured] of Object.entries(routes)) {
      if (!href.includes(fragment)) continue
      let value = configured
      if (Array.isArray(configured)) {
        if (!queues.has(fragment)) queues.set(fragment, [...configured])
        const queue = queues.get(fragment)!
        value = queue.length > 1 ? queue.shift() : queue[0]
      }
      if (typeof value === 'function') return (value as (url: string, init: RequestInit) => Response)(href, init)
      if (value instanceof Response) return value.clone()
      return json(value)
    }
    throw new Error(`Unstubbed fetch: ${href}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestBody(call: Call): Record<string, unknown> {
  return JSON.parse(String(call.init.body)) as Record<string, unknown>
}

function callsTo(fragment: string): Call[] {
  return calls.filter((call) => call.url.includes(fragment))
}

beforeEach(() => {
  originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
  calls = []
  resetShipbubbleOriginAddressCache()
  process.env.SHIPBUBBLE_ENABLED = 'true'
  process.env.SHIPBUBBLE_API_KEY = 'sb_sandbox_test-key'
  process.env.SHIPBUBBLE_API_BASE_URL = BASE
  process.env.SHIPBUBBLE_TIMEOUT_MS = '1000'
  process.env.SHIPBUBBLE_RETRIES = '0'
  process.env.SHIPBUBBLE_RETRY_BASE_MS = '0'
  process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON = '["Lagos"]'
  process.env.SHIPBUBBLE_ORIGIN_NAME = 'Top100 Africa Future Leaders'
  process.env.SHIPBUBBLE_ORIGIN_EMAIL = 'ops@top100afl.com'
  process.env.SHIPBUBBLE_ORIGIN_PHONE = '+2348169400427'
  process.env.SHIPBUBBLE_ORIGIN_ADDRESS = '2 Okota Road, Lagos, Nigeria'
  process.env.SHIPBUBBLE_ORIGIN_COUNTRY = 'Nigeria'
  process.env.SHIPBUBBLE_ORIGIN_ADDRESS_CODE = '1001'
  process.env.SHIPBUBBLE_PACKAGE_CATEGORY_ID = '90097994'
  process.env.SHIPBUBBLE_PACKAGE_NAME = 'Award plaque'
  process.env.SHIPBUBBLE_PACKAGE_DESCRIPTION = 'Top100 Africa Future Leaders award plaque'
  process.env.SHIPBUBBLE_PACKAGE_UNIT_WEIGHT_KG = '1.25'
  process.env.SHIPBUBBLE_PACKAGE_UNIT_AMOUNT_NAIRA = '10000'
  process.env.SHIPBUBBLE_PACKAGE_QUANTITY = '1'
  process.env.SHIPBUBBLE_PACKAGE_LENGTH_CM = '42'
  process.env.SHIPBUBBLE_PACKAGE_WIDTH_CM = '29.7'
  process.env.SHIPBUBBLE_PACKAGE_HEIGHT_CM = '8'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  resetShipbubbleOriginAddressCache()
  for (const key of ENV_KEYS) {
    const value = originalEnv[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

describe('Shipbubble configuration and address validation', () => {
  it('requires explicit opt-in and real origin/parcel configuration', async () => {
    process.env.SHIPBUBBLE_ENABLED = 'false'
    expect(isShipbubbleConfigured()).toBe(false)

    delete process.env.SHIPBUBBLE_PACKAGE_HEIGHT_CM
    process.env.SHIPBUBBLE_ENABLED = 'true'
    expect(isShipbubbleConfigured()).toBe(false)
    const result = await shipbubbleCourier.quote(ADDRESS)
    expect(result).toMatchObject({ ok: false, code: 'configuration' })
    expect(calls).toHaveLength(0)
  })

  it('requires a non-empty pilot allow-list before enabling quotes', () => {
    delete process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON
    expect(isShipbubbleConfigured()).toBe(false)

    process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON = '["Lagos", 7]'
    expect(isShipbubbleConfigured()).toBe(false)
  })

  it('validates an address with the documented bearer request and address code', async () => {
    const fetchMock = stubFetch({ '/shipping/address/validate': RECIPIENT_ADDRESS })
    const result = await shipbubbleCourier.validateAddress({
      name: 'Ada Obi',
      email: 'ada@example.com',
      phone: '+2348030000000',
      address: '12 Adeola Odeku Street, Victoria Island, Lagos, Nigeria',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.address.addressCode).toBe(2002)
      expect(result.address.countryCode).toBe('NG')
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = callsTo('/shipping/address/validate')[0]
    expect(new Headers(call.init.headers).get('Authorization')).toBe('Bearer sb_sandbox_test-key')
    expect(requestBody(call)).toEqual({
      name: 'Ada Obi',
      email: 'ada@example.com',
      phone: '+2348030000000',
      address: '12 Adeola Odeku Street, Victoria Island, Lagos, Nigeria',
    })
  })
})

describe('Shipbubble quote', () => {
  it('validates the recipient, requests pickup rates, and returns an immutable service selection', async () => {
    stubFetch({
      '/shipping/address/validate': RECIPIENT_ADDRESS,
      '/shipping/fetch_rates': RATE_RESPONSE,
    })

    const result = await shipbubbleCourier.quote(ADDRESS)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.shippingKobo).toBe(180_000)
    expect(result.selected).toEqual({
      provider: 'shipbubble',
      requestToken: 'request-token-1',
      courierId: 7,
      serviceCode: 'fast',
      serviceType: 'pickup',
      shippingKobo: 180_000,
      currency: 'NGN',
    })
    expect(result.services.map((service) => service.serviceCode)).toEqual(['fast', 'slow'])

    const ratesCall = callsTo('/shipping/fetch_rates')[0]
    expect(requestBody(ratesCall)).toEqual({
      sender_address_code: 1001,
      reciever_address_code: 2002,
      pickup_date: PICKUP_DATE,
      category_id: 90097994,
      package_items: [
        {
          name: 'Award plaque',
          description: 'Top100 Africa Future Leaders award plaque',
          unit_weight: 1.25,
          unit_amount: 10000,
          quantity: 1,
        },
      ],
      service_type: 'pickup',
      package_dimension: { length: 42, width: 29.7, height: 8 },
    })
    expect(selectShipbubbleService(result, { serviceCode: 'slow', courierId: 'courier-slow' })).toEqual(
      result.services[1].selection,
    )
  })

  it('rejects a destination outside Nigeria before making provider calls', async () => {
    stubFetch({})
    const result = await shipbubbleCourier.quote({ ...ADDRESS, country: 'Ghana' })
    expect(result).toMatchObject({ ok: false, code: 'outside_nigeria' })
    expect(calls).toHaveLength(0)
  })

  it('rejects a successful validation with unknown country or a mismatched state', async () => {
    stubFetch({
      '/shipping/address/validate': [
        {
          ...RECIPIENT_ADDRESS,
          data: { ...RECIPIENT_ADDRESS.data, country_code: null },
        },
        {
          ...RECIPIENT_ADDRESS,
          data: { ...RECIPIENT_ADDRESS.data, state: 'Abuja', state_code: 'FC' },
        },
      ],
    })

    const unknownCountry = await shipbubbleCourier.quote(ADDRESS)
    expect(unknownCountry).toMatchObject({ ok: false, code: 'invalid_address' })
    const mismatchedState = await shipbubbleCourier.quote(ADDRESS)
    expect(mismatchedState).toMatchObject({ ok: false, code: 'invalid_address' })
    expect(callsTo('/shipping/fetch_rates')).toHaveLength(0)
  })

  it('enforces an exact pilot location allow-list', async () => {
    process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON = '["Abuja"]'
    stubFetch({})
    const result = await shipbubbleCourier.quote(ADDRESS)
    expect(result).toMatchObject({ ok: false, code: 'outside_pilot' })
    expect(calls).toHaveLength(0)

    process.env.SHIPBUBBLE_PILOT_LOCATIONS_JSON = '["ago"]'
    const partialMatch = await shipbubbleCourier.quote(ADDRESS)
    expect(partialMatch).toMatchObject({ ok: false, code: 'outside_pilot' })
    expect(calls).toHaveLength(0)
  })

  it('rejects pickup dates outside Shipbubble\'s seven-day window', async () => {
    stubFetch({})
    const result = await shipbubbleCourier.quote({ ...ADDRESS, pickupDate: nigeriaDateOffset(8) })
    expect(result).toMatchObject({ ok: false, code: 'invalid_pickup_date' })
    expect(calls).toHaveLength(0)
  })

  it('fails closed when only dropoff rates are returned', async () => {
    stubFetch({
      '/shipping/address/validate': RECIPIENT_ADDRESS,
      '/shipping/fetch_rates': {
        status: 'success',
        data: {
          request_token: 'request-token-dropoff',
          couriers: [{ courier_id: 'dropoff', service_code: 'dropoff', service_type: 'dropoff', total: 1000, currency: 'NGN' }],
        },
      },
    })
    const result = await shipbubbleCourier.quote(ADDRESS)
    expect(result).toMatchObject({ ok: false, code: 'no_doorstep_service' })
  })

  it('filters the GIG service-code alias even when the courier name is not descriptive', async () => {
    stubFetch({
      '/shipping/address/validate': RECIPIENT_ADDRESS,
      '/shipping/fetch_rates': {
        status: 'success',
        data: {
          request_token: 'request-token-gig',
          couriers: [
            {
              courier_id: 'gigl',
              courier_name: 'Fallback network',
              service_code: 'gigl',
              service_type: 'pickup',
              rate_card_amount: 1000,
              rate_card_currency: 'NGN',
            },
          ],
        },
      },
    })

    const result = await shipbubbleCourier.quote(ADDRESS)
    expect(result).toMatchObject({ ok: false, code: 'no_doorstep_service' })
  })
})

describe('Shipbubble booking and tracking', () => {
  const selection = {
    provider: 'shipbubble' as const,
    requestToken: 'request-token-1',
    courierId: 7,
    serviceCode: 'fast',
    serviceType: 'pickup' as const,
    shippingKobo: 180_000,
    currency: 'NGN' as const,
  }

  it('books the persisted selection and parses provider identifiers', async () => {
    stubFetch({
      '/shipping/labels': {
        status: 'success',
        message: 'Order successfully routed to Courier Fast',
        data: {
          order_id: 'SB-123',
          status: 'pending',
          courier: { name: 'Courier Fast', tracking_code: 'TRACK-123' },
          tracking_url: 'https://trackshipment.shipbubble.com/SB-123',
        },
      },
    })
    const result = await shipbubbleCourier.book({ orderId: 'award-123', selection })
    expect(result).toMatchObject({
      providerOrderId: 'SB-123',
      waybill: 'TRACK-123',
      trackingCode: 'TRACK-123',
      trackingUrl: 'https://trackshipment.shipbubble.com/SB-123',
      courierName: 'Courier Fast',
      carrierStatus: 'pending',
    })
    expect(callsTo('/shipping/labels')).toHaveLength(1)
    expect(requestBody(callsTo('/shipping/labels')[0])).toEqual({
      request_token: 'request-token-1',
      service_code: 'fast',
      courier_id: 7,
    })
  })

  it('falls back to the provider order id when label creation has no tracking code', async () => {
    stubFetch({
      '/shipping/labels': {
        status: 'success',
        data: { order_id: 'SB-123', status: 'pending', courier: { name: 'Courier Fast' } },
      },
    })

    const result = await shipbubbleCourier.book({ orderId: 'award-123', selection })
    expect(result).toMatchObject({ providerOrderId: 'SB-123', waybill: 'SB-123', trackingCode: null })
  })

  it('does not retry a booking after a provider failure', async () => {
    stubFetch({ '/shipping/labels': () => json({ status: 'failed', message: 'temporary' }, 500) })
    await expect(shipbubbleCourier.book({ orderId: 'award-123', selection })).rejects.toThrow('could not book')
    expect(callsTo('/shipping/labels')).toHaveLength(1)
  })

  it('refuses to book without a valid persisted pickup selection', async () => {
    stubFetch({})
    await expect(
      shipbubbleCourier.book({
        orderId: 'award-123',
        selection: { ...selection, serviceType: 'pickup', requestToken: '' },
      }),
    ).rejects.toThrow('no valid persisted pickup selection')
    expect(calls).toHaveLength(0)
  })

  it('tracks by provider order id or courier tracking code and maps documented statuses', async () => {
    stubFetch({
      '/shipping/labels': [
        {
          status: 'success',
          data: {
            results: [{ order_id: 'SB-OLDER', status: 'completed' }],
            pagination: { current: 1, perPage: 100, previous: 0, next: 2, total: 101 },
          },
        },
        {
          status: 'success',
          data: {
            results: [
              {
                order_id: 'SB-123',
                status: 'in_transit',
                courier: { tracking_code: 'TRACK-123', tracking_message: 'Rider is on the way' },
                tracking_url: 'https://trackshipment.shipbubble.com/SB-123',
              },
            ],
            pagination: { current: 2, perPage: 100, previous: 1, next: null, total: 101 },
          },
        },
      ],
    })
    const result = await shipbubbleCourier.track('TRACK-123')
    expect(result).toEqual({
      status: 'in_transit',
      description: 'Rider is on the way',
      carrierStatus: 'in_transit',
      trackingUrl: 'https://trackshipment.shipbubble.com/SB-123',
      raw: expect.any(Object),
    })
    expect(callsTo('/shipping/labels').map((call) => call.url)).toEqual([
      `${BASE}/shipping/labels?Page=1&PerPage=100`,
      `${BASE}/shipping/labels?Page=2&PerPage=100`,
    ])
  })
})

describe('Shipbubble status mapping', () => {
  it.each([
    ['pending', 'dispatched'],
    ['confirmed', 'dispatched'],
    ['picked_up', 'in_transit'],
    ['in_transit', 'in_transit'],
    ['completed', 'delivered'],
    ['cancelled', 'unknown'],
    ['carrier added a new status', 'unknown'],
  ] as const)('maps %s explicitly', (input, expected) => {
    expect(mapShipbubbleStatus(input)).toBe(expected)
  })
})
