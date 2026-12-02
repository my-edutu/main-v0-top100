// Browser-safe award payment contract. Amounts are always supplied by the server.
import { dashboardRead } from '@/lib/http/dashboard-read'

export type AwardPaymentCurrency = 'NGN' | 'USD'
export type AwardCheckoutDetails = { countryCode: string; email: string; couponCode?: string; useDefaultCoupon?: true }
export type AwardCouponQuote = {
  currency: 'NGN'
  baseAmountMinor: number
  discountAmountMinor: number
  amountMinor: number
}

export type AwardPaymentView = {
  checkoutEnabled?: boolean
  checkoutInAppUnavailable?: boolean
  awardReceived?: boolean
  status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded'
  priceOptions: Array<{ currency: AwardPaymentCurrency; amountMinor: number; display: string }>
  currentAttempt: null | {
    id: string
    currency: AwardPaymentCurrency
    amountMinor: number
    status: string
    expiresAt: string | null
    checkoutUrl?: string | null
  }
  confirmedPayment: null | {
    currency: AwardPaymentCurrency
    amountMinor: number
    paidAt: string
  }
  needsPayment: boolean
}

async function readResponse(response: Response) {
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.message || 'Could not load award payment. Please try again.')
  return body
}

export async function fetchAwardPayment(): Promise<AwardPaymentView> {
  return readResponse(await dashboardRead('/api/member/award/payment'))
}

export async function reconcileAwardPayment(): Promise<AwardPaymentView> {
  return readResponse(await fetch('/api/member/award/payment/reconcile', { method: 'POST', cache: 'no-store' }))
}

export async function previewAwardCoupon(code: string): Promise<AwardCouponQuote> {
  return readResponse(await fetch('/api/member/award/payment/coupon', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  }))
}

export async function previewDefaultAwardCoupon(signal: AbortSignal): Promise<AwardCouponQuote | null> {
  return readResponse(await fetch('/api/member/award/payment/coupon', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ useDefaultCoupon: true }),
    signal,
  }))
}

export async function startAwardPaymentCheckout(details: AwardCheckoutDetails): Promise<{
  checkoutUrl: string
  attemptId: string
}> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 45_000)

  try {
    return await readResponse(await fetch('/api/member/award/payment/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
      signal: controller.signal,
    }))
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('Checkout is taking longer than expected. Refresh this page to check your payment status before trying again.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
