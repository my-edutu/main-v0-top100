import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { createAdminClient } from '@/lib/supabase/server'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { z } from 'zod'
import { dispatchPaidDelivery, deliveryView, type DeliveryRow } from '@/lib/awards/delivery/server'
export const runtime = 'nodejs'
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const headers = { 'Cache-Control': 'private, no-store' }
  const db = createAdminClient()
  if (request.nextUrl.searchParams.get('queue') === 'unstarted') {
    const page = Number(request.nextUrl.searchParams.get('page') ?? 1)
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json({ message: 'Invalid page.' }, { status: 400, headers })
    }
    const pageSize = 25
    const { data, error, count } = await db.from('award_deliveries_awaiting_booking')
      .select('*', { count: 'exact' }).order('paid_at').order('id')
      .range((page - 1) * pageSize, page * pageSize - 1)
    if (error) return NextResponse.json({ message: 'The booking queue could not be loaded.' }, { status: 503, headers })
    return NextResponse.json({ deliveries: data.map(deliveryView), total: count, pageSize }, { headers })
  }
  const [latest, pickups] = await Promise.all([
    db.from('award_delivery_orders').select('*').order('created_at', { ascending: false }).limit(100),
    db.from('award_delivery_orders').select('*').eq('status', 'dispatched').not('waybill', 'is', null)
      .or('tracking_status.is.null,tracking_status.in.(booked,unknown,awaiting_pickup)').order('booking_started_at', { ascending: true }).limit(100),
  ])
  if (latest.error || pickups.error) return NextResponse.json({ message: 'Delivery orders could not be loaded.' }, { status: 503, headers })
  function project(row: DeliveryRow & { booking_started_at?: string; booking_response?: { reason?: unknown; waybill?: unknown } }) {
    return {
      ...deliveryView(row), memberId: row.member_id, bookingStartedAt: row.booking_started_at ?? null,
      reviewReason: typeof row.booking_response?.reason === 'string' ? row.booking_response.reason.slice(0, 500) : null,
      recoveryWaybill: typeof row.booking_response?.waybill === 'string' ? row.booking_response.waybill.slice(0, 150) : null,
    }
  }
  return NextResponse.json({ deliveries: latest.data.map(project), pickups: pickups.data.map(project) }, { headers })
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const body = z.object({ deliveryId: z.guid(), readyForCollection: z.literal(true) }).strict().safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ message: 'Confirm the parcel is ready for collection.' }, { status: 400 })
  const db = createAdminClient()
  const { data, error } = await db.from('award_delivery_orders').select('*').eq('id', body.data.deliveryId).maybeSingle()
  if (error || !data) return Response.json({ message: 'Delivery could not be loaded.' }, { status: error ? 503 : 404 })
  if (data.status !== 'paid' || data.waybill || !deliveryView(data).paidAt)
    return Response.json({ message: 'Refresh the order to check booking and payment.' }, { status: 409 })
  const row = await dispatchPaidDelivery(data, db, true)
  return Response.json({ status: row.status }, { headers: { 'Cache-Control': 'private, no-store' } })
}
