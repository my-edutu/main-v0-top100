import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { deliveryApi } from '@/lib/awards/delivery/api'
import { DeliveryError } from '@/lib/awards/delivery/server'
import { assistanceFields, memberAssistanceAction } from '@/lib/awards/delivery/assistance'

async function latest(memberId: string) {
  const { data, error } = await createAdminClient().from('award_delivery_assistance').select(assistanceFields)
    .eq('member_id', memberId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new DeliveryError(503, 'Your delivery request could not be loaded.')
  return { request: data }
}

export function GET(request: Request) {
  return deliveryApi(request, member => latest(member.id))
}

export function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  return deliveryApi(request, async (member, body) => {
    const action = memberAssistanceAction.parse(body)
    const table = createAdminClient().from('award_delivery_assistance')
    if (action.action === 'request') {
      const { data, error } = await table.insert({ member_id: member.id, recipient: action.recipient }).select(assistanceFields).single()
      if (error?.code === '23505') return latest(member.id)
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
