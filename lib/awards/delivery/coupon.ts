export const DELIVERY_COUPON_CODE = 'TOP100GIG'
export const DELIVERY_COUPON_PERCENT = 50

export function applyDeliveryCoupon(amountMinor: number, code: string) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Delivery amount is invalid.')
  if (code.trim().toUpperCase() !== DELIVERY_COUPON_CODE) throw new Error('This delivery coupon is unavailable.')
  const discountMinor = Math.floor(amountMinor * DELIVERY_COUPON_PERCENT / 100)
  return { amountMinor: amountMinor - discountMinor, discountMinor, percent: DELIVERY_COUPON_PERCENT }
}
