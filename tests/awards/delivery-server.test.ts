import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
const state = vi.hoisted(() => ({ shipQuote: vi.fn(), shipBook: vi.fn(), shipEnabled: vi.fn(), payment: vi.fn(), book: vi.fn(), quote: vi.fn(), provider: vi.fn(), create: vi.fn() }))
const nipost = vi.hoisted(() => ({ enabled: vi.fn(), quote: vi.fn(), book: vi.fn() }))
const dhl = vi.hoisted(() => ({ enabled: vi.fn(), quote: vi.fn(), book: vi.fn() }))
vi.mock('@/lib/awards/payment-server', () => ({ getAwardPaymentView: state.payment }))
vi.mock('@/lib/courier/shipbubble', () => ({ isShipbubbleConfigured: state.shipEnabled, shipbubbleCourier: { quote: state.shipQuote, book: state.shipBook } }))
vi.mock('@/lib/courier/nipost-merchant', async original => ({
  ...await original<typeof import('@/lib/courier/nipost-merchant')>(),
  isNipostMerchantEnabled: nipost.enabled, quoteNipost: nipost.quote, bookNipost: nipost.book,
}))
vi.mock('@/lib/courier/dhl', async original => ({
  ...await original<typeof import('@/lib/courier/dhl')>(),
  dhlInternationalEnabled: dhl.enabled, quoteDhl: dhl.quote, bookDhl: dhl.book,
}))
vi.mock('@/lib/courier', () => ({ getCourier: () => ({ name: 'gig', quote: state.quote, book: state.book }) }))
vi.mock('@/lib/payments/bachs/settlement', () => ({ verifyBachsAwardCheckout: state.provider }))
vi.mock('@/lib/payments/bachs/checkout', async original => ({ ...await original<typeof import('@/lib/payments/bachs/checkout')>(), createCheckoutSession: state.create }))
import { dispatchPaidDelivery, deliveryView, readDelivery, reconcileDeliveryRow, saveDeliveryQuote, saveDhlDeliveryQuote, saveNipostDeliveryQuote, startDeliveryCheckout, type DeliveryRow } from '@/lib/awards/delivery/server'
import { BACHS_DELIVERY_PAYMENT_LINK } from '@/lib/payments/bachs/payment-links'
const id = '3b1ab34c-af79-42de-857c-b56e2aa1aa01'
const row: DeliveryRow = { id, order_id: 'order-1', member_id: 'member-1', status: 'paid', amount_minor: 513550, currency: 'NGN', expires_at: '2099-01-01T00:00:00Z', reference: 'delivery-reference', checkout_id: 'chk-1', checkout_url: 'https://checkout.bachs.io/c/1', checkout_request: null, checkout_expires_at: '2099-01-01T00:00:00Z', charge_id: 'charge-1', paid_at: '2026-11-01T00:00:00Z', payment_evidence: { checkout_id: 'chk-1', reference: 'delivery-reference', purpose: 'afl_award_delivery_v1', status: 'paid', amount_minor: 513550, charge_id: 'charge-1' }, waybill: null, tracking_url: null, quote_input: { recipientName: 'Amara Okafor', phone: '+2348031234567', email: 'member@example.com', deliveryMode: 'home', countryCode: 'NG', country: 'Nigeria', provinceCode: '', addressLine1: '12 Adeola Odeku Street', addressLine2: '', city: 'Victoria Island', state: 'Lagos', postalCode: '' }, resolved_delivery: { mode: 'home', stationId: 4, latitude: 6.4281, longitude: 3.4219, formattedAddress: '12 Adeola Odeku Street, Lagos' } }
function database(current: DeliveryRow | null = row) {
  const chain: any = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), maybeSingle: vi.fn(async () => ({ data: current, error: null })), then: (resolve: (value: unknown) => void) => resolve({ data: current, error: null }) }
  const rpc = vi.fn(async (name: string) => ({ data: name === 'claim_award_delivery_dispatch' ? { ...row, status: 'booking' } : name === 'finish_award_delivery_dispatch' ? { ...row, status: 'dispatched', waybill: 'WB-1' } : current, error: null }))
  return { from: vi.fn(() => chain), rpc, chain }
}

describe('NIPOST award checkout', () => {
  const recipient = {
    carrier: 'nipost' as const, preference: 'home' as const, countryCode: 'NG' as const,
    recipientName: 'Amara Okafor', phone: '+2348031234567', address: 'A valid test address',
    city: 'Ikeja', state: 'Lagos', postalCode: '100271',
  }
  const address = {
    first_name: 'Amara', last_name: 'Okafor', phone: recipient.phone, email: 'member@example.com',
    street: recipient.address, street_line_2: '', city: recipient.city, state: recipient.state, post_code: recipient.postalCode, country: 'NG' as const,
  }
  const destination = {
    provider: 'nipost_api' as const, mode: 'home' as const, formattedAddress: recipient.address, deliveryEta: null,
    selection: {
      serviceCode: 'standard', postageMinor: 313550,
      shipment: { origin: address, destination: address, weight: 1, delivery_type: 'doorstep' as const,
        pickup_type: 'drop_off' as const, package_type: 'general' as const, currency: 'NGN' as const, channel: 'api' as const },
    },
  }

  it('saves the carrier quote plus the existing delivery fee with the member address', async () => {
    nipost.enabled.mockReturnValue(true)
    nipost.quote.mockResolvedValue({ selection: destination.selection, deliveryEta: null })
    const db = database(null)
    db.rpc.mockResolvedValue({ data: { ...row, status: 'quoted', resolved_delivery: destination }, error: null })
    await expect(saveNipostDeliveryQuote({ id: 'member-1', email: address.email }, recipient, db)).resolves.toEqual({ deliveryId: row.id })
    expect(nipost.quote).toHaveBeenCalledWith(address)
    expect(db.rpc).toHaveBeenCalledWith('save_award_delivery_quote', expect.objectContaining({
      p_member: 'member-1', p_amount: 513550,
      p_input: expect.objectContaining({ city: 'Ikeja', postalCode: '100271', email: address.email }),
      p_delivery: expect.objectContaining({ provider: 'nipost_api', selection: destination.selection }),
    }))
  })

  it('creates a shipment only after verified payment and staff confirmation', async () => {
    nipost.enabled.mockReturnValue(true)
    const paidRow: DeliveryRow = { ...row, resolved_delivery: destination }
    const db = database(paidRow)
    await expect(dispatchPaidDelivery(paidRow, db)).resolves.toEqual(paidRow)
    expect(db.rpc).not.toHaveBeenCalled()
    expect(nipost.book).not.toHaveBeenCalled()
    db.rpc.mockImplementation(async name => ({ error: null, data: name === 'claim_award_delivery_dispatch' ?
      { ...paidRow, status: 'booking' } : { ...paidRow, status: 'dispatched', waybill: 'NIPOST001' } }))
    nipost.book.mockResolvedValue({ waybill: 'NIPOST001', trackingUrl: null, raw: { provider: 'nipost_api' } })
    await expect(dispatchPaidDelivery(paidRow, db, true)).resolves.toMatchObject({ status: 'dispatched', waybill: 'NIPOST001' })
    expect(nipost.book).toHaveBeenCalledExactlyOnceWith(destination.selection)
  })
})
beforeEach(() => {
  vi.resetAllMocks()
  for (const [key, value] of Object.entries({ BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io', BACHS_API_KEY: 'sk_sandbox_test', NEXT_PUBLIC_SITE_URL: 'https://top100afl.com', BACHS_AWARD_WEBHOOK_SECRET: 'test-secret', BACHS_ORGANIZATION_ID: 'org-1', AWARD_DELIVERY_CHECKOUT_ENABLED: 'true', BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io', GIG_SENDER_NAME: 'Top100', GIG_SENDER_PHONE: '+2348031234567', GIG_SENDER_ADDRESS: 'Pickup address' })) vi.stubEnv(key, value)
  state.payment.mockResolvedValue({ status: 'paid', confirmedPayment: { amountMinor: 2500000, currency: 'NGN' } })
  state.book.mockResolvedValue({ waybill: 'WB-1', trackingUrl: null, raw: {} })
})
import { afterEach } from 'vitest'
afterEach(() => vi.unstubAllEnvs())
describe('DHL international delivery', () => {
  const input = {
    recipient: 'Fixture Recipient', country: 'Canada', phone: '+16135550100',
    address: '12 Test Street', city: 'Kingston', region: 'ON', postalCode: 'K7L 2Z3',
  }
  const selection = {
    productCode: 'P', freightMinor: 17400000,
  } as Extract<DeliveryRow['resolved_delivery'], { provider: 'dhl' }>['selection']
  const destination = {
    provider: 'dhl' as const, mode: 'home' as const, deliveryEta: null,
    formattedAddress: 'Kingston, ON, Canada', selection,
  }
  beforeEach(() => {
    dhl.enabled.mockReturnValue(true)
    vi.stubEnv('BACHS_API_BASE_URL', 'https://api.bachs.io')
    vi.stubEnv('BACHS_API_KEY', 'sk_live_test')
  })

  it('stores the requested address and carrier-confirmed fee against the member', async () => {
    const db = database(null)
    dhl.quote.mockResolvedValue({ selection, deliveryEta: null })
    db.rpc.mockResolvedValue({ data: { ...row, status: 'quoted', amount_minor: 17600000, resolved_delivery: destination }, error: null })
    await expect(saveDhlDeliveryQuote({ id: row.member_id, email: 'member@example.com' }, input, db))
      .resolves.toMatchObject({ delivery: { amountMinor: 17600000, courierName: 'DHL Express', receiverPaysImportCharges: true } })
    expect(dhl.quote).toHaveBeenCalledWith(expect.objectContaining({
      postalAddress: expect.objectContaining({ countryCode: 'CA', postalCode: input.postalCode }),
    }))
    expect(db.rpc).toHaveBeenCalledWith('save_award_delivery_quote', expect.objectContaining({
      p_member: row.member_id, p_amount: 17600000, p_input: expect.objectContaining({ country: 'Canada', city: input.city }),
    }))
  })

  it('opens a fixed-price Bachs session tied to the delivery, with adaptive payment currency', async () => {
    const quoted: DeliveryRow = { ...row, status: 'quoted', amount_minor: 17600000, resolved_delivery: destination }
    const creating = { ...quoted, status: 'creating' as const, checkout_id: null, checkout_url: null, charge_id: null, paid_at: null, payment_evidence: null }
    const db = database(quoted)
    db.chain.maybeSingle.mockResolvedValueOnce({ data: quoted, error: null }).mockImplementationOnce(async () => ({
      data: { ...creating, ...db.chain.update.mock.lastCall[0] }, error: null,
    }))
    db.rpc.mockImplementation(async name => ({ data: name === 'reserve_award_delivery_checkout' ? creating : {
      ...creating, status: 'open', checkout_id: 'chk-dhl', checkout_url: 'https://checkout.bachs.io/dhl',
    }, error: null }))
    state.create.mockResolvedValueOnce({ status: 'open', checkoutId: 'chk-dhl', checkoutUrl: 'https://checkout.bachs.io/dhl' })
    await expect(startDeliveryCheckout(row.member_id, row.id, db)).resolves.toEqual({
      status: 'open', checkoutUrl: 'https://checkout.bachs.io/dhl',
    })
    const [{ requestBody }] = state.create.mock.calls[0]
    expect(JSON.parse(requestBody)).toMatchObject({
      pricing: { currency: 'NGN', amount: '176000.00' },
      metadata: { purpose: 'afl_award_delivery_v1', payment_attempt_id: row.id },
    })
    expect(JSON.parse(requestBody)).not.toHaveProperty('billing_currency')
    expect(dhl.book).not.toHaveBeenCalled()
  })

  it('leaves verified DHL deliveries for staff and disables booking without valid settings', async () => {
    const paid = { ...row, resolved_delivery: destination }
    const db = database(paid)
    await expect(dispatchPaidDelivery(paid, db)).resolves.toEqual(paid)
    dhl.enabled.mockReturnValue(false)
    await expect(dispatchPaidDelivery(paid, db, true)).resolves.toEqual(paid)
    expect(db.rpc).not.toHaveBeenCalled()
    expect(dhl.book).not.toHaveBeenCalled()
  })
})

describe('separately paid delivery', () => {
  it('shows delivery already included for a previously paid combined order', async () => {
    const db = database(null)
    db.chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: { status: 'paid', paid_at: '2026-01-01T00:00:00Z', paystack_reference: 'legacy-ref', paystack_status: 'success', gig_waybill: 'OLD-WB', gig_tracking_url: 'javascript:bad' }, error: null })
    expect(await readDelivery('member-1', db)).toEqual({ delivery: null, includedDelivery: { waybill: 'OLD-WB', trackingUrl: null } })
    expect(state.create).not.toHaveBeenCalled(); expect(state.quote).not.toHaveBeenCalled()
  })
  it.each(['quoted', 'creating', 'open', 'expired', 'needs_review', 'booking', 'dispatched'] as const)('does not book a %s row', async status => {
    const db = database()
    expect((await dispatchPaidDelivery({ ...row, status }, db)).status).toBe(status)
    expect(state.book).not.toHaveBeenCalled(); expect(db.rpc).not.toHaveBeenCalled()
  })
  it('records public-link payment without automatically purchasing courier service', async () => {
    const db = database()
    const paid = { ...row, payment_evidence: { ...row.payment_evidence, source: 'bachs_public_delivery_link', automatic_dispatch: false } }
    expect((await dispatchPaidDelivery(paid, db)).status).toBe('paid')
    expect(state.book).not.toHaveBeenCalled()
  })
  it('durably claims a paid delivery before booking the exact priced destination', async () => {
    const db = database()
    state.book.mockImplementation(async input => {
      expect(db.rpc).toHaveBeenCalledWith('claim_award_delivery_dispatch', { p_id: id })
      expect(input).toMatchObject({ orderId: id, quotedDelivery: row.resolved_delivery, recipientName: 'Amara Okafor', email: 'member@example.com' })
      return { waybill: 'WB-1', trackingUrl: 'javascript:bad', raw: {} }
    })
    expect(await dispatchPaidDelivery(row, db)).toMatchObject({ status: 'dispatched', waybill: 'WB-1' })
    expect(db.rpc).toHaveBeenCalledWith('finish_award_delivery_dispatch', { p_id: id, p_waybill: 'WB-1', p_url: null, p_response: {} })
    expect(state.book).toHaveBeenCalledOnce()
  })
  it('does not create a second parcel when another invocation owns dispatch', async () => {
    const db = database(); db.rpc.mockResolvedValue({ data: null, error: null })
    await dispatchPaidDelivery(row, db)
    expect(state.book).not.toHaveBeenCalled()
  })
  it('does not book when the claim returns a parent-payment conflict for review', async () => {
    const db = database(); db.rpc.mockResolvedValue({ data: { ...row, status: 'needs_review' }, error: null })
    expect(await dispatchPaidDelivery(row, db)).toMatchObject({ status: 'needs_review' })
    expect(state.book).not.toHaveBeenCalled()
  })
  it('leaves an uncertain booking for review and never retries the carrier', async () => {
    const db = database(); state.book.mockRejectedValue(new Error('timeout'))
    expect(await dispatchPaidDelivery(row, db)).toMatchObject({ status: 'needs_review' })
    expect(state.book).toHaveBeenCalledOnce()
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'needs_review', booking_response: expect.objectContaining({ reference: id }) }))
  })
  it('uses provider-verified delivery purpose, amount and identity before settlement', async () => {
    const db = database()
    state.provider.mockResolvedValue({ status: 'paid', currency: 'NGN', amountMinor: 513550, chargeId: 'charge-1' })
    await reconcileDeliveryRow({ ...row, status: 'open' }, db)
    expect(state.provider).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'afl_award_delivery_v1', requestedMinor: 513550, reference: 'delivery-reference', orderId: id, attemptId: id }), expect.anything())
    expect(db.rpc).toHaveBeenCalledWith('settle_award_delivery_checkout', expect.objectContaining({ p_checkout: expect.objectContaining({ amount_minor: 513550, purpose: 'afl_award_delivery_v1' }) }))
  })
  it('never settles or books an unverifiable or wrong-purpose checkout', async () => {
    const db = database(); state.provider.mockResolvedValue(null)
    await expect(reconcileDeliveryRow({ ...row, status: 'open' }, db)).rejects.toThrow('could not be confirmed')
    expect(db.rpc).not.toHaveBeenCalled(); expect(state.book).not.toHaveBeenCalled()
    expect(db.chain.update).not.toHaveBeenCalled()
  })
  it('returns canonical status when resuming a checkout that has since completed', async () => {
    const db = database({ ...row, status: 'open' })
    db.rpc.mockImplementation(async name => ({ data: name === 'reserve_award_delivery_checkout' ? { ...row, status: 'open' } : name === 'settle_award_delivery_checkout' ? row : name === 'claim_award_delivery_dispatch' ? { ...row, status: 'booking' } : { ...row, status: 'dispatched', waybill: 'WB-1' }, error: null }))
    state.provider.mockResolvedValue({ status: 'paid', currency: 'NGN', amountMinor: 513550, chargeId: 'charge-1' })
    expect(await startDeliveryCheckout('member-1', id, db)).toMatchObject({ status: 'dispatched' })
    expect(state.create).not.toHaveBeenCalled()
  })
  it('does not overwrite a saved quote with client prices or coordinates', async () => {
    const db = database(null)
    await expect(saveDeliveryQuote({ id: 'member-1', email: 'member@example.com' }, { ...row.quote_input, email: undefined, amountMinor: 1 }, db)).rejects.toMatchObject({ status: 400 })
    expect(state.quote).not.toHaveBeenCalled(); expect(db.rpc).not.toHaveBeenCalled()
  })
  it('saves the full member delivery price for checkout and retains the original carrier quote', async () => {
    const db = database(null)
    const { email, ...input } = row.quote_input
    const raw = { GrandTotal: 5135.50 }
    state.quote.mockResolvedValue({ ok: true, shippingKobo: 513_550, currency: 'NGN', delivery: row.resolved_delivery, raw })
    db.rpc.mockResolvedValueOnce({ data: { ...row, status: 'quoted', amount_minor: 713_550 }, error: null })

    const result = await saveDeliveryQuote({ id: 'member-1', email }, input, db)

    expect(db.rpc).toHaveBeenCalledWith('save_award_delivery_quote', expect.objectContaining({ p_amount: 713_550, p_carrier: raw }))
    expect(result).toMatchObject({ delivery: { amountMinor: 713_550 }, quote: { amountMinor: 713_550 } })
  })
  it('saves a half-price GIG quote for TOP100GIG and keeps the original quote for audit', async () => {
    const db = database(null)
    const { email, ...input } = row.quote_input
    const raw = { GrandTotal: 5135.50 }
    state.quote.mockResolvedValue({ ok: true, shippingKobo: 513_550, currency: 'NGN', delivery: row.resolved_delivery, raw })
    db.rpc.mockResolvedValueOnce({ data: { ...row, status: 'quoted', amount_minor: 356_775 }, error: null })

    const result = await saveDeliveryQuote({ id: 'member-1', email }, { ...input, couponCode: 'TOP100GIG' }, db)

    expect(db.rpc).toHaveBeenCalledWith('save_award_delivery_quote', expect.objectContaining({ p_amount: 356_775, p_carrier: { ...raw, top100gig: { originalAmountMinor: 713_550, discountMinor: 356_775, percent: 50 } } }))
    expect(result).toMatchObject({ delivery: { amountMinor: 356_775 }, quote: { amountMinor: 356_775, originalAmountMinor: 713_550, discountMinor: 356_775, discountPercent: 50 } })
  })
  it('rejects TOP100GIG when the quote falls back to Shipbubble', async () => {
    const db = database(null)
    const { email, ...input } = row.quote_input
    state.quote.mockResolvedValue({ ok: true, shippingKobo: 513_550, currency: 'NGN', delivery: { ...row.resolved_delivery, provider: 'shipbubble', courierName: 'Courier', deliveryEta: null, selection: {}, pickupDate: '2026-12-09', pickupEtaTime: null }, raw: {} })

    await expect(saveDeliveryQuote({ id: 'member-1', email }, { ...input, couponCode: 'TOP100GIG' }, db)).rejects.toMatchObject({ status: 422, code: 'coupon_unavailable' })
    expect(db.rpc).not.toHaveBeenCalled()
  })
  it('blocks a new quote for an unconfirmed award fee', async () => {
    const db = database(null); state.payment.mockResolvedValue({ status: 'pending', confirmedPayment: null })
    const { email, ...input } = row.quote_input
    await expect(saveDeliveryQuote({ id: 'member-1', email }, input, db)).rejects.toMatchObject({ status: 409 })
    expect(state.quote).not.toHaveBeenCalled()
  })
  it('preserves the same reservation when checkout creation has an uncertain outcome', async () => {
    const db = database({ ...row, status: 'creating', checkout_id: null, checkout_request: 'saved-request' })
    state.create.mockRejectedValue(new Error('network timeout'))
    await expect(startDeliveryCheckout('member-1', id, db)).rejects.toMatchObject({ status: 502 })
    expect(db.chain.update).not.toHaveBeenCalledWith({ status: 'expired' })
    expect(state.create).toHaveBeenCalledWith(expect.objectContaining({ requestBody: 'saved-request', idempotencyKey: `award-delivery-${id}` }), expect.anything())
  })
  it('uses the fixed Bachs link for a fresh reservation and records an immutable external marker', async () => {
    const creating = { ...row, status: 'creating' as const, checkout_id: null, checkout_url: null, checkout_request: null, checkout_expires_at: null, charge_id: null, paid_at: null, payment_evidence: null }
    const saved = { ...creating, checkout_url: BACHS_DELIVERY_PAYMENT_LINK, checkout_request: JSON.stringify({ kind: 'external_payment_link', version: 1, provider: 'bachs', checkout_url: BACHS_DELIVERY_PAYMENT_LINK, purpose: 'afl_award_delivery_v1' }) }
    const db = database(creating)
    db.rpc.mockImplementation(async name => ({ data: name === 'reserve_award_delivery_checkout' ? creating : creating, error: null }))
    db.chain.maybeSingle.mockResolvedValueOnce({ data: creating, error: null }).mockResolvedValueOnce({ data: saved, error: null })
    await expect(startDeliveryCheckout('member-1', id, db)).resolves.toMatchObject({ checkoutUrl: BACHS_DELIVERY_PAYMENT_LINK, status: 'open', checkoutMode: 'external_link', amountMinor: 513550 })
    expect(state.create).not.toHaveBeenCalled()
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ checkout_url: BACHS_DELIVERY_PAYMENT_LINK, checkout_request: expect.stringContaining('external_payment_link') }))
    expect(deliveryView(creating).status).toBe('creating')
    expect(deliveryView(saved).status).toBe('open')
    expect(deliveryView(saved).paymentMode).toBe('external_link')
  })
  it.each(['paid', 'booking', 'dispatched'] as const)('hides paidAt when a %s row has no delivery payment evidence', status => {
    const unconfirmed = { ...row, status, checkout_id: null, charge_id: null, paid_at: '2026-11-02T00:00:00Z', payment_evidence: null }
    expect(deliveryView(unconfirmed)).toMatchObject({ status: 'needs_review', paidAt: null })
  })
  it.each([99, 100_000_001])('rejects a fresh static checkout outside the public Bachs amount range (%s kobo)', async amountMinor => {
    const creating = { ...row, status: 'creating' as const, amount_minor: amountMinor, checkout_id: null, checkout_url: null, checkout_request: null, checkout_expires_at: null, charge_id: null, paid_at: null, payment_evidence: null }
    const db = database(creating)
    db.rpc.mockResolvedValue({ data: creating, error: null })
    await expect(startDeliveryCheckout('member-1', id, db)).rejects.toMatchObject({ status: 422 })
    expect(db.chain.update).not.toHaveBeenCalled()
    expect(state.create).not.toHaveBeenCalled()
  })
  it('does not dispatch a paid row without delivery payment evidence', async () => {
    const db = database({ ...row, charge_id: null, paid_at: null, payment_evidence: null })
    const result = await dispatchPaidDelivery({ ...row, charge_id: null, paid_at: null, payment_evidence: null }, db)
    expect(result.status).toBe('needs_review')
    expect(state.book).not.toHaveBeenCalled()
    expect(db.rpc).not.toHaveBeenCalled()
  })
  it('keeps a paid NIPOST parcel in the counter queue until staff record its receipt', async () => {
    const postal: DeliveryRow = { ...row, resolved_delivery: {
      provider: 'nipost', mode: 'service_centre', formattedAddress: 'Collect at the Abuja post office', assistanceId: id,
    } }
    const db = database(postal)
    expect(deliveryView(postal)).toMatchObject({ postalCounter: true, courierName: 'NIPOST', status: 'paid' })
    expect(await dispatchPaidDelivery(postal, db, true)).toBe(postal)
    expect(await reconcileDeliveryRow(postal, db)).toBe(postal)
    expect(db.rpc).not.toHaveBeenCalled()
    expect(state.book).not.toHaveBeenCalled()
  })
})


describe('alternative doorstep courier', () => {
  const selection = { provider: 'shipbubble' as const, currency: 'NGN' as const, serviceType: 'pickup' as const, courierId: 14, serviceCode: 'dispatch-x', requestToken: 'private-token', shippingKobo: 350000 }
  const delivery = { provider: 'shipbubble' as const, mode: 'home' as const, selection, courierName: 'Dispatch X', deliveryEta: '2 working days', pickupDate: '2099-02-10', pickupEtaTime: null, formattedAddress: '12 Test Road, Iwo' }
  it('saves the independent courier after GIG fails and keeps the booking token server-side', async () => {
    const db = database(null)
    state.shipEnabled.mockReturnValue(true)
    state.quote.mockResolvedValue({ ok: false, code: 'no_match', reason: 'No GIG quote' })
    state.shipQuote.mockResolvedValue({ ok: true, services: [{ selection, shippingKobo: 350000, courierName: 'Dispatch X', deliveryEta: delivery.deliveryEta, pickupEtaTime: null }], pickupDate: delivery.pickupDate, recipientAddress: { formattedAddress: delivery.formattedAddress }, raw: { source: 'provider' } })
    db.rpc.mockResolvedValueOnce({ data: { ...row, resolved_delivery: delivery, amount_minor: 550000 }, error: null })
    const { email, ...input } = row.quote_input
    const result = await saveDeliveryQuote({ id: 'member-1', email }, input, db)
    expect(db.rpc).toHaveBeenCalledWith('save_award_delivery_quote', expect.objectContaining({ p_delivery: delivery, p_amount: 550000 }))
    expect(result.quote).toMatchObject({ courierName: delivery.courierName, deliveryEta: delivery.deliveryEta, amountMinor: 550000 })
    expect(JSON.stringify(result)).not.toContain(selection.requestToken)
  })
  it('books only the saved service following a staff-confirmed public-link payment', async () => {
    const paid: DeliveryRow = { ...row, resolved_delivery: delivery, payment_evidence: { ...row.payment_evidence, source: 'bachs_public_delivery_link', automatic_dispatch: false } }
    const db = database(paid)
    db.rpc.mockResolvedValueOnce({ data: { ...paid, status: 'booking' }, error: null }).mockResolvedValueOnce({ data: { ...paid, status: 'dispatched' }, error: null })
    state.shipBook.mockResolvedValue({ waybill: 'SHIP-A', trackingUrl: null, raw: {} })
    expect((await dispatchPaidDelivery(paid, db, true)).status).toBe('dispatched')
    expect(state.shipBook).toHaveBeenCalledWith({ orderId: paid.id, selection })
    expect(state.book).not.toHaveBeenCalled()
    expect(state.shipQuote).not.toHaveBeenCalled()
  })
})
