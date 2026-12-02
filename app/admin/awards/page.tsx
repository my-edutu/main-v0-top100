'use client'

// app/admin/awards/page.tsx
// Admin console for Africa Future Leaders award orders: every order, its
// status, its money, and the manual overrides the team needs when an
// automated quote or dispatch fails.
//
// Note on the paid-without-waybill queue: if the courier booking fails, or
// the process dies between marking an order `paid` and recording a waybill,
// the order is stuck at `status = 'paid'` with `gig_waybill` null. The
// Paystack webhook never retries this on its own — a later redelivery of the
// same event sees the order already paid and returns immediately. This page
// is therefore the only place such an order is ever discovered and shipped,
// so that queue is surfaced unconditionally at the top of the page (not just
// as one filter option among many) whenever it is non-empty.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  CircleDollarSign,
  ClipboardList,
  Download,
  Loader2,
  Mail,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { AwardCouponGenerator } from './award-coupon-generator'
import { AwardOutreachMetrics, AwardOutreachWorkspace, useAwardOutreach } from './award-outreach'

// `lib/awards/money.ts` and `lib/awards/status.ts` are plain, dependency-free
// logic — safe to import client-side. `lib/awards/server.ts` is explicitly
// server-only ("Never import into a client component"), so its types are not
// imported here; the shape below is this page's own copy of what the GET
// route actually returns.
import { formatNaira, totalKobo } from '@/lib/awards/money'
import { canTransition, type AwardStatus } from '@/lib/awards/status'
import { buildAdminAwardSummary, hasUnresolvedPaymentException, type AdminAwardSummary } from '@/lib/awards/admin-summary'
import { deliveryTrackingPresentation } from '@/lib/awards/delivery/tracking'

type AwardOrder = {
  id: string
  status: AwardStatus
  recipientName: string
  phone: string
  email: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  country: string
  postalCode: string
  awardAmountKobo: number
  shippingAmountKobo: number | null
  totalAmountKobo: number | null
  currency: string
  quoteExpiresAt: string | null
  waybill: string | null
  trackingUrl: string | null
  deliveryStatus: string | null
  trackingStatus?: string | null
  trackingCheckedAt?: string | null
  paidAt: string | null
  createdAt: string
  memberName: string
  memberEmail: string
  adminNote: string | null
  paystackReference: string | null
  awardPaymentStatus: string
  awardPaymentVerified: boolean
  awardPaidAt: string | null
  awardPaidAttemptId: string | null
  awardPriceVersion: string | null
  payment: AwardPaymentAttempt | null
  paymentAttempts: AwardPaymentAttempt[]
}

type AwardPaymentAttempt = {
  id: string | null
  provider: string
  providerLabel: string
  chargeScope: string | null
  status: string
  priceVersion: string | null
  requestedAmountMinor: number | null
  couponBaseAmountMinor: number | null
  couponDiscountAmountMinor: number | null
  selectedAmountMinor: number | null
  capturedAmountMinor: number | null
  currency: string | null
  providerReference: string | null
  reference: string | null
  providerCheckoutId: string | null
  checkoutId: string | null
  providerChargeId: string | null
  providerStatus: string | null
  paidAt: string | null
  failureReason: string | null
  exceptionStatus: string | null
  isLegacy: boolean
}

const ALL_STATUSES: AwardStatus[] = [
  'draft',
  'quoted',
  'quote_failed',
  'awaiting_payment',
  'paid',
  'dispatched',
  'in_transit',
  'delivered',
  'cancelled',
]

// Manual one-click status advances offered as "quick actions" on each order.
// Deliberately excludes `paid`: the PATCH route only flips the `status`
// column and never sets `paid_at` / `paystack_reference`, so a one-click
// "mark paid" button would let an admin fabricate a paid order with no real
// Paystack charge behind it. `paid` may only ever be reached by the
// signature-verified webhook. Shipment-tracking states and cancellation carry
// no such risk, so they stay available here.
const MANUAL_ADVANCE_TARGETS: AwardStatus[] = ['in_transit', 'delivered', 'cancelled']

// A synthetic filter value layered on top of `AwardStatus` for the
// paid-but-undispatched recovery queue (Requirement A). It is not a real
// order status — it is `status === 'paid' && !waybill` — so it is kept out
// of `AwardStatus` itself and handled specially wherever it is used.
type StatusFilter = 'all' | AwardStatus | 'paid_no_waybill' | 'payment_confirmed' | 'payment_exceptions' | 'in_delivery'

const STATUS_LABELS: Record<AwardStatus, string> = {
  draft: 'Draft',
  quoted: 'Quoted',
  quote_failed: 'Quote failed',
  awaiting_payment: 'Awaiting payment',
  paid: 'Paid',
  dispatched: 'Dispatched',
  in_transit: 'In transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const STATUS_BADGE_VARIANT: Record<AwardStatus, 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'info' | 'soft' | 'outline'> = {
  draft: 'outline',
  quoted: 'info',
  quote_failed: 'destructive',
  awaiting_payment: 'warning',
  paid: 'success',
  dispatched: 'secondary',
  in_transit: 'secondary',
  delivered: 'success',
  cancelled: 'outline',
}

const PAYMENT_EXCEPTION_STATUSES = new Set(['underpaid', 'overpaid', 'duplicate_succeeded', 'exception'])

function formatMinorAmount(minor: number | null, currency: string | null): string {
  if (minor == null || !Number.isSafeInteger(minor) || minor < 0) return '—'
  const normalizedCurrency = currency?.toUpperCase() || 'NGN'
  const major = Math.floor(minor / 100).toLocaleString('en-NG')
  const decimals = String(minor % 100).padStart(2, '0')
  const symbol = normalizedCurrency === 'NGN' ? '₦' : normalizedCurrency === 'USD' ? '$' : `${normalizedCurrency} `
  return minor % 100 === 0 ? `${symbol}${major}` : `${symbol}${major}.${decimals}`
}

function paymentStatusLabel(status: string): string {
  return status.replaceAll('_', ' ')
}

function isPaymentException(payment: AwardPaymentAttempt): boolean {
  return Boolean(payment.exceptionStatus || PAYMENT_EXCEPTION_STATUSES.has(payment.status) || payment.failureReason)
}

function paymentAttemptsWithWarnings(order: AwardOrder): AwardPaymentAttempt[] {
  return (order.paymentAttempts ?? []).filter(isPaymentException)
}

function canVerifyLegacyPayment(order: AwardOrder): boolean {
  const hasLegacyReference = Boolean(
    order.paystackReference || (order.paymentAttempts ?? []).some((attempt) => attempt.isLegacy),
  )
  const hasBachsSuccess = (order.paymentAttempts ?? []).some(
    (attempt) => attempt.provider === 'bachs' && ['succeeded', 'duplicate_succeeded'].includes(attempt.status),
  )
  return hasLegacyReference && !hasBachsSuccess && !order.awardPaymentVerified
}

function bachsAttemptNeedsReconciliation(order: AwardOrder): AwardPaymentAttempt | null {
  if (order.awardPaymentVerified) return null
  return (order.paymentAttempts ?? []).find((attempt) =>
    attempt.provider === 'bachs' && Boolean(attempt.id && attempt.providerCheckoutId) &&
    ['creating', 'open', 'processing', 'overpaid', 'failed', 'expired', 'exception'].includes(attempt.status),
  ) ?? null
}

function legacyPaymentReference(order: AwardOrder): string {
  return order.paystackReference
    ?? (order.paymentAttempts ?? []).find((attempt) => attempt.isLegacy)?.providerReference
    ?? 'stored legacy reference'
}

function isPaidWithoutWaybill(order: AwardOrder): boolean {
  return order.awardPaymentVerified && order.status === 'paid' && !order.waybill
}

function paymentEvidenceLabel(order: AwardOrder): string {
  if (order.awardPaymentVerified) return `Confirmed${order.payment?.providerLabel ? ` · ${order.payment.providerLabel}` : ''}`
  if (order.awardPaymentStatus === 'paid') return 'Paid flag needs verification'
  if (order.payment?.status === 'succeeded') return 'Provider success · unclaimed'
  if (order.payment?.status === 'duplicate_succeeded') return 'Duplicate success · review'
  if (order.payment) return paymentStatusLabel(order.payment.status)
  return paymentStatusLabel(order.awardPaymentStatus || 'unpaid')
}

function statusFilterTitle(filter: StatusFilter): string {
  if (filter === 'all') return 'All award orders'
  if (filter === 'paid_no_waybill') return 'Orders needing dispatch'
  if (filter === 'payment_confirmed') return 'Provider-confirmed payments'
  if (filter === 'payment_exceptions') return 'Payment exceptions'
  if (filter === 'in_delivery') return 'Orders in delivery'
  return STATUS_LABELS[filter]
}

function isAdminAwardSummary(value: unknown): value is AdminAwardSummary {
  if (!value || typeof value !== 'object') return false
  const summary = value as Record<string, unknown>
  const nullableCount = (count: unknown) => count === null || typeof count === 'number'
  return typeof summary.totalOrders === 'number' &&
    typeof summary.paymentDataAvailable === 'boolean' &&
    nullableCount(summary.confirmedPayments) &&
    nullableCount(summary.dispatchNeeded) &&
    nullableCount(summary.paymentExceptions) &&
    typeof summary.quoteFailures === 'number' &&
    typeof summary.inDelivery === 'number'
}

/** Timestamps a note and appends it to any existing one, mirroring the
 * webhook's own `appendNote` so a manual note never erases an automated one. */
function appendAdminNote(existing: string | null, addition: string): string {
  const trimmedAddition = addition.trim()
  const prior = existing?.trim() ?? ''
  const stamped = `[${new Date().toISOString()}] ${trimmedAddition}`
  return prior ? `${prior}\n${stamped}` : stamped
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export default function AdminAwardsPage() {
  const outreach = useAwardOutreach()
  const [orders, setOrders] = useState<AwardOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [setupMessage, setSetupMessage] = useState<string | null>(null)
  const [summary, setSummary] = useState<AdminAwardSummary | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [emailComposerId, setEmailComposerId] = useState<string | null>(null)
  const [emailDrafts, setEmailDrafts] = useState<Record<string, { subject: string; message: string }>>({})
  const [emailSendingId, setEmailSendingId] = useState<string | null>(null)

  // Per-row draft inputs, keyed by order id.
  const [shippingDrafts, setShippingDrafts] = useState<Record<string, string>>({})
  const [waybillDrafts, setWaybillDrafts] = useState<Record<string, string>>({})
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    setSetupMessage(null)
    try {
      const response = await fetch('/api/admin/awards')
      const data = await response.json().catch(() => ({}))

      if (response.status === 503) {
        setSetupMessage(data?.message || 'The awards database is not set up yet.')
        setOrders([])
        return
      }

      if (!response.ok) {
        setErrorMessage(data?.message || 'Failed to load award orders.')
        setOrders([])
        return
      }

      if (!Array.isArray(data?.orders)) throw new Error('The awards API returned an invalid order list.')
      setOrders(data.orders)
      setSummary(isAdminAwardSummary(data.summary) ? data.summary : buildAdminAwardSummary(data.orders))
    } catch (error) {
      console.error('Error fetching award orders:', error)
      setErrorMessage('Failed to load award orders.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void fetchOrders() }, 0)
    return () => window.clearTimeout(timer)
  }, [fetchOrders])

  const stats = summary ?? buildAdminAwardSummary(orders)
  const paidWithoutWaybill = useMemo(() => orders.filter(isPaidWithoutWaybill), [orders])
  const statusFilteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders
    if (statusFilter === 'paid_no_waybill') return paidWithoutWaybill
    if (statusFilter === 'payment_confirmed') return orders.filter((order) => order.awardPaymentVerified)
    if (statusFilter === 'payment_exceptions') return orders.filter(hasUnresolvedPaymentException)
    if (statusFilter === 'in_delivery') return orders.filter((order) =>
      (['dispatched', 'in_transit', 'delivered'] as AwardStatus[]).includes(order.status),
    )
    return orders.filter((order) => order.status === statusFilter)
  }, [orders, statusFilter, paidWithoutWaybill])

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    if (!query) return statusFilteredOrders
    return statusFilteredOrders.filter((order) => [
      order.memberName, order.recipientName, order.memberEmail, order.email, order.phone,
      order.city, order.state, order.country, order.waybill, order.paystackReference,
      order.payment?.providerReference, order.payment?.reference, order.payment?.status,
      order.awardPaymentStatus, STATUS_LABELS[order.status], paymentEvidenceLabel(order),
    ].some((value) => value?.toLocaleLowerCase().includes(query)))
  }, [searchQuery, statusFilteredOrders])

  const exportOrders = useCallback(async (format: 'csv' | 'xlsx') => {
    const rows = filteredOrders.map((order) => ({
      Name: order.memberName || order.recipientName || 'Awardee',
      Email: order.memberEmail || order.email,
      Phone: order.phone,
      Status: STATUS_LABELS[order.status],
      'Payment status': paymentEvidenceLabel(order),
      'Award fee': formatNaira(order.awardAmountKobo),
      'Shipping fee': order.shippingAmountKobo == null ? '' : formatNaira(order.shippingAmountKobo),
      Total: order.totalAmountKobo == null ? '' : formatNaira(order.totalAmountKobo),
      Currency: order.currency,
      Country: order.country,
      State: order.state,
      City: order.city,
      Waybill: order.waybill ?? '',
      'Payment reference': order.payment?.providerReference ?? order.paystackReference ?? '',
      'Created at': order.createdAt,
    }))
    const filename = `award-orders-${new Date().toISOString().slice(0, 10)}`
    if (format === 'csv') {
      const columns = Object.keys(rows[0] ?? { Name: '', Email: '' })
      const escapeCell = (value: unknown) => {
        const text = String(value ?? '')
        const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
        return `"${safeText.replaceAll('"', '""')}"`
      }
      const csv = [columns.map(escapeCell).join(','), ...rows.map((row) => columns.map((column) => escapeCell(row[column as keyof typeof row])).join(','))].join('\r\n')
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${filename}.csv`
      anchor.click()
      URL.revokeObjectURL(url)
      return
    }
    try {
      const XLSX = await import('xlsx')
      const sheet = XLSX.utils.json_to_sheet(rows)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, sheet, 'Award orders')
      XLSX.writeFile(workbook, `${filename}.xlsx`)
    } catch (error) {
      console.error('Could not export award orders to XLSX:', error)
      toast.error('Could not create the Excel export.')
    }
  }, [filteredOrders])

  const handleSendOrderEmail = useCallback(async (order: AwardOrder) => {
    const draft = emailDrafts[order.id]
    if (!draft?.subject.trim() || !draft.message.trim()) {
      toast.error('Add an email subject and message first.')
      return
    }
    setEmailSendingId(order.id)
    try {
      const response = await fetch('/api/admin/awards/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, subject: draft.subject, message: draft.message }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(data?.message || 'Could not send this email.')
        return
      }
      toast.success(`Email sent to ${data.sentTo || order.memberEmail}.`)
      setEmailComposerId(null)
    } catch (error) {
      console.error('Could not send award order email:', error)
      toast.error('Could not send this email. Please try again.')
    } finally {
      setEmailSendingId(null)
    }
  }, [emailDrafts])

  const patchOrder = useCallback(
    async (
      orderId: string,
      payload: Partial<{ status: AwardStatus; shippingAmountKobo: number; adminNote: string; waybill: string }>,
    ) => {
      setSavingId(orderId)
      try {
        const response = await fetch('/api/admin/awards', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, ...payload }),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          toast.error(data?.message || 'Could not update this order.')
          return false
        }

        toast.success('Order updated.')
        await fetchOrders()
        return true
      } catch (error) {
        console.error('Error updating award order:', error)
        toast.error('Could not update this order.')
        return false
      } finally {
        setSavingId(null)
      }
    },
    [fetchOrders],
  )

  const handleSetShippingPrice = useCallback(
    async (order: AwardOrder) => {
      const raw = shippingDrafts[order.id] ?? ''
      const parsed = Number(raw)
      if (raw.trim() === '' || !Number.isInteger(parsed) || parsed < 0) {
        toast.error('Enter a whole number of kobo (e.g. 350000 for ₦3,500).')
        return
      }
      const ok = await patchOrder(order.id, { shippingAmountKobo: parsed })
      if (ok) setShippingDrafts((prev) => ({ ...prev, [order.id]: '' }))
    },
    [shippingDrafts, patchOrder],
  )

  const handleRecordWaybill = useCallback(
    async (order: AwardOrder) => {
      const waybill = (waybillDrafts[order.id] ?? '').trim()
      if (!waybill) {
        toast.error('Enter the courier waybill number.')
        return
      }
      // Mirrors what the automated path does on a successful booking: the
      // waybill and the move to `dispatched` land in the one PATCH call.
      const canDispatch = canTransition(order.status, 'dispatched')
      const ok = await patchOrder(order.id, {
        waybill,
        ...(canDispatch ? { status: 'dispatched' as AwardStatus } : {}),
      })
      if (ok) setWaybillDrafts((prev) => ({ ...prev, [order.id]: '' }))
    },
    [waybillDrafts, patchOrder],
  )

  const handleSaveNote = useCallback(
    async (order: AwardOrder) => {
      const addition = (noteDrafts[order.id] ?? '').trim()
      if (!addition) {
        toast.error('Write a note before saving.')
        return
      }
      const nextNote = appendAdminNote(order.adminNote, addition)
      const ok = await patchOrder(order.id, { adminNote: nextNote })
      if (ok) setNoteDrafts((prev) => ({ ...prev, [order.id]: '' }))
    },
    [noteDrafts, patchOrder],
  )

  const handleAdvanceStatus = useCallback(
    async (order: AwardOrder, next: AwardStatus) => {
      await patchOrder(order.id, { status: next })
    },
    [patchOrder],
  )

  // Historical recovery only. The route rejects Bachs attempts and orders
  // already confirmed by the new award-payment state machine.
  const handleVerifyPayment = useCallback(
    async (order: AwardOrder) => {
      setSavingId(order.id)
      try {
        const response = await fetch('/api/admin/awards/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: order.id, provider: 'paystack' }),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          toast.error(data?.message || 'Could not verify this historical payment.')
          return
        }

        if (data?.confirmed === false) {
          toast.error(data?.message || 'Paystack does not confirm this historical payment.')
          return
        }

        toast.success(data?.message || 'Historical Paystack payment confirmed.')
        await fetchOrders()
      } catch (error) {
        console.error('Error verifying historical award payment:', error)
        toast.error('Could not verify this historical payment.')
      } finally {
        setSavingId(null)
      }
    },
    [fetchOrders],
  )

  const handleReconcileBachsPayment = useCallback(
    async (order: AwardOrder, attempt: AwardPaymentAttempt) => {
      if (!attempt.id) return
      setSavingId(order.id)
      try {
        const response = await fetch('/api/admin/awards/reconcile-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: order.id, attemptId: attempt.id }),
        })
        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          toast.error(data?.message || 'Could not verify this Bachs checkout.')
          return
        }

        if (data?.outcome === 'succeeded') toast.success(data?.message || 'Bachs confirmed the payment.')
        else toast.info(data?.message || 'Bachs has not confirmed this payment yet.')
        await fetchOrders()
      } catch (error) {
        console.error('Error reconciling Bachs award payment:', error)
        toast.error('Could not verify this Bachs checkout.')
      } finally {
        setSavingId(null)
      }
    },
    [fetchOrders],
  )

  if (loading) {
    return (
      <div className="award-orders-page space-y-6 pb-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-64 rounded-xl" />
          <Skeleton className="h-4 w-80 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  if (setupMessage) {
    return (
      <div className="award-orders-page space-y-6 pb-4">
        <PageHeader eyebrow="Awards & delivery" title="Award orders" description="Payments, shipping quotes and dispatch—all in one operational view." />
        <div className="admin-panel award-empty-state">
          <span className="award-empty-icon"><Package aria-hidden="true" /></span>
          <h2>Awards are not set up yet</h2>
          <p>{setupMessage}</p>
        </div>
      </div>
    )
  }

  if (errorMessage) {
    return (
      <div className="award-orders-page space-y-6 pb-4">
        <PageHeader eyebrow="Awards & delivery" title="Award orders" description="Payments, shipping quotes and dispatch—all in one operational view." />
        <div className="admin-panel award-empty-state award-empty-error">
            <span className="award-empty-icon"><AlertTriangle aria-hidden="true" /></span>
            <h2>Could not load award orders</h2>
            <p>{errorMessage}</p>
            <Button variant="outline" onClick={fetchOrders} className="mt-2">
              <RefreshCw className="h-4 w-4 mr-2" />
              Try again
            </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="award-orders-page space-y-6 pb-4">
      <PageHeader
        eyebrow="Awards & delivery"
        title="Award orders"
        description="Track every payment, resolve delivery issues, and keep awards moving."
      />

      {/* Every metric is derived from the protected award API response. */}
      <section aria-labelledby="award-pulse-heading" className="space-y-3">
        <div className="award-section-heading">
          <div><p className="admin-kicker">Live from award orders API</p><h2 id="award-pulse-heading">Award operations</h2></div>
          <p>{stats.totalOrders === 0 ? 'No award orders recorded' : `${stats.totalOrders} order${stats.totalOrders === 1 ? '' : 's'} in the API`}</p>
        </div>
        <div className="award-metrics">
          <button type="button" aria-pressed={statusFilter === 'all'} className="award-metric" onClick={() => setStatusFilter('all')}>
            <span><ClipboardList aria-hidden="true" /></span><div><strong>{stats.totalOrders}</strong><p>Total orders</p><small>All delivery statuses</small></div>
          </button>
          <button type="button" disabled={!stats.paymentDataAvailable} aria-pressed={statusFilter === 'payment_confirmed'} className="award-metric" onClick={() => setStatusFilter('payment_confirmed')}>
          <span><BadgeCheck aria-hidden="true" /></span><div><strong>{stats.confirmedPayments ?? '—'}</strong><p>Confirmed payments</p><small>Bachs or verified legacy evidence</small></div>
          </button>
          <button type="button" disabled={!stats.paymentDataAvailable} aria-pressed={statusFilter === 'paid_no_waybill'} className={`award-metric ${stats.dispatchNeeded != null && stats.dispatchNeeded > 0 ? 'award-metric-urgent' : ''}`} onClick={() => setStatusFilter('paid_no_waybill')}>
            <span><AlertTriangle aria-hidden="true" /></span><div><strong>{stats.dispatchNeeded ?? '—'}</strong><p>Needs dispatch</p><small>Confirmed and awaiting waybill</small></div>
          </button>
          <button type="button" disabled={!stats.paymentDataAvailable} aria-pressed={statusFilter === 'payment_exceptions'} className={`award-metric ${stats.paymentExceptions != null && stats.paymentExceptions > 0 ? 'award-metric-urgent' : ''}`} onClick={() => setStatusFilter('payment_exceptions')}>
            <span><CircleDollarSign aria-hidden="true" /></span><div><strong>{stats.paymentExceptions ?? '—'}</strong><p>Payment review</p><small>Unresolved current attempt · excludes confirmed payers</small></div>
          </button>
          <button type="button" aria-pressed={statusFilter === 'in_delivery'} className="award-metric" onClick={() => setStatusFilter('in_delivery')}>
            <span><Truck aria-hidden="true" /></span><div><strong>{stats.inDelivery}</strong><p>In delivery</p><small>Dispatched through delivered</small></div>
          </button>
          <AwardOutreachMetrics controller={outreach} />
        </div>
      </section>

      <section className="award-attention" aria-labelledby="award-attention-heading">
        <div className="award-section-heading">
          <div><p className="admin-kicker">Action queues</p><h2 id="award-attention-heading">Needs attention</h2></div>
          <p>{stats.paymentDataAvailable
            ? `${(stats.dispatchNeeded ?? 0) + (stats.paymentExceptions ?? 0) + stats.quoteFailures} items`
            : `${stats.quoteFailures} known shipping issues`}</p>
        </div>
        <div className="award-attention-list">
          {stats.dispatchNeeded != null && stats.dispatchNeeded > 0 ? (
            <button type="button" onClick={() => setStatusFilter('paid_no_waybill')}>
              <span className="award-attention-icon award-attention-icon--urgent"><Truck aria-hidden="true" /></span>
              <span><strong>{stats.dispatchNeeded} confirmed order{stats.dispatchNeeded === 1 ? '' : 's'} need dispatch</strong><small>Open an order to record its courier waybill.</small></span>
              <ArrowRight aria-hidden="true" />
            </button>
          ) : null}
          {stats.paymentExceptions != null && stats.paymentExceptions > 0 ? (
            <button type="button" onClick={() => setStatusFilter('payment_exceptions')}>
              <span className="award-attention-icon award-attention-icon--urgent"><CircleDollarSign aria-hidden="true" /></span>
              <span><strong>{stats.paymentExceptions} payment{stats.paymentExceptions === 1 ? '' : 's'} need review</strong><small>Open the affected order to inspect webhook attempt details.</small></span>
              <ArrowRight aria-hidden="true" />
            </button>
          ) : null}
          {stats.quoteFailures > 0 ? (
            <button type="button" onClick={() => setStatusFilter('quote_failed')}>
              <span className="award-attention-icon"><AlertTriangle aria-hidden="true" /></span>
              <span><strong>{stats.quoteFailures} shipping quote{stats.quoteFailures === 1 ? '' : 's'} failed</strong><small>Set a shipping price to reopen checkout.</small></span>
              <ArrowRight aria-hidden="true" />
            </button>
          ) : null}
          {!stats.paymentDataAvailable ? (
            <p className="award-attention-unavailable"><AlertTriangle aria-hidden="true" /> Payment attempt records could not be loaded. Payment counts are hidden until the award payment ledger is available.</p>
          ) : stats.dispatchNeeded === 0 && stats.paymentExceptions === 0 && stats.quoteFailures === 0 ? (
            <p className="award-attention-clear"><BadgeCheck aria-hidden="true" /> No payment or delivery exceptions are waiting.</p>
          ) : null}
        </div>
      </section>

      <AwardCouponGenerator />
      <AwardOutreachWorkspace controller={outreach} />

      {/* Filters */}
      <section className="admin-panel award-toolbar" aria-label="Order filters">
          <div className="award-toolbar-copy">
            <p className="admin-kicker">Order queue</p>
            <h2>{statusFilterTitle(statusFilter)}</h2>
            <p>Showing {filteredOrders.length} of {statusFilteredOrders.length} matching status · {orders.length} total</p>
          </div>
          <div className="award-toolbar-actions">
            <label className="sr-only" htmlFor="award-order-search">Search award orders</label>
            <Input
              id="award-order-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search name, email, phone, reference…"
              autoComplete="off"
            />
            <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
              <SelectTrigger className="w-full sm:w-[240px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="paid_no_waybill" disabled={!stats.paymentDataAvailable}>
                  Confirmed, needs dispatch ({stats.dispatchNeeded ?? '—'})
                </SelectItem>
                <SelectItem value="payment_confirmed" disabled={!stats.paymentDataAvailable}>Confirmed payment ({stats.confirmedPayments ?? '—'})</SelectItem>
                <SelectItem value="payment_exceptions" disabled={!stats.paymentDataAvailable}>Payment review ({stats.paymentExceptions ?? '—'})</SelectItem>
                <SelectItem value="in_delivery">In delivery ({stats.inDelivery})</SelectItem>
                {ALL_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="award-export-actions" aria-label="Export filtered orders">
              <Button type="button" variant="outline" onClick={() => void exportOrders('csv')} disabled={filteredOrders.length === 0}>
                <Download className="mr-2 h-4 w-4" aria-hidden="true" />CSV
              </Button>
              <Button type="button" variant="outline" onClick={() => void exportOrders('xlsx')} disabled={filteredOrders.length === 0}>
                <Download className="mr-2 h-4 w-4" aria-hidden="true" />Excel
              </Button>
            </div>
          </div>
      </section>

      {/* Orders */}
      {filteredOrders.length === 0 ? (
        <div className="admin-panel award-empty-state">
            <span className="award-empty-icon"><Package aria-hidden="true" /></span>
            <p className="admin-kicker">Queue clear</p>
            <h2>{orders.length === 0 ? 'No award orders yet' : 'No orders match this search'}</h2>
            <p>
              {orders.length === 0 ? 'No award orders have been started yet.' : 'Try another name, email, phone number, reference, or status.'}
            </p>
            {statusFilter !== 'all' || searchQuery ? <Button variant="outline" onClick={() => { setStatusFilter('all'); setSearchQuery('') }}>Clear filters</Button> : null}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const nextStatuses = MANUAL_ADVANCE_TARGETS.filter((candidate) =>
              canTransition(order.status, candidate),
            )
            const bachsReconciliationAttempt = bachsAttemptNeedsReconciliation(order)

            return (
              <details key={order.id} className="award-order-card">
                <summary className="award-order-summary">
                  <span className="award-order-identity">
                    <span className="award-order-title">
                      <strong>{order.memberName || 'Awardee'}</strong>
                      <Badge variant={STATUS_BADGE_VARIANT[order.status]}>{STATUS_LABELS[order.status]}</Badge>
                      <Badge variant={order.awardPaymentVerified ? 'success' : 'outline'}>
                        {paymentEvidenceLabel(order)}
                      </Badge>
                    </span>
                    <span className="award-order-email">{order.memberEmail || 'No email on record'}</span>
                  </span>
                  <span className="award-order-total">
                    <strong>{order.totalAmountKobo != null ? formatNaira(order.totalAmountKobo) : 'Awaiting quote'}</strong>
                    <small>{order.awardPaymentVerified ? 'Provider confirmed' : `Created ${formatDate(order.createdAt)}`}</small>
                  </span>
                  <ArrowDown aria-hidden="true" className="award-order-chevron" />
                </summary>
                <div className="award-order-details">

                  <section className="award-order-email-panel" aria-label={`Email ${order.memberName || 'awardee'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">Contact awardee</p>
                        <p className="text-xs text-muted-foreground">{order.memberEmail || order.email || 'No email address on record'}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!order.memberEmail && !order.email}
                        onClick={() => {
                          if (emailComposerId === order.id) setEmailComposerId(null)
                          else {
                            setEmailDrafts((current) => current[order.id] ? current : {
                              ...current,
                              [order.id]: { subject: 'Your Africa Future Leaders award', message: '' },
                            })
                            setEmailComposerId(order.id)
                          }
                        }}
                      >
                        <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
                        {emailComposerId === order.id ? 'Close composer' : 'Send email'}
                      </Button>
                    </div>
                    {emailComposerId === order.id ? (
                      <div className="award-email-composer">
                        <label className="grid gap-1.5 text-sm font-medium">
                          Subject
                          <Input
                            maxLength={160}
                            value={emailDrafts[order.id]?.subject ?? ''}
                            onChange={(event) => setEmailDrafts((current) => ({ ...current, [order.id]: { subject: event.target.value, message: current[order.id]?.message ?? '' } }))}
                          />
                        </label>
                        <label className="grid gap-1.5 text-sm font-medium">
                          Message
                          <Textarea
                            maxLength={4000}
                            rows={5}
                            placeholder={`Write a message to ${order.memberName || 'the awardee'}…`}
                            value={emailDrafts[order.id]?.message ?? ''}
                            onChange={(event) => setEmailDrafts((current) => ({ ...current, [order.id]: { subject: current[order.id]?.subject ?? '', message: event.target.value } }))}
                          />
                        </label>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground">Sent through the configured transactional email provider.</p>
                          <Button type="button" disabled={emailSendingId === order.id} onClick={() => void handleSendOrderEmail(order)}>
                            {emailSendingId === order.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="mr-2 h-4 w-4" aria-hidden="true" />}
                            {emailSendingId === order.id ? 'Sending…' : 'Send email'}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </section>

                  {/* Award-fee payment is its own state machine. Keep this
                      provider-neutral projection separate from the legacy
                      delivery total so a Bachs award payment is never read as
                      a GIG-paid order. */}
                  <section className="rounded-xl border border-border/60 p-3 space-y-3" aria-label="Award fee payment">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">Award fee payment</p>
                        <p className="text-xs text-muted-foreground">Award fee and delivery are recorded separately.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {order.payment ? <Badge variant={isPaymentException(order.payment) ? 'destructive' : order.awardPaymentVerified ? 'success' : 'warning'}>{order.payment.providerLabel}</Badge> : null}
                        <Badge variant={order.awardPaymentVerified ? 'success' : 'outline'}>
                          {paymentEvidenceLabel(order)}
                        </Badge>
                      </div>
                    </div>

                    {order.payment ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                        <div>
                          <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Selected amount</span>
                          {formatMinorAmount(order.payment.requestedAmountMinor, order.payment.currency)}
                          {order.payment.couponDiscountAmountMinor ? (
                            <p className="text-xs text-muted-foreground">
                              {formatMinorAmount(order.payment.couponBaseAmountMinor, order.payment.currency)} award fee
                              {' · '}
                              {formatMinorAmount(order.payment.couponDiscountAmountMinor, order.payment.currency)} coupon discount
                            </p>
                          ) : null}
                        </div>
                        <div>
                          <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Captured amount</span>
                          {formatMinorAmount(order.payment.capturedAmountMinor, order.payment.currency)}
                        </div>
                        <div>
                          <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Attempt reference</span>
                          <span className="break-all">{order.payment.providerReference ?? '—'}</span>
                        </div>
                        <div>
                          <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Checkout ID</span>
                          <span className="break-all">{order.payment.providerCheckoutId ?? '—'}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No award-fee payment attempt has been recorded.</p>
                    )}

                    {order.payment && (order.awardPaymentVerified || order.payment.priceVersion || order.awardPriceVersion) ? (
                      <p className="text-xs text-muted-foreground">
                        {order.awardPaymentVerified && (order.payment.paidAt || order.awardPaidAt)
                          ? `Provider confirmed ${formatDate(order.payment.paidAt || order.awardPaidAt || '')}`
                          : 'Payment is not confirmed'}
                        {order.payment.priceVersion || order.awardPriceVersion ? ` · price ${order.payment.priceVersion || order.awardPriceVersion}` : ''}
                        {order.payment.isLegacy ? ' · historical Paystack record' : ''}
                      </p>
                    ) : null}

                    {paymentAttemptsWithWarnings(order).length > 0 && (
                      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1 text-xs text-destructive">
                        <p className="font-semibold">Payment reconciliation warning</p>
                        {paymentAttemptsWithWarnings(order).map((attempt, index) => (
                          <p key={`${attempt.id ?? attempt.providerReference ?? attempt.provider}-${index}`}>
                            {attempt.providerLabel}: {paymentStatusLabel(attempt.exceptionStatus || attempt.status)}
                            {attempt.failureReason ? ` — ${attempt.failureReason}` : ''}
                            {attempt.providerReference ? ` · ${attempt.providerReference}` : ''}
                          </p>
                        ))}
                      </div>
                    )}
                  </section>

                  {canVerifyLegacyPayment(order) && (
                    <div className="rounded-xl border border-border/60 p-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <label className="text-sm font-medium block">Verify historical Paystack payment</label>
                          <p className="text-xs text-muted-foreground">
                            This recovery action is limited to the stored legacy reference {legacyPaymentReference(order)}.
                            New award payments are confirmed by Bachs webhooks.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={savingId === order.id}
                          onClick={() => handleVerifyPayment(order)}
                          className="sm:shrink-0"
                        >
                          {savingId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 mr-2" />
                          )}
                          Verify legacy payment
                        </Button>
                      </div>
                    </div>
                  )}

                  {bachsReconciliationAttempt ? (
                    <div className="rounded-xl border border-border/60 p-3 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <label className="text-sm font-medium block">Check payment with Bachs</label>
                          <p className="text-xs text-muted-foreground">
                            The provider is checked against this order, checkout, reference, and exact amount. The order is marked paid only if Bachs verifies a successful charge.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={savingId === order.id}
                          onClick={() => handleReconcileBachsPayment(order, bachsReconciliationAttempt)}
                          className="sm:shrink-0"
                        >
                          {savingId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <RefreshCw className="h-4 w-4 mr-2" />
                          )}
                          Check Bachs status
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-muted-foreground">
                    <div>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Created</span>
                      {formatDate(order.createdAt)}
                    </div>
                    <div>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">Waybill</span>
                      {order.waybill ? (
                        order.trackingUrl ? (
                          <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="hover:underline">
                            {order.waybill}
                          </a>
                        ) : (
                          order.waybill
                        )
                      ) : (
                        '— not yet dispatched'
                      )}
                    </div>
                    <div>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground/70 block">
                        Delivery status
                      </span>
                      {order.waybill ? deliveryTrackingPresentation({ status: order.status, trackingStatus: order.trackingStatus }).label : order.deliveryStatus ?? '—'}
                      {order.waybill && order.deliveryStatus ? <span className="mt-1 block text-xs text-muted-foreground/80">{order.deliveryStatus}</span> : null}
                    </div>
                  </div>

                  {order.adminNote && (
                    <div className="rounded-lg bg-muted/50 p-3 text-xs whitespace-pre-wrap font-mono text-muted-foreground">
                      {order.adminNote}
                    </div>
                  )}

                  {/* Manual shipping price override — the only path back to a
                      payable order once GIG could not quote a destination. */}
                  {order.status === 'quote_failed' && (
                    <div className="rounded-xl border border-border/60 p-3 space-y-2">
                      <label className="text-sm font-medium block">
                        Set shipping price manually (in kobo, not naira — e.g. 350000 kobo = ₦3,500)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          placeholder="Shipping amount in kobo"
                          value={shippingDrafts[order.id] ?? ''}
                          onChange={(event) =>
                            setShippingDrafts((prev) => ({ ...prev, [order.id]: event.target.value }))
                          }
                          className="sm:max-w-xs"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={savingId === order.id}
                          onClick={() => handleSetShippingPrice(order)}
                        >
                          {savingId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : null}
                          Set price &amp; re-quote
                        </Button>
                      </div>
                      {(() => {
                        const parsed = Number(shippingDrafts[order.id] ?? '')
                        const validPreview =
                          (shippingDrafts[order.id] ?? '').trim() !== '' && Number.isInteger(parsed) && parsed >= 0
                        return validPreview ? (
                          <p className="text-xs text-muted-foreground">
                            = {formatNaira(parsed)} shipping · total will be{' '}
                            {formatNaira(totalKobo(order.awardAmountKobo, parsed))}
                          </p>
                        ) : null
                      })()}
                    </div>
                  )}

                  {/* Waybill entry also lives here so it is reachable from the
                      main table, not only from the recovery banner above. */}
                  {order.awardPaymentVerified && order.status === 'paid' && !order.waybill && (
                    <div className="rounded-xl border border-destructive/40 p-3 space-y-2">
                      <label className="text-sm font-medium block">Record courier waybill</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          placeholder="Courier waybill number"
                          value={waybillDrafts[order.id] ?? ''}
                          onChange={(event) =>
                            setWaybillDrafts((prev) => ({ ...prev, [order.id]: event.target.value }))
                          }
                          className="sm:max-w-xs"
                        />
                        <Button size="sm" disabled={savingId === order.id} onClick={() => handleRecordWaybill(order)}>
                          {savingId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <Truck className="h-4 w-4 mr-2" />
                          )}
                          Record waybill &amp; mark dispatched
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Admin note — appended, never overwritten, so a manual note
                      never erases an automated one (duplicate-charge warnings,
                      booking failures). */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium block">Add admin note</label>
                    <Textarea
                      value={noteDrafts[order.id] ?? ''}
                      onChange={(event) => setNoteDrafts((prev) => ({ ...prev, [order.id]: event.target.value }))}
                      placeholder="Add an internal note about this order..."
                      rows={2}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={savingId === order.id}
                      onClick={() => handleSaveNote(order)}
                    >
                      {savingId === order.id ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                      Save note
                    </Button>
                  </div>

                  {nextStatuses.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                      <span className="text-xs text-muted-foreground pt-2">Quick actions:</span>
                      {nextStatuses.map((next) => (
                        <Button
                          key={next}
                          size="sm"
                          variant={next === 'cancelled' ? 'destructive' : 'ghost'}
                          disabled={savingId === order.id}
                          onClick={() => handleAdvanceStatus(order, next)}
                          className="mt-2"
                        >
                          Mark {STATUS_LABELS[next].toLowerCase()}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}
