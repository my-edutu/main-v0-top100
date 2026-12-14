import { beforeEach, describe, expect, it, vi } from 'vitest'
import { quoteDomestic } from '@/lib/awards/domestic-couriers'

const { gigQuote, verifyPin, shipbubbleQuote } = vi.hoisted(() => ({
  gigQuote: vi.fn(),
  verifyPin: vi.fn(),
  shipbubbleQuote: vi.fn(),
}))
vi.mock('@/lib/courier', () => ({ getCourier: () => ({ name: 'gig', quote: gigQuote }) }))
vi.mock('@/lib/geocoding/geoapify', () => ({ geocodeNigerianAddress: verifyPin }))
vi.mock('@/lib/courier/shipbubble', () => ({
  isShipbubbleConfigured: () => true,
  shipbubbleCourier: { quote: shipbubbleQuote },
}))

const address = {
  recipientName: 'Example Recipient',
  email: 'recipient@example.com',
  phone: '+2348012345678',
  addressLine1: '10 Test Street',
  city: 'Abeokuta',
  state: 'Ogun',
  country: 'Nigeria',
  pin: { latitude: 7.16, longitude: 3.34 },
}

describe('domestic quote pin verification', () => {
  beforeEach(() => { vi.resetAllMocks() })

  it('keeps a GIG state mismatch from falling through to another courier', async () => {
    gigQuote.mockResolvedValue({ ok: false, code: 'pin_state_mismatch', reason: 'Check the pin', raw: null })
    expect(await quoteDomestic(address)).toMatchObject({ ok: false, code: 'pin_state_mismatch' })
    expect(shipbubbleQuote).not.toHaveBeenCalled()
  })

  it('checks a pin when the member selects Shipbubble directly', async () => {
    verifyPin.mockResolvedValue({ ok: false, code: 'pin_state_mismatch', message: 'Check the pin' })
    expect(await quoteDomestic({ ...address, provider: 'shipbubble' })).toMatchObject({ ok: false, code: 'pin_state_mismatch' })
    expect(verifyPin).toHaveBeenCalledWith(expect.objectContaining({ pin: address.pin }))
    expect(shipbubbleQuote).not.toHaveBeenCalled()
  })

  it('passes the confirmed coordinates for alternate-courier pricing', async () => {
    gigQuote.mockResolvedValue({ ok: false, code: 'carrier_error', reason: 'GIG unavailable', raw: null })
    verifyPin.mockResolvedValue({ ok: true, ...address.pin })
    shipbubbleQuote.mockResolvedValue({ ok: false, code: 'outside_pilot' })
    await quoteDomestic(address)
    expect(shipbubbleQuote).toHaveBeenCalledWith(expect.objectContaining(address.pin))
  })
})

describe('selecting a live doorstep service', () => {
  const services = [
    { courierId: 21, courierName: 'First', serviceCode: 'economy', shippingKobo: 100000, currency: 'NGN', selection: { requestToken: 'fresh-token', courierId: 21, serviceCode: 'economy' } },
    { courierId: 32, courierName: 'Second', serviceCode: 'express', shippingKobo: 125050, currency: 'NGN', selection: { requestToken: 'fresh-token', courierId: 32, serviceCode: 'express' } },
  ]
  const input = { ...address, pin: undefined, provider: 'shipbubble' as const }
  beforeEach(() => {
    vi.resetAllMocks()
    shipbubbleQuote.mockResolvedValue({ ok: true, services, recipientAddress: { formattedAddress: 'Confirmed address' } })
  })
  it('lists member prices for both services and keeps the selected booking token on recheck', async () => {
    const result = await quoteDomestic(input)
    expect(result).toMatchObject({ services: [
      { courierName: 'First', amountMinor: 300000 }, { courierName: 'Second', amountMinor: 325050 },
    ] })
    const selected = await quoteDomestic({ ...input, requestedRate: { courierId: '32', serviceCode: 'express', amountMinor: 325050 } })
    expect(selected).toMatchObject({ shippingKobo: 125050, delivery: { selection: services[1].selection } })
  })
  it('requires a new choice when the price changes or the chosen service disappears', async () => {
    for (const requestedRate of [
      { courierId: '32', serviceCode: 'express', amountMinor: 325049 },
      { courierId: '32', serviceCode: 'missing', amountMinor: 325050 },
    ]) {
      expect(await quoteDomestic({ ...input, requestedRate })).toMatchObject({ ok: false, code: 'rate_changed' })
    }
  })
})
