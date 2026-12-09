import { describe, expect, it } from 'vitest'
import { applyDeliveryCoupon } from '@/lib/awards/delivery/coupon'

describe('TOP100GIG delivery coupon', () => {
  it('reduces a valid delivery amount by exactly half in minor units', () => {
    expect(applyDeliveryCoupon(791_250, 'top100gig')).toEqual({ amountMinor: 395_625, discountMinor: 395_625, percent: 50 })
  })
  it('rejects any other coupon code', () => {
    expect(() => applyDeliveryCoupon(791_250, 'NOT-A-COUPON')).toThrow('This delivery coupon is unavailable.')
  })
  it('rejects invalid amounts', () => {
    expect(() => applyDeliveryCoupon(0, 'TOP100GIG')).toThrow('Delivery amount is invalid.')
  })
})
