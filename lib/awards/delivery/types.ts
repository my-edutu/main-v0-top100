import type { DeliveryMode } from '@/lib/courier/types'
import type { DeliveryPin } from '../delivery-pin'

export type DeliveryOrderStatus = 'quoted' | 'creating' | 'open' | 'paid' | 'booking' | 'dispatched' | 'expired' | 'needs_review'
export type DeliveryOrderView = {
  id: string
  status: DeliveryOrderStatus
  amountMinor: number
  originalAmountMinor?: number
  discountMinor?: number
  discountPercent?: number
  currency: 'NGN'
  paymentWindowEndsAt?: string
  expiresAt: string
  recipientName: string
  phone: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  country: string
  postalCode: string
  pin?: DeliveryPin
  deliveryMode: DeliveryMode
  courierName?: string
  counterProvider?: 'gig_counter' | 'fedex_counter' | 'dhl_counter'
  postalCounter?: boolean
  postalDispatchApprovedAt?: string | null
  receiverPaysImportCharges?: boolean
  deliveryEta?: string | null
  /** Carrier pickup window for staff handoff reminders, when the quote supplies one. */
  pickupDate?: string | null
  pickupEtaTime?: string | null
  serviceCentreId?: number
  destination: string
  waybill: string | null
  trackingUrl: string | null
  /** Canonical carrier state, when a tracking poll has run. */
  trackingStatus?: string | null
  /** Last carrier-provided description, kept separate from the canonical state. */
  trackingDescription?: string | null
  trackingCheckedAt?: string | null
  trackingEventAt?: string | null
  paidAt: string | null
  paymentReference?: string | null
  paymentMode?: 'provider' | 'external_link'
}

/** Legacy combined-payment delivery details returned when no separate order exists. */
export type IncludedDeliveryView = {
  waybill: string | null
  trackingUrl: string | null
  trackingStatus?: string | null
  trackingDescription?: string | null
  trackingCheckedAt?: string | null
  trackingEventAt?: string | null
}

/** Private staff queue projection; review metadata is never part of the member view. */
export type AdminDeliveryOrderView = DeliveryOrderView & {
  bookingStartedAt?: string | null
  memberId: string
  reviewReason?: string | null
  recoveryWaybill?: string | null
  dhlDocuments?: Array<'label' | 'invoice' | 'waybillDoc'>
}
export const DELIVERY_PURPOSE = 'afl_award_delivery_v1' as const
