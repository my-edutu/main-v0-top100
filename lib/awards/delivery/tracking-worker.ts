import 'server-only'

import { getCourier } from '@/lib/courier'
import type { CourierAdapter, TrackResult } from '@/lib/courier/types'
import { nipostApiConfigured, nipostTracking } from '@/lib/courier/nipost-api.server'
import { trackNipost } from '@/lib/courier/nipost-merchant'
import { trackDhl } from '@/lib/courier/dhl'
import { shipbubbleCourier } from '@/lib/courier/shipbubble'
import { createAdminClient } from '@/lib/supabase/server'
import { canTransition, type AwardStatus } from '@/lib/awards/status'
import { advanceDeliveryTrackingState, trackingStateFromObservation, type DeliveryTrackingState } from './tracking'
import { readDelivery, type DeliveryDB, type DeliveryRow } from './server'

type QueryResult<Row> = { data: Row[] | null; error: { code?: string; message?: string } | null }

/** Minimal Supabase shape kept injectable for worker tests. */
export type TrackingDB = DeliveryDB

export type LegacyTrackingRow = {
  id: string
  status: string
  gig_waybill: string | null
  gig_tracking_url?: string | null
  gig_last_status?: string | null
  gig_tracking_status?: string | null
  gig_tracking_checked_at?: string | null
  gig_tracking_event_at?: string | null
}

export type DeliveryTrackingRow = Pick<DeliveryRow,
  'id' | 'status' | 'waybill' | 'tracking_status' | 'tracking_description' | 'tracking_checked_at' | 'tracking_event_at' | 'resolved_delivery'
>

export type TrackingWorkerResult = {
  checked: number
  updated: number
  delivered: number
  errors: number
  skipped: number
}

type TrackingCourier = Pick<CourierAdapter, 'name' | 'track'>
type CourierFactory = (carrier?: string | null) => TrackingCourier

const DEFAULT_MAX_ROWS = 100
const DEFAULT_MAX_DURATION_MS = 45_000
const DEFAULT_TRACK_TIMEOUT_MS = 8_000
const DEFAULT_CONCURRENCY = 4

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Tracking lookup failed.'
}

function valueAt(record: unknown, paths: string[]) {
  for (const path of paths) {
    let value: unknown = record
    for (const segment of path.split('.')) {
      if (!value || typeof value !== 'object') {
        value = undefined
        break
      }
      value = (value as Record<string, unknown>)[segment]
    }
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function trackingEventAt(result: TrackResult) {
  const value = valueAt(result.raw, [
    'eventAt', 'event_at', 'updatedAt', 'updated_at', 'lastUpdatedAt', 'last_updated_at',
  ])
  if (!value || !Number.isFinite(Date.parse(value))) return null
  return new Date(value).toISOString()
}

function safeDescription(value: unknown) {
  if (typeof value !== 'string') return null
  const result = value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
  return result || null
}

function defaultCourierFactory(carrier?: string | null): TrackingCourier {
  if (carrier === 'nipost') return nipostTracking
  if (carrier === 'dhl') return { name: 'DHL Express', track: trackDhl }
  if (carrier === 'nipost_api') return { name: 'NIPOST', track: trackNipost }
  if (carrier?.trim().toLowerCase() === 'shipbubble') return shipbubbleCourier
  return getCourier()
}

function providerFromResolvedDelivery(row: Pick<DeliveryTrackingRow, 'resolved_delivery'>) {
  const resolved = row.resolved_delivery as unknown as Record<string, unknown> | null
  const provider = resolved && typeof resolved.provider === 'string' ? resolved.provider.trim() : ''
  return provider || null
}

function isForwardLegacyStatus(status: string, current: string): status is 'in_transit' | 'delivered' {
  return (status === 'in_transit' || status === 'delivered') && canTransition(current as AwardStatus, status)
}

/** Apply one carrier observation to a separately paid delivery row. */
export async function persistDeliveryTracking(
  row: DeliveryTrackingRow,
  result: TrackResult,
  db: TrackingDB,
  now = new Date(),
) {
  const candidate = trackingStateFromObservation(result)
  const next = advanceDeliveryTrackingState(row.tracking_status, candidate)
  const description = safeDescription(result.description)
  const columns: Record<string, unknown> = {
    tracking_status: next,
    tracking_checked_at: now.toISOString(),
  }
  if (description && candidate !== 'unknown' && next === candidate) columns.tracking_description = description
  const eventAt = trackingEventAt(result)
  const previousEventAt = row.tracking_event_at && Date.parse(row.tracking_event_at)
  if (eventAt && (!previousEventAt || Date.parse(eventAt) >= previousEventAt)) columns.tracking_event_at = eventAt
  if (eventAt && previousEventAt && Date.parse(eventAt) < previousEventAt) delete columns.tracking_description

  // A stale poll must not replace a newer observation. The row's lifecycle is
  // intentionally left at `dispatched`; tracking is an additive projection and
  // does not reopen or create a delivery attempt.
  let query = db.from('award_delivery_orders')
    .update(columns)
    .eq('id', row.id)
    .eq('status', row.status)
  query = row.tracking_status === null || row.tracking_status === undefined
    ? query.is('tracking_status', null)
    : query.eq('tracking_status', row.tracking_status)
  const response = await query.select('*').maybeSingle()
  if (response.error) throw new Error(response.error.message || 'Could not save delivery tracking.')
  return { row: response.data as DeliveryTrackingRow | null, state: next }
}

/** Apply one carrier observation to the historical combined-payment order. */
export async function persistLegacyTracking(
  row: LegacyTrackingRow,
  result: TrackResult,
  db: TrackingDB,
  now = new Date(),
) {
  const candidate = trackingStateFromObservation(result)
  const next = advanceDeliveryTrackingState(row.gig_tracking_status ?? row.status, candidate)
  const description = safeDescription(result.description)
  const columns: Record<string, unknown> = {
    gig_tracking_status: next,
    gig_tracking_checked_at: now.toISOString(),
  }
  if (description && candidate !== 'unknown' && next === candidate) columns.gig_last_status = description
  const eventAt = trackingEventAt(result)
  const previousEventAt = row.gig_tracking_event_at && Date.parse(row.gig_tracking_event_at)
  if (eventAt && (!previousEventAt || Date.parse(eventAt) >= previousEventAt)) columns.gig_tracking_event_at = eventAt
  if (eventAt && previousEventAt && Date.parse(eventAt) < previousEventAt) delete columns.gig_last_status

  // Legacy statuses are still the canonical order lifecycle. Only a carrier
  // observation that is a legal forward transition may advance that field.
  if (isForwardLegacyStatus(next, row.status)) columns.status = next

  let query = db.from('award_orders')
    .update(columns)
    .eq('id', row.id)
    .eq('status', row.status)
  query = row.gig_tracking_status === null || row.gig_tracking_status === undefined
    ? query.is('gig_tracking_status', null)
    : query.eq('gig_tracking_status', row.gig_tracking_status)
  const response = await query.select('*').maybeSingle()
  if (response.error) throw new Error(response.error.message || 'Could not save award tracking.')
  return { row: response.data as LegacyTrackingRow | null, state: next }
}

export async function readActiveRows(db: TrackingDB, maxRows = DEFAULT_MAX_ROWS) {
  let deliveryQuery = db.from('award_delivery_orders')
      .select('id,status,waybill,tracking_status,tracking_description,tracking_checked_at,tracking_event_at,resolved_delivery')
      .eq('status', 'dispatched')
      .or('resolved_delivery->>provider.is.null,resolved_delivery->>provider.not.in.(nipost,guo,gig_counter,fedex_counter,dhl_counter)')
      .not('waybill', 'is', null)
      .or('tracking_status.is.null,tracking_status.neq.delivered')
      .order('tracking_checked_at', { ascending: true, nullsFirst: true })
      .limit(maxRows)
  if (!nipostApiConfigured()) deliveryQuery = deliveryQuery.or('resolved_delivery->>provider.is.null,resolved_delivery->>provider.neq.nipost')
  const [deliveryResult, legacyResult] = await Promise.all([
    deliveryQuery as PromiseLike<QueryResult<DeliveryTrackingRow>>,
    db.from('award_orders')
      .select('id,status,gig_waybill,gig_tracking_url,gig_last_status,gig_tracking_status,gig_tracking_checked_at,gig_tracking_event_at')
      .in('status', ['dispatched', 'in_transit'])
      .not('gig_waybill', 'is', null)
      .order('gig_tracking_checked_at', { ascending: true, nullsFirst: true })
      .limit(maxRows) as PromiseLike<QueryResult<LegacyTrackingRow>>,
  ])
  if (deliveryResult.error) throw new Error(deliveryResult.error.message || 'Could not load delivery tracking rows.')
  if (legacyResult.error) throw new Error(legacyResult.error.message || 'Could not load award tracking rows.')
  return { deliveries: deliveryResult.data ?? [], legacy: legacyResult.data ?? [] }
}

/**
 * Poll active rows from both ledgers. No insert is performed, so rerunning the
 * worker cannot create duplicate shipments or duplicate tracking records.
 */
export async function trackActiveAwardDeliveries(
  db: TrackingDB = createAdminClient(),
  options: {
    now?: Date
    courierFactory?: CourierFactory
    maxRows?: number
    maxDurationMs?: number
    trackTimeoutMs?: number
    concurrency?: number
  } = {},
): Promise<TrackingWorkerResult> {
  const now = options.now ?? new Date()
  const courierFactory = options.courierFactory ?? defaultCourierFactory
  const maxRows = Math.max(1, Math.min(500, Math.floor(options.maxRows ?? DEFAULT_MAX_ROWS)))
  const maxDurationMs = Math.max(1, Math.min(55_000, Math.floor(options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS)))
  const trackTimeoutMs = Math.max(1, Math.min(maxDurationMs, Math.floor(options.trackTimeoutMs ?? DEFAULT_TRACK_TIMEOUT_MS)))
  const concurrency = Math.max(1, Math.min(8, Math.floor(options.concurrency ?? DEFAULT_CONCURRENCY)))
  const deadline = Date.now() + maxDurationMs
  const { deliveries, legacy } = await withTimeout(readActiveRows(db, maxRows), maxDurationMs, 'Could not load active delivery tracking rows.')
  const jobs = [
    ...deliveries.flatMap(row => {
      const carrier = providerFromResolvedDelivery(row)
      return row.waybill && carrier !== 'guo' && carrier !== 'gig_counter' && carrier !== 'fedex_counter' && carrier !== 'dhl_counter' &&
        (carrier !== 'nipost' || nipostApiConfigured())
        ? [{ kind: 'delivery' as const, row, waybill: row.waybill, carrier }] : []
    }),
    ...legacy.filter((row) => row.gig_waybill).map((row) => ({ kind: 'legacy' as const, row, waybill: row.gig_waybill as string, carrier: null })),
  ]
  const observations = new Map<string, Promise<TrackResult | Error>>()
  let updated = 0
  let delivered = 0
  let errors = 0

  let nextJob = 0
  let checked = 0
  const processNext = async (): Promise<void> => {
    const index = nextJob++
    const job = jobs[index]
    if (!job || Date.now() >= deadline) return
    checked += 1
    const carrier = job.carrier
    const cacheKey = `${carrier ?? 'default'}:${job.waybill.trim().toLowerCase()}`
    let observationPromise = observations.get(cacheKey)
    if (!observationPromise) {
      observationPromise = withTimeout(
        Promise.resolve().then(() => courierFactory(carrier).track(job.waybill)),
        Math.min(trackTimeoutMs, Math.max(1, deadline - Date.now())),
        'Tracking lookup timed out.',
      ).then((value) => value).catch((cause) => cause instanceof Error ? cause : new Error(errorMessage(cause)))
      observations.set(cacheKey, observationPromise)
    }
    const observation = await observationPromise
    if (observation instanceof Error) errors += 1
    else {
      try {
        const saved = await withTimeout<{ row: DeliveryTrackingRow | LegacyTrackingRow | null; state: DeliveryTrackingState }>(
          job.kind === 'delivery'
            ? persistDeliveryTracking(job.row, observation, db, now)
            : persistLegacyTracking(job.row, observation, db, now),
          Math.min(trackTimeoutMs, Math.max(1, deadline - Date.now())),
          'Tracking save timed out.',
        )
        if (saved.row) {
          updated += 1
          if (saved.state === 'delivered') delivered += 1
        }
      } catch {
        errors += 1
      }
    }
    if (Date.now() < deadline) await processNext()
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => processNext()))

  return {
    checked,
    updated,
    delivered,
    errors,
    skipped: Math.max(0, jobs.length - checked),
  }
}

/** Track one member-owned separate delivery without touching payment/booking. */
export async function trackMemberDelivery(
  memberId: string,
  db: TrackingDB = createAdminClient(),
  options: { now?: Date; courierFactory?: CourierFactory; trackTimeoutMs?: number } = {},
) {
  const result = await db.from('award_delivery_orders')
    .select('id,status,waybill,tracking_status,tracking_description,tracking_checked_at,tracking_event_at,resolved_delivery,quote_input,amount_minor,currency,expires_at,reference,checkout_id,checkout_url,checkout_expires_at,checkout_request,charge_id,paid_at,payment_evidence,tracking_url,order_id,member_id')
    .eq('member_id', memberId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (result.error) throw new Error(result.error.message || 'Could not load delivery tracking.')
  const row = result.data as DeliveryRow | null
  const carrier = row ? providerFromResolvedDelivery(row) : null
  if (row?.status === 'dispatched' && row.waybill && carrier !== 'guo' && carrier !== 'gig_counter' && carrier !== 'fedex_counter' && carrier !== 'dhl_counter' &&
    (carrier !== 'nipost' || nipostApiConfigured())) {
    const courier = (options.courierFactory ?? defaultCourierFactory)(carrier)
    try {
      const observation = await withTimeout(courier.track(row.waybill), options.trackTimeoutMs ?? DEFAULT_TRACK_TIMEOUT_MS, 'Tracking lookup timed out.')
      await persistDeliveryTracking(row, observation, db, options.now ?? new Date())
    } catch {
      // Tracking is best effort. The caller still receives the last saved row.
    }
  }
  return readDelivery(memberId, db)
}

export type { DeliveryTrackingState }

function withTimeout<T>(promise: PromiseLike<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    Promise.resolve(promise).then((value) => {
      clearTimeout(timer)
      resolve(value)
    }, (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}
