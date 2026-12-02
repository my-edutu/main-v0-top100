// app/api/member/award/track/route.ts
// GET -> re-read delivery status from the courier and persist any advance.
import { NextResponse } from 'next/server'

import { getCurrentUser } from '@/lib/auth-server'
import { createAdminClient } from '@/lib/supabase/server'
import { checkRateLimit, RATE_LIMITS, createRateLimitResponse } from '@/lib/rate-limit'
import { canTransition, type AwardStatus } from '@/lib/awards/status'
import { getCourier } from '@/lib/courier'
import { loadOrderForUser, mapAwardOrder } from '@/lib/awards/server'
import { isAwardMilestone, notifyAwardStatus } from '@/lib/awards/notify'
import { advanceDeliveryTrackingState, normalizeDeliveryTrackingState, trackingStateFromObservation } from '@/lib/awards/delivery/tracking'

export const runtime = 'nodejs'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.id) return NextResponse.json({ message: 'Authentication required.' }, { status: 401 })

  const rate = await checkRateLimit({ ...RATE_LIMITS.QUERY, identifier: `award-track:${user.id}` })
  if (!rate.success) return createRateLimitResponse(rate, 'Too many tracking requests. Please wait a moment.')

  const supabase = createAdminClient()
  const { order, error: loadError } = await loadOrderForUser(supabase, user.id)

  // A read failure must not masquerade as "you have no award order" — that is
  // indistinguishable from the real thing and leaves nothing to diagnose.
  if (loadError) {
    console.error('[award-track] failed to load the order', user.id, loadError)
    return NextResponse.json({ message: 'Could not load your award order.' }, { status: 500 })
  }

  if (!order) return NextResponse.json({ message: 'No award order found.' }, { status: 404 })
  if (!order.gig_waybill) return NextResponse.json({ order: mapAwardOrder(order), message: 'A waybill will be available once your award is dispatched.' })

  let tracking
  try {
    tracking = await getCourier().track(order.gig_waybill)
  } catch (trackingError) {
    console.error('[award-track] tracking lookup failed', order.id, trackingError)
    return NextResponse.json({ order: mapAwardOrder(order), message: 'The courier could not be reached. Showing the last saved delivery status.' })
  }

  const columns: Record<string, unknown> = {}

  const observedState = trackingStateFromObservation(tracking)
  if (observedState === 'unknown') {
    return NextResponse.json({ order: mapAwardOrder(order), message: 'No new courier update is available. Showing the last saved delivery status.' })
  }

  const trackingState = advanceDeliveryTrackingState(order.gig_tracking_status ?? order.status, observedState)
  columns.gig_tracking_status = trackingState
  columns.gig_tracking_checked_at = new Date().toISOString()

  // The stub adapter reports 'unknown' with a placeholder description
  // ("Tracking is unavailable for manually dispatched orders."). Writing that
  // unconditionally would overwrite a real courier description — including on
  // a delivered order — every time the member clicks "Refresh status".
  columns.gig_last_status = tracking.description

  // Only advance the status — never move an order backwards on a noisy read.
  const lifecycleState = normalizeDeliveryTrackingState(observedState)
  if ((lifecycleState === 'in_transit' || lifecycleState === 'delivered') && canTransition(order.status as AwardStatus, lifecycleState as AwardStatus)) {
    columns.status = lifecycleState
  }

  if (Object.keys(columns).length === 0) {
    return NextResponse.json({ order: mapAwardOrder(order), message: 'No new courier update is available. Showing the last saved delivery status.' })
  }

  let update = supabase
    .from('award_orders')
    .update(columns)
    .eq('id', order.id)
    .eq('status', order.status)
  // Compare-and-set the tracking projection as well as the lifecycle. Two
  // browser refreshes may have read the same old row; the stale one must not
  // replace the newer carrier observation.
  update = order.gig_tracking_status === null || order.gig_tracking_status === undefined
    ? update.is('gig_tracking_status', null)
    : update.eq('gig_tracking_status', order.gig_tracking_status)
  const { data: updated, error } = await update.select('*').maybeSingle()

  if (error) {
    console.error('[award-track] failed to update status', order.id, error)
    return NextResponse.json({ message: 'Could not save the delivery update. Please try again.' }, { status: 503 })
  }
  if (!updated) {
    const latest = await loadOrderForUser(supabase, user.id)
    if (latest.error || !latest.order) return NextResponse.json({ message: 'Your order changed. Please reload the page.' }, { status: 409 })
    return NextResponse.json({ order: mapAwardOrder(latest.order) })
  }

  // Only once the courier-driven advance is actually persisted, and only for
  // the updated row so the email carries the current waybill. Exactly-once per
  // (order, status), so polling this route cannot re-notify.
  if (!error && updated && isAwardMilestone(columns.status)) {
    await notifyAwardStatus(supabase, updated, columns.status as string)
  }

  return NextResponse.json({ order: mapAwardOrder(updated ?? order) })
}
