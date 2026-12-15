import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { assistanceFields, staffAssistanceAction } from '@/lib/awards/delivery/assistance'
import { internationalDeliveryPayableAmount } from '@/lib/awards/delivery/international-rates'

const headers = { 'Cache-Control': 'private, no-store' }
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const page = Number(request.nextUrl.searchParams.get('page') ?? 0)
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return Response.json({ message: 'Invalid page.' }, { status: 400, headers })
  const { data, error } = await createAdminClient().from('award_delivery_assistance').select(assistanceFields)
    .neq('status', 'closed').order('created_at').order('id').range(page * 25, page * 25 + 24)
  return error ? Response.json({ message: 'Requests could not be loaded.' }, { status: 503, headers }) : Response.json({ requests: data }, { headers })
}
export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const parsed = staffAssistanceAction.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ message: 'Check the route and full price.' }, { status: 400, headers })
  const action = parsed.data
  const db = createAdminClient()
  const { data: current, error: currentError } = await db.from('award_delivery_assistance')
    .select('recipient').eq('id', action.id).eq('updated_at', action.updated_at).maybeSingle()
  if (currentError || !current) return Response.json({ message: 'Refresh the queue and try again.' }, { status: currentError ? 503 : 409, headers })
  if (current.recipient?.postalPilot && (action.action !== 'offer' || !action.postalConfirmed || !action.postalAddress)) {
    return Response.json({ message: 'Confirm the address, full price and handoff with the NIPOST counter before publishing the offer.' }, { status: 400, headers })
  }
  const internationalCounter = action.action === 'offer' && current.recipient?.countryCode !== 'NG' &&
    (current.recipient?.carrier === 'gig_counter' || current.recipient?.carrier === 'fedex_counter')
  if (internationalCounter && !action.carrier_cost_minor) {
    return Response.json({ message: 'Enter the confirmed 1 kg courier price before offering this quote.' }, { status: 400, headers })
  }
  const amountMinor = action.action === 'offer' && internationalCounter
    ? internationalDeliveryPayableAmount(action.carrier_cost_minor!)
    : action.action === 'offer' ? action.amount_minor : undefined
  const { data, error } = await db.from('award_delivery_assistance').update({
    ...(action.action === 'offer' ? { status: 'offered', route_description: action.route_description, amount_minor: amountMinor,
      ...(current.recipient?.postalPilot ? { recipient: { ...current.recipient, ...action.postalAddress } } : {}) } : { status: 'closed' }),
    handled_by: auth.user.id, updated_at: new Date().toISOString(),
  }).eq('id', action.id).eq('updated_at', action.updated_at).eq('status', action.action === 'offer' ? 'requested' : 'accepted').select('id').maybeSingle()
  if (error || !data) return Response.json({ message: 'Refresh the queue and try again.' }, { status: error ? 503 : 409, headers })
  return Response.json({ saved: true }, { headers })
}
