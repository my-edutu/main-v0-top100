import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { createAdminClient } from '@/lib/supabase/server'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { z } from 'zod'
import { dispatchPaidDelivery, deliveryView, type DeliveryRow } from '@/lib/awards/delivery/server'
import { dhlDocument, dhlDocumentType } from '@/lib/courier/dhl'

const queueFields = 'id,order_id,member_id,status,amount_minor,currency,expires_at,updated_at,quote_input,resolved_delivery,checkout_id,checkout_request,checkout_url,checkout_expires_at,reference,charge_id,payment_evidence,paid_at,waybill,tracking_url,tracking_status,tracking_description,tracking_checked_at,tracking_event_at'
const historyFields = queueFields + ',booking_started_at,review_reason:booking_response->>reason,recovery_waybill:booking_response->>waybill,dhl_documents:booking_response->documentTypes'
type HistoryRow = DeliveryRow & { booking_started_at?: string; review_reason?: unknown; recovery_waybill?: unknown; dhl_documents?: unknown }
export const runtime = 'nodejs'
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const headers = { 'Cache-Control': 'private, no-store' }
  const db = createAdminClient()
  if (request.nextUrl.searchParams.has('document')) {
    const input = z.object({ deliveryId: z.guid(), document: dhlDocumentType })
      .safeParse(Object.fromEntries(request.nextUrl.searchParams))
    if (!input.success) return Response.json({ message: 'Check the delivery and document type.' }, { status: 400, headers })
    const { data, error } = await db.from('award_delivery_orders').select('waybill,booking_response')
      .eq('id', input.data.deliveryId).eq('status', 'dispatched').eq('resolved_delivery->>provider', 'dhl').maybeSingle()
    if (error) return Response.json({ message: 'The document could not be loaded.' }, { status: 503, headers })
    const pdf = dhlDocument(data?.booking_response, input.data.document)
    if (!pdf || !/^[0-9]{10}$/.test(data?.waybill ?? ''))
      return Response.json({ message: 'This DHL document is unavailable.' }, { status: 404, headers })
    return new Response(Buffer.from(pdf), { headers: { ...headers, 'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="dhl-' + data?.waybill + '-' + input.data.document + '.pdf"',
    } })
  }
  if (request.nextUrl.searchParams.get('queue') === 'unstarted') {
    const page = Number(request.nextUrl.searchParams.get('page') ?? 1)
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return NextResponse.json({ message: 'Invalid page.' }, { status: 400, headers })
    }
    const pageSize = 25
    const { data, error, count } = await db.from('award_deliveries_awaiting_booking')
      .select(queueFields, { count: 'exact' }).order('paid_at').order('id')
      .range((page - 1) * pageSize, page * pageSize - 1)
    if (error) return NextResponse.json({ message: 'The booking queue could not be loaded.' }, { status: 503, headers })
    return NextResponse.json({ deliveries: data.map(deliveryView), total: count, pageSize }, { headers })
  }
  const [latest, pickups] = await Promise.all([
    db.from('award_delivery_orders').select(historyFields).order('created_at', { ascending: false }).limit(100).overrideTypes<HistoryRow[], { merge: false }>(),
    db.from('award_delivery_orders').select(historyFields).eq('status', 'dispatched').not('waybill', 'is', null)
      .or('resolved_delivery->>provider.is.null,resolved_delivery->>provider.neq.dhl')
      .or('tracking_status.is.null,tracking_status.in.(booked,unknown,awaiting_pickup)').order('booking_started_at', { ascending: true }).limit(100).overrideTypes<HistoryRow[], { merge: false }>(),
  ])
  if (latest.error || pickups.error) return NextResponse.json({ message: 'Delivery orders could not be loaded.' }, { status: 503, headers })
  function project(row: HistoryRow) {
    return {
      ...deliveryView(row), memberId: row.member_id, bookingStartedAt: row.booking_started_at ?? null,
      reviewReason: typeof row.review_reason === 'string' ? row.review_reason.slice(0, 500) : null,
      recoveryWaybill: typeof row.recovery_waybill === 'string' ? row.recovery_waybill.slice(0, 150) : null,
      dhlDocuments: Array.isArray(row.dhl_documents) ? row.dhl_documents.flatMap(type => {
        const result = dhlDocumentType.safeParse(type)
        return result.success ? [result.data] : []
      }) : [],
    }
  }
  return NextResponse.json({ deliveries: latest.data.map(project), pickups: pickups.data.map(project) }, { headers })
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const body = z.union([
    z.object({ deliveryId: z.guid(), readyForCollection: z.literal(true) }).strict(),
    z.object({ deliveryId: z.guid(), approvePostalDispatch: z.literal(true) }).strict(),
    z.object({ deliveryId: z.guid(), postalReceipt: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{4,39}$/) }).strict(),
    z.object({ deliveryId: z.guid(), provider: z.enum(['gig_counter','fedex_counter','dhl_counter']), counterWaybill: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9-]{3,59}$/) }).strict(),
    z.object({ deliveryId: z.guid(), guoWaybill: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9-]{3,59}$/) }).strict(),
  ]).safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ message: 'Check the delivery ID and the booking confirmation or tracking number.' }, { status: 400 })
  const db = createAdminClient()
  if ('approvePostalDispatch' in body.data) {
    const { data, error } = await db.rpc('approve_nipost_award_dispatch', {
      p_delivery: body.data.deliveryId, p_staff: auth.user.id,
    })
    if (error || data !== 'approved') return Response.json({ message: 'Check that payment cleared and refresh this delivery.' }, { status: error ? 503 : 409 })
    return Response.json({ status: data }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  if ('counterWaybill' in body.data || 'postalReceipt' in body.data || 'guoWaybill' in body.data) {
    const args = { p_delivery: body.data.deliveryId, p_staff: auth.user.id }
    const { data: status, error } = 'counterWaybill' in body.data
      ? await db.rpc('record_counter_award_handoff', { ...args, p_waybill: body.data.counterWaybill, p_provider: body.data.provider })
      : 'guoWaybill' in body.data
      ? await db.rpc('record_counter_award_handoff', { ...args, p_waybill: body.data.guoWaybill, p_provider: 'guo' })
      : await db.rpc('record_nipost_award_posting', { ...args, p_waybill: body.data.postalReceipt })
    if (error || status !== 'dispatched') return Response.json({ message: 'Check the payment and tracking number in delivery history.' },
      { status: !error || ['P0001','23505'].includes(error.code) ? 409 : 503 })
    return Response.json({ status }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  const { data, error } = await db.from('award_delivery_orders').select('*').eq('id', body.data.deliveryId).maybeSingle()
  if (error || !data) return Response.json({ message: 'Delivery could not be loaded.' }, { status: error ? 503 : 404 })
  if (data.resolved_delivery?.provider === 'nipost' || ['guo','gig_counter','fedex_counter','dhl_counter'].includes(data.resolved_delivery?.provider) || data.status !== 'paid' || data.waybill || !deliveryView(data).paidAt)
    return Response.json({ message: 'Refresh the order to check booking and payment.' }, { status: 409 })
  const row = await dispatchPaidDelivery(data, db, true)
  return Response.json({ status: row.status }, { headers: { 'Cache-Control': 'private, no-store' } })
}
