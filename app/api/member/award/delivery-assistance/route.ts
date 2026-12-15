import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { deliveryApi } from '@/lib/awards/delivery/api'
import { DeliveryError, saveNipostDeliveryQuote } from '@/lib/awards/delivery/server'
import { assistanceCarrier, assistanceFields, assistanceRecipient, memberAssistanceAction, type AssistanceCarrier } from '@/lib/awards/delivery/assistance'
import { isNipostMerchantEnabled } from '@/lib/courier/nipost-merchant'
import { nipostAwardParcel } from '@/lib/courier/nipost-parcel.server'

async function latest(memberId: string, carrier?: AssistanceCarrier) {
  let query = createAdminClient().from('award_delivery_assistance').select(assistanceFields).eq('member_id', memberId)
  if (carrier === 'local') query = query.is('recipient->>carrier', null)
  else if (carrier) query = query.eq('recipient->>carrier', carrier)
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new DeliveryError(503, 'Your delivery request could not be loaded.')
  return { request: data, postalParcel: nipostAwardParcel(), nipostOnline: isNipostMerchantEnabled() }
}

export function GET(request: Request) {
  return deliveryApi(request, async member => {
    const params = new URL(request.url).searchParams
    if (params.get('offers') === '1') {
      const { data, error } = await createAdminClient().from('award_delivery_assistance')
        .select('carrier:recipient->>carrier,preference:recipient->>preference,city:recipient->>city,state:recipient->>state,address:recipient->>address,status,amount_minor,route_description').eq('member_id', member.id)
        .in('recipient->>carrier', ['nipost', 'guo', 'gig_counter', 'fedex_counter', 'dhl_counter']).in('status', ['requested', 'offered', 'accepted'])
      if (error) throw new DeliveryError(503, 'Your delivery offers could not be loaded.')
      return { offers: data }
    }
    const carrier = assistanceCarrier.optional().parse(params.get('carrier') ?? undefined)
    return latest(member.id, carrier)
  })
}

export function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  return deliveryApi(request, async (member, body) => {
    const action = memberAssistanceAction.parse(body)
    const db = createAdminClient()
    if (action.action === 'nipost_api_quote') return saveNipostDeliveryQuote(member, action.recipient, db, action.expectedAmountMinor)
    if (action.action === 'postal_quote' || action.action === 'guo_quote' || action.action === 'counter_quote') {
      const provider = action.action === 'counter_quote' ? action.carrier : action.action === 'guo_quote' ? 'guo' : null
      const { data, error } = await db.rpc(provider ? 'prepare_counter_award_quote' : 'prepare_nipost_award_quote', {
        p_member: member.id, p_request: action.id, p_revision: action.updated_at,
        ...(provider ? { p_provider: provider } : {}),
      })
      if (error || !data) throw new DeliveryError(error?.code === 'P0001' || error?.code === 'P0002' ? 409 : 503,
        'Check your existing delivery and accepted offer before starting payment.')
      return { deliveryId: data }
    }
    const table = db.from('award_delivery_assistance')
    if (action.action === 'request') {
      if ('carrier' in action.recipient && action.recipient.carrier === 'nipost') throw new DeliveryError(409, 'NIPOST pilot requests are prepared by the dispatch team.')
      const recipient = assistanceRecipient(action.recipient, nipostAwardParcel())
      const { data, error } = await table.insert({ member_id: member.id, recipient }).select(assistanceFields).single()
      if (error?.code === '23505') return latest(member.id, 'carrier' in recipient ? recipient.carrier : 'local')
      if (error) throw new DeliveryError(503, 'Your request could not be saved. Please try again.')
      return { request: data }
    }
    const { data, error } = await table.update({
      status: action.action === 'accept' ? 'accepted' : 'closed', updated_at: new Date().toISOString(),
    }).eq('member_id', member.id).eq('id', action.id).eq('updated_at', action.updated_at)
      .in('status', action.action === 'accept' ? ['offered'] : ['requested', 'offered']).select(assistanceFields).maybeSingle()
    if (error) throw new DeliveryError(503, 'Your request could not be updated.')
    if (!data) throw new DeliveryError(409, 'This request has changed. Refresh to see the latest details.')
    return { request: data }
  })
}
