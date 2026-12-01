import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { announcementGroup, announcementInput } from '@/lib/project100/impact/announcements'
import { checkDB, ImpactError, impactErrorResponse } from '@/lib/project100/impact/server'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { createAdminClient } from '@/lib/supabase/server'

const headers = { 'Cache-Control': 'private, no-store' }

function checkAnnouncement(error: { code?: string; message?: string } | null) {
  if (error?.code === '42501') throw new ImpactError('Administrator access required.', 403)
  if (error?.code === 'P0002') throw new ImpactError('Community not found.', 404)
  if (error?.code === 'P0001') throw new ImpactError(error.message ?? 'The announcement could not be published.', 409)
  checkDB(error)
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  try {
    const groupId = announcementGroup.parse(request.nextUrl.searchParams.get('group'))
    const db = createAdminClient()
    const [audience, history] = await Promise.all([
      db.rpc('project100_community_announcement', { p_actor: auth.user.id, p_group: groupId, p_input: {}, p_preview: true }),
      db.from('project100_community_announcements').select('id,subject,notified_count,email_count,created_at')
        .eq('group_id', groupId).order('created_at', { ascending: false }).limit(10),
    ])
    checkAnnouncement(audience.error)
    checkDB(history.error)
    return NextResponse.json({ audience: audience.data, history: history.data }, { headers })
  } catch (error) {
    return impactErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  try {
    const { groupId, ...input } = announcementInput.parse(await request.json())
    const { data, error } = await createAdminClient().rpc('project100_community_announcement', {
      p_actor: auth.user.id, p_group: groupId, p_input: input, p_preview: false,
    })
    checkAnnouncement(error)
    return NextResponse.json(data, { status: 201, headers })
  } catch (error) {
    return impactErrorResponse(error)
  }
}
