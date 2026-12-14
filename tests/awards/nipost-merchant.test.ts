import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { bookNipost, isNipostMerchantEnabled, quoteNipost, trackNipost } from '@/lib/courier/nipost-merchant'

const address = {
  first_name: 'Test', last_name: 'Recipient', street: 'Test street address', street_line_2: '',
  city: 'Ikeja', state: 'Lagos', country: 'NG' as const, post_code: '100271',
  phone: '+2348031234567', email: 'recipient@example.com',
}
const rate = (fee = 4850.5) => ({ status: 'successful', rate: { fee, currency: 'NGN', is_enabled: true, service_code: 'standard' } })
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  request.mockReset()
  vi.stubGlobal('fetch', request)
  vi.stubEnv('NIPOST_API_KEY', 'test-key')
  vi.stubEnv('NIPOST_API_BASE_URL', 'https://test.nipost.gov.ng/api')
  vi.stubEnv('NIPOST_ORIGIN_JSON', JSON.stringify(address))
  vi.stubEnv('NIPOST_PARCEL_WEIGHT_KG', '1')
  vi.stubEnv('NIPOST_LIVE_ENABLED', 'false')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function calls() {
  return request.mock.calls.map(([url, init]) => ({
    url: String(url), body: JSON.parse(String(init?.body)), headers: init?.headers, redirect: init?.redirect,
  }))
}

describe('NIPOST merchant integration', () => {
  it('quotes the submitted address in test mode and converts the confirmed total to kobo', async () => {
    request.mockResolvedValueOnce(json(rate()))
    expect(isNipostMerchantEnabled()).toBe(false)
    const quote = await quoteNipost(address)
    expect(quote.selection.postageMinor).toBe(485050)
    expect(calls()[0]).toMatchObject({
      url: 'https://test.nipost.gov.ng/api/shipments/quote?live_mode=false',
      headers: { Authorization: 'Bearer test-key' }, redirect: 'error',
      body: { destination: address, weight: 1, currency: 'NGN', pickup_type: 'drop_off' },
    })
  })

  it('rejects a price with missing currency and never sends a key to an untrusted host', async () => {
    request.mockResolvedValueOnce(json({ ...rate(), rate: { ...rate().rate, currency: 'USD' } }))
    await expect(quoteNipost(address)).rejects.toThrow('payable rate')
    vi.stubEnv('NIPOST_API_BASE_URL', 'https://test.nipost.gov.ng.example.com/api')
    await expect(quoteNipost(address)).rejects.toThrow('settings')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not create a shipment when live booking is disabled or when the rate changes', async () => {
    request.mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json(rate(4900)))
    const { selection } = await quoteNipost(address)
    await expect(bookNipost(selection)).rejects.toThrow('disabled')
    vi.stubEnv('NIPOST_LIVE_ENABLED', 'true')
    await expect(bookNipost(selection)).rejects.toThrow('No shipment was created')
    expect(calls().map(call => call.url)).toEqual([
      'https://test.nipost.gov.ng/api/shipments/quote?live_mode=false',
      'https://test.nipost.gov.ng/api/shipments/quote?live_mode=true',
    ])
  })

  it('charges the merchant wallet once and tracks the returned shipment code', async () => {
    vi.stubEnv('NIPOST_LIVE_ENABLED', 'true')
    request.mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json(rate()))
      .mockResolvedValueOnce(json({ id: 'ORDER001', code: 'TRACK001', fee: 4850.5, paid: 4850.5, currency: 'NGN', current_status: { code: 'pending' } }))
      .mockResolvedValueOnce(json([{ code: 'UNRELATED', status_code: 'delivered' }, { code: 'TRACK001', status_code: 'in_transit' }]))
    const { selection } = await quoteNipost(address)
    const shipment = await bookNipost(selection)
    expect(shipment.waybill).toBe('TRACK001')
    vi.stubEnv('NIPOST_LIVE_ENABLED', 'false')
    expect(await trackNipost(shipment.waybill)).toMatchObject({ status: 'in_transit' })
    expect(calls()[2]).toMatchObject({
      url: 'https://test.nipost.gov.ng/api/shipments/create?live_mode=true',
      body: { service_code: 'standard', destination: address, auto_pay: true, payment_source_code: 'wallet' },
    })
    expect(calls()[3]).toMatchObject({
      url: 'https://test.nipost.gov.ng/api/shipments/track?live_mode=true', body: { shipment_codes: ['TRACK001'] },
    })
  })

  it('returns a draft for staff review without accepting it as a confirmed shipment', async () => {
    vi.stubEnv('NIPOST_LIVE_ENABLED', 'true')
    request.mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json(rate()))
      .mockResolvedValueOnce(json({ code: 'TRACK002', fee: 4850.5, paid: 0, currency: 'NGN', current_status: { code: 'drafted' } }))
    const { selection } = await quoteNipost(address)
    await expect(bookNipost(selection)).rejects.toMatchObject({ merchantReference: 'TRACK002' })
    expect(calls().filter(call => call.url.includes('/create'))).toHaveLength(1)
  })
})
