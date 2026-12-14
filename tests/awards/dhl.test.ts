import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { bookDhl, dhlDocument, dhlInternationalEnabled, quoteDomesticDhl, quoteDhl, trackDhl, type DhlParty } from '@/lib/courier/dhl'

const origin: DhlParty = {
  postalAddress: { countryCode: 'NG', postalCode: '102214', cityName: 'Lagos', addressLine1: 'Test origin address' },
  contactInformation: { fullName: 'Sender Example', companyName: 'Top100 Test', phone: '+2348031234567', email: 'sender@example.com' },
}
const recipient: DhlParty = {
  postalAddress: { countryCode: 'CA', postalCode: 'K7L 2Z3', cityName: 'Kingston', provinceCode: 'ON', addressLine1: 'Test destination' },
  contactInformation: { fullName: 'Test Recipient', companyName: 'Test Recipient', phone: '+16135550100' },
}
const box = { weight: 1, dimensions: { length: 30, width: 25, height: 6 } }
const declaration = { description: 'Test award plaque', hsCode: '123456', manufacturerCountry: 'NG', netWeight: 0.8, valueNaira: 5000, exportReasonType: 'gift' }
const now = new Date('2026-12-05T14:00:00.000Z')
const id = '3b1ab34c-af79-42de-857c-b56e2aa1aa01'
const fakePdf = Buffer.from('%PDF-1.4\nfixture').toString('base64')
const fetcher = vi.fn<typeof fetch>()
const json = (body: unknown) => Response.json(body)
const rate = (amount = 198999.99) => ({ products: [{
  productCode: 'P', localProductCode: 'P', totalPrice: [
    { currencyType: 'PULCL', priceCurrency: 'NGN', price: 225000 },
    { currencyType: 'BILLC', priceCurrency: 'NGN', price: amount },
  ],
  deliveryCapabilities: { estimatedDeliveryDateAndTime: '2026-12-11T12:00:00' },
}] })
const callBody = (index: number) => JSON.parse(String(fetcher.mock.calls[index][1]?.body))

beforeEach(() => {
  fetcher.mockReset()
  vi.stubGlobal('fetch', fetcher)
  for (const [name, value] of Object.entries({
    DHL_AWARD_LIVE_ENABLED: 'false', DHL_API_USERNAME: 'dhl-test', DHL_API_PASSWORD: 'test-secret', DHL_ACCOUNT_NUMBER: '123456789',
    DHL_AWARD_ORIGIN_JSON: JSON.stringify(origin), DHL_AWARD_PARCEL_JSON: JSON.stringify(box), DHL_AWARD_CUSTOMS_JSON: JSON.stringify(declaration),
  })) vi.stubEnv(name, value)
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('MyDHL award integration', () => {
  it('uses the account billing rate in NGN and sends the actual dimensions', async () => {
    fetcher.mockResolvedValueOnce(json(rate()))
    expect(dhlInternationalEnabled()).toBe(false)
    const quote = await quoteDhl(recipient, now)
    expect(quote).toMatchObject({ selection: { productCode: 'P', freightMinor: 19899999 }, deliveryEta: '2026-12-11' })
    expect(fetcher).toHaveBeenNthCalledWith(1, 'https://express.api.dhl.com/mydhlapi/test/rates',
      expect.objectContaining({ method: 'POST', redirect: 'error', headers: expect.objectContaining({ Authorization: 'Basic ' + Buffer.from('dhl-test:test-secret').toString('base64') }) }))
    expect(callBody(0)).toMatchObject({
      accounts: [{ typeCode: 'shipper', number: '123456789' }],
      customerDetails: { shipperDetails: origin.postalAddress, receiverDetails: recipient.postalAddress },
      plannedShippingDateAndTime: '2026-12-07T12:00:00GMT+01:00', packages: [box],
      isCustomsDeclarable: true, unitOfMeasurement: 'metric',
    })
  })

  it('rejects public-rate fallback, foreign billing currencies and domestic destinations', async () => {
    const response = rate()
    response.products[0].totalPrice[1].priceCurrency = 'USD'
    fetcher.mockResolvedValueOnce(json(response))
    await expect(quoteDhl(recipient, now)).rejects.toThrow('usable rate')
    await expect(quoteDhl(origin, now)).rejects.toThrow('international shipping')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('quotes and reconfirms Nigerian domestic shipping without export customs or an invoice', async () => {
    vi.stubEnv('DHL_AWARD_CUSTOMS_JSON', '')
    await expect(quoteDomesticDhl(origin, now)).rejects.toThrow('domestic shipping')
    vi.stubEnv('DHL_DOMESTIC_LIVE_ENABLED', 'true')
    const iwo = { ...recipient, postalAddress: { ...origin.postalAddress, cityName: 'Iwo', provinceCode: 'Osun', addressLine1: '12 Ibadan Road', postalCode: '232001' } }
    fetcher.mockResolvedValueOnce(json(rate(5100.75))).mockResolvedValueOnce(json(rate(5100.75)))
      .mockResolvedValueOnce(json({ shipmentTrackingNumber: '1234567890' }))
    const quoted = await quoteDomesticDhl(iwo, now)
    expect(quoted.selection.freightMinor).toBe(510075)
    expect(callBody(0)).toMatchObject({ isCustomsDeclarable: false, packages: [box], customerDetails: { receiverDetails: iwo.postalAddress } })
    expect(callBody(0)).not.toHaveProperty('monetaryAmount')
    await bookDhl(id, quoted.selection, now)
    expect(callBody(2).content).toMatchObject({ packages: [box], isCustomsDeclarable: false })
    expect(callBody(2).content).not.toHaveProperty('exportDeclarations')
    expect(callBody(2).outputImageProperties.imageOptions.map((image: { typeCode: string }) => image.typeCode)).toEqual(['label'])
  })

  it('blocks booking when disabled and whenever the stored rate has changed', async () => {
    fetcher.mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json(rate(200000)))
    const { selection } = await quoteDhl(recipient, now)
    await expect(bookDhl(id, selection, now)).rejects.toThrow('unavailable')
    vi.stubEnv('DHL_AWARD_LIVE_ENABLED', 'true')
    await expect(bookDhl(id, selection, now)).rejects.toThrow('reconfirm')
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      'https://express.api.dhl.com/mydhlapi/test/rates', 'https://express.api.dhl.com/mydhlapi/rates',
    ])
  })

  it('creates one DAP drop-off shipment, keeps the waybill and saves staff PDFs', async () => {
    vi.stubEnv('DHL_AWARD_LIVE_ENABLED', 'true')
    fetcher.mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json(rate())).mockResolvedValueOnce(json({
      shipmentTrackingNumber: '1234567890', documents: [
        { imageFormat: 'PDF', typeCode: 'label', content: fakePdf },
        { imageFormat: 'PDF', typeCode: 'invoice', content: fakePdf },
        { imageFormat: 'PDF', typeCode: 'waybillDoc', content: Buffer.from('text instead of a PDF').toString('base64') },
      ],
    }))
    const { selection } = await quoteDhl(recipient, now)
    const booking = await bookDhl(id, selection, now)
    expect(booking).toMatchObject({ waybill: '1234567890', trackingUrl: expect.stringContaining('www.dhl.com'),
      raw: { documentTypes: ['label', 'invoice'] } })
    expect(dhlDocument(booking.raw, 'label')).toEqual(new Uint8Array(Buffer.from(fakePdf, 'base64')))
    expect(dhlDocument(booking.raw, 'waybillDoc')).toBeNull()
    expect(fetcher).toHaveBeenNthCalledWith(3, 'https://express.api.dhl.com/mydhlapi/shipments', expect.objectContaining({
      headers: expect.objectContaining({ 'Message-Reference': '3B1AB34CAF7942DE857CB56E2AA1AA01' }),
    }))
    expect(callBody(2)).toMatchObject({
      pickup: { isRequested: false }, productCode: 'P',
      customerDetails: { receiverDetails: { postalAddress: recipient.postalAddress } },
      content: { incoterm: 'DAP', isCustomsDeclarable: true, declaredValue: 5000, exportDeclarations: [{
        incoterm: 'DAP', invoice: { number: '3B1AB34CAF7942DE857CB56E2AA1AA01' },
        lineItems: [{ manufacturerCountry: 'NG', weight: { netValue: 0.8, grossValue: 1 } }],
      }] },
    })
  })

  it('tracks this waybill and preserves delivery against an out-of-order scan', async () => {
    const event = (typeCode: string, date: string) => ({ typeCode, date, time: '12:00:00', gmtOffset: '+01:00' })
    fetcher.mockResolvedValueOnce(json({ shipments: [
      { shipmentTrackingNumber: '1234567891', events: [event('OK', '2026-12-14')] },
      { shipmentTrackingNumber: '1234567890', events: [event('PU', '2026-12-07'), event('OK', '2026-12-11'), event('AF', '2026-12-12')] },
    ] }))
    expect(await trackDhl('1234567890')).toMatchObject({ status: 'delivered', raw: { eventAt: '2026-12-11T12:00:00+01:00' } })
    expect(fetcher).toHaveBeenCalledWith('https://express.api.dhl.com/mydhlapi/shipments/1234567890/tracking?requestGMTOffsetPerEvent=true', expect.objectContaining({ method: 'GET' }))
  })
})
