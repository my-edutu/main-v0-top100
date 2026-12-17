import type { DeliveryMode } from '@/lib/courier/types'

/**
 * The member-facing delivery vocabulary.  Carrier APIs use different words
 * for the same moments (for example, GIG's `accepted` and Shipbubble's
 * `booked`).  Keep those wire values out of the UI and reduce them to this
 * small, monotonic vocabulary at the tracking boundary.
 */
export const deliveryTrackingStates = [
  'booked',
  'collected',
  'in_transit',
  'delivered',
  'unknown',
] as const

export type DeliveryTrackingState = (typeof deliveryTrackingStates)[number]

const TRACKING_RANK: Record<DeliveryTrackingState, number> = {
  unknown: 0,
  booked: 1,
  collected: 2,
  in_transit: 3,
  delivered: 4,
}

const ALIASES: Record<string, DeliveryTrackingState> = {
  booked: 'booked',
  booking: 'booked',
  created: 'booked',
  accepted: 'booked',
  assigned: 'booked',
  processing: 'booked',
  dispatched: 'booked',
  scheduled: 'booked',
  'shipment created': 'booked',
  'shipment scheduled': 'booked',
  awaiting_pickup: 'booked',
  'awaiting pickup': 'booked',
  'ready for pickup': 'booked',
  'at pickup point': 'booked',
  'available for collection': 'booked',
  collected: 'collected',
  'picked up': 'collected',
  'pickup complete': 'collected',
  'collected by courier': 'collected',
  in_transit: 'in_transit',
  intransit: 'in_transit',
  'in transit': 'in_transit',
  started: 'in_transit',
  'out for delivery': 'in_transit',
  'shipment departed': 'in_transit',
  delivered: 'delivered',
  completed: 'delivered',
  ended: 'delivered',
  'shipment received by customer': 'delivered',
}

function key(value: unknown) {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/_+/g, '_')
    : ''
}

/** Convert a carrier status or a previously saved status into our vocabulary. */
export function normalizeDeliveryTrackingState(value: unknown): DeliveryTrackingState {
  const raw = key(value)
  if (!raw) return 'unknown'
  return ALIASES[raw] ?? ALIASES[raw.replace(/_/g, ' ')] ?? 'unknown'
}

function rawCarrierStatus(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  const candidates = [
    record.carrierStatus,
    record.carrier_status,
    record.status,
    record.event,
    record.eventStatus,
    record.event_status,
    (record.data as Record<string, unknown> | null)?.status,
    (record.data as Record<string, unknown> | null)?.event,
  ]
  return candidates.find((candidate): candidate is string => typeof candidate === 'string' && candidate.trim().length > 0) ?? null
}

/**
 * Reduce a carrier observation without throwing away its wire event.  Some
 * adapters expose `picked_up` as the raw status while their coarse status is
 * already `in_transit`; the affirmative pickup event must win so the member
 * can see Collected.  A generic booking event never upgrades a moving parcel.
 */
export function trackingStateFromObservation(observation: {
  status?: unknown
  carrierStatus?: unknown
  raw?: unknown
}): DeliveryTrackingState {
  const coarse = normalizeDeliveryTrackingState(observation.status)
  const rawValue = typeof observation.carrierStatus === 'string' && observation.carrierStatus.trim()
    ? observation.carrierStatus
    : rawCarrierStatus(observation.raw)
  const raw = normalizeDeliveryTrackingState(rawValue)
  if (raw === 'collected') return raw
  if (coarse === 'delivered' || coarse === 'in_transit') return coarse
  return raw !== 'unknown' ? raw : coarse
}

/**
 * Tracking is append-only from the UI's perspective.  A stale carrier poll
 * must not make a parcel appear to move backwards after it has been collected.
 */
export function advanceDeliveryTrackingState(
  current: unknown,
  next: unknown,
): DeliveryTrackingState {
  const previous = normalizeDeliveryTrackingState(current)
  const candidate = normalizeDeliveryTrackingState(next)
  if (candidate === 'unknown') return previous
  if (previous === 'unknown') return candidate
  return TRACKING_RANK[candidate] >= TRACKING_RANK[previous] ? candidate : previous
}

export type DeliveryTrackingPresentation = {
  state: DeliveryTrackingState
  label: string
  title: string
  description: string
}

const TRACKING_COPY: Record<DeliveryTrackingState, Omit<DeliveryTrackingPresentation, 'state'>> = {
  booked: {
    label: 'Awaiting carrier update',
    title: 'Waiting for a new carrier scan',
    description: 'Top100 is showing the latest status received from the carrier. Open the carrier tracker below for newer scans, and confirm collection availability with the service centre before travelling.',
  },
  collected: {
    label: 'Collected',
    title: 'Your award has been collected',
    description: 'The courier has collected the parcel and it is entering the delivery network.',
  },
  in_transit: {
    label: 'In transit',
    title: 'Your award is in transit',
    description: 'Your parcel is moving through the courier network.',
  },
  delivered: {
    label: 'Delivered',
    title: 'Your award has been delivered',
    description: 'Your award has been delivered.',
  },
  unknown: {
    label: 'Tracking unavailable',
    title: 'Delivery update unavailable',
    description: 'We are showing the last saved delivery update. Contact the team if you need help.',
  },
}

/**
 * Resolve a saved delivery row to truthful member-facing copy.  A booked row
 * has not necessarily been collected yet. A service-centre destination is
 * still waiting for the courier; it is not a recipient pickup confirmation.
 */
export function deliveryTrackingPresentation(input: {
  status: string
  deliveryMode?: DeliveryMode | null
  trackingStatus?: unknown
  courierName?: string
}): DeliveryTrackingPresentation {
  const lifecycle = input.status.trim().toLowerCase()
  let state = normalizeDeliveryTrackingState(input.trackingStatus)

  if (['quoted', 'expired'].includes(lifecycle)) {
    return { state: 'unknown', label: lifecycle === 'expired' ? 'Quote expired' : 'Quote ready', title: lifecycle === 'expired' ? 'Your delivery quote has expired' : 'Your delivery quote is ready', description: lifecycle === 'expired' ? 'Request a fresh delivery quote before paying.' : 'Review the destination and delivery fee before paying.' }
  }
  if (['creating', 'open'].includes(lifecycle)) {
    return { state: 'unknown', label: lifecycle === 'open' ? 'Payment not yet confirmed' : 'Preparing payment', title: lifecycle === 'open' ? 'Delivery payment is not yet confirmed' : 'Preparing your delivery payment', description: 'We will book delivery only after the delivery payment is verified.' }
  }
  if (lifecycle === 'paid') {
    return { state: 'unknown', label: 'Payment received', title: 'Delivery payment received', description: 'Your payment is confirmed and the courier booking is being prepared.' }
  }
  if (lifecycle === 'booking') {
    return { state: 'unknown', label: 'Booking delivery', title: 'Booking your delivery', description: 'The courier booking is in progress. We will show the waybill when it is confirmed.' }
  }
  if (lifecycle === 'needs_review') {
    return { state: 'unknown', label: 'Needs review', title: 'We are reviewing this delivery', description: 'The team is checking the payment or courier record before giving another update.' }
  }
  if (lifecycle === 'dispatched') {
    if (state === 'unknown' || state === 'booked') {
      state = 'booked'
      if (input.courierName === 'DHL Express') return {
        state, label: 'Awaiting DHL drop-off', title: 'Your DHL waybill is ready',
        description: 'Tracking updates begin after DHL scans the parcel at drop-off.',
      }
    }
    return { state, ...TRACKING_COPY[state] }
  }

  if (state !== 'unknown') return { state, ...TRACKING_COPY[state] }
  return { state: 'unknown', ...TRACKING_COPY.unknown }
}

export function deliveryTrackingRank(value: unknown) {
  return TRACKING_RANK[normalizeDeliveryTrackingState(value)]
}

export type DeliveryPickupReminder = {
  kind: 'none' | 'upcoming' | 'overdue'
  label: string
  message: string
  dueAt: string | null
}

function pickupDueAt(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null
  const parsed = new Date(`${value.trim()}T23:59:59+01:00`)
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null
}

/**
 * Staff-facing reminder for a booked physical handoff. The carrier pickup
 * date is a courier window, not proof that a recipient can collect the award.
 */
export function deliveryPickupReminder(input: {
  status: string
  trackingStatus?: unknown
  pickupDate?: string | null
  pickupEtaTime?: string | null
  bookingStartedAt?: string | null
  now?: Date
}): DeliveryPickupReminder {
  const state = normalizeDeliveryTrackingState(input.trackingStatus)
  if (input.status !== 'dispatched' || (state !== 'booked' && state !== 'unknown')) {
    return { kind: 'none', label: '', message: '', dueAt: null }
  }
  const eta = input.pickupEtaTime?.trim()
  // Unzoned Shipbubble domestic ETAs are in Lagos time.
  const etaTime = eta && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(eta)
    ? Date.parse(eta.replace(' ', 'T') + (/(Z|[+-]\d{2}:?\d{2})$/i.test(eta) ? '' : '+01:00')) : NaN
  const carrierWindow = Number.isFinite(etaTime) ? new Date(etaTime as number).toISOString() : pickupDueAt(input.pickupDate)
  const bookedAt = Date.parse(input.bookingStartedAt || '')
  const dueAt = carrierWindow ?? (Number.isFinite(bookedAt) ? new Date(bookedAt + 24 * 3600_000).toISOString() : null)
  if (dueAt && Date.parse(dueAt) <= (input.now ?? new Date()).getTime()) {
    return {
      kind: 'overdue', label: carrierWindow ? 'Courier pickup overdue' : 'Pickup follow-up due',
      message: carrierWindow ? 'Check the missed pickup window with the courier and update the member.'
        : 'Top100’s 24-hour follow-up is due. Check whether the courier collected this parcel.',
      dueAt,
    }
  }
  return { kind: 'upcoming', label: 'Awaiting courier pickup', message: 'Check the physical handoff with the courier.', dueAt }
}
