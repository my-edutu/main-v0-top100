import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeliveryPreviewInput } from '@/lib/awards/delivery-preview'

const mocks = vi.hoisted(() => ({ preview: vi.fn(), centres: vi.fn(), postal: vi.fn(), dhl: vi.fn() }))
vi.mock('@/lib/awards/delivery/api', () => ({
  deliveryApi: async (request: Request, run: (member: object, body: unknown) => Promise<unknown>) =>
    Response.json(await run({ id: 'member', email: 'member@example.com' }, await request.json())),
}))
vi.mock('@/lib/awards/delivery/server', () => ({ dhlCheckoutAvailable: () => true, priceDomesticDhl: mocks.dhl, priceNipostRecipient: mocks.postal }))
vi.mock('@/lib/awards/delivery-preview-server', () => ({ getLiveDeliveryPreview: mocks.preview, getLiveDeliveryCentres: mocks.centres }))
vi.mock('@/lib/courier/shipbubble', () => ({ isShipbubbleConfigured: () => false }))
vi.mock('@/lib/courier/nipost-merchant', () => ({ isNipostMerchantEnabled: () => true }))
import { POST } from '@/app/api/member/award/delivery/compare/route'

const address = { recipientName: 'Award Recipient', phone: '+2348031234567', addressLine1: '12 Ibadan Road',
  city: 'Iwo', state: 'Osun', countryCode: 'NG', postalCode: '232001', deliveryMode: 'home' }
async function compare() {
  const request = new Request('http://localhost/api/member/award/delivery/compare', { method: 'POST', body: JSON.stringify({ address }) })
  return (await POST(request)).json()
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.centres.mockResolvedValue([{ id: 10, name: 'Osogbo', address: 'NIPCO, Osogbo' }])
  mocks.preview.mockImplementation(async (input: DeliveryPreviewInput) => input.serviceCentreId === 10
    ? { ok: true, quote: { amountMinor: 791250 } } : { ok: false })
})
describe('member courier comparison', () => {
  it('prices each available handoff independently, adds the fee once and preserves kobo', async () => {
    mocks.dhl.mockResolvedValue({ selection: { freightMinor: 510075 } })
    mocks.postal.mockResolvedValue({ selection: { postageMinor: 450050 } })
    const result = await compare()
    expect(result.choices.map((row: { provider: string; amountMinor: number }) => [row.provider, row.amountMinor]))
      .toEqual([['nipost', 650050], ['dhl', 710075], ['gig', 791250]])
    expect(result.choices[1].destination).toContain('Iwo')
    expect(result.choices[2]).toMatchObject({ centreId: 10, destination: 'Osogbo · NIPCO, Osogbo' })
  })
  it('keeps pickup available when doorstep providers decline or time out', async () => {
    mocks.dhl.mockRejectedValue(new Error('timeout'))
    mocks.postal.mockRejectedValue(new Error('route unavailable'))
    expect((await compare()).choices).toEqual([expect.objectContaining({ centreId: 10, amountMinor: 791250 })])
  })
})
