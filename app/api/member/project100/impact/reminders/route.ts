import { NextRequest, NextResponse } from 'next/server'
import { getProject100Session } from '@/lib/project100/guest-server'
import { announcementGroup, reminderPreference } from '@/lib/project100/impact/announcements'
import { checkDB, ImpactError, impactErrorResponse, impactProfile, type ImpactDB } from '@/lib/project100/impact/server'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { isAdminRole } from '@/lib/types/roles'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store' }

async function isGroupMember(db: ImpactDB, memberId: string, groupId: string) {
  const { data, error } = await db.from('project100_support_memberships')
    .select('group_id').eq('member_id', memberId).eq('group_id', groupId).maybeSingle()
  checkDB(error)
  return Boolean(data)
}

export async function GET(request: NextRequest) {
  try {
    const session = await getProject100Session(request)
    if (!session?.user.id) throw new ImpactError('Authentication required.', 401)
    const groupId = announcementGroup.parse(request.nextUrl.searchParams.get('group'))
    const db = createAdminClient()
    const memberId = session.user.id
    const profile = await impactProfile(db, memberId)
    const isMember = await isGroupMember(db, memberId, groupId)
    const canCompose = isAdminRole(profile.role)
    if (!isMember && !canCompose) throw new ImpactError('Join this community to view its updates.', 403)
    if (!isMember) return NextResponse.json({ groupId, isMember, canCompose, enabled: false, alerts: [] }, { headers })

    const [preferences, inbox] = await Promise.all([
      db.from('profiles').select('notification_prefs').eq('id', memberId).single(),
      db.from('user_notifications').select('id,title,body,delivered_at,read_at').eq('user_id', memberId)
        .eq('category', 'project100').eq('metadata->>project100GroupId', groupId)
        .order('delivered_at', { ascending: false }).limit(10),
    ])
    checkDB(preferences.error)
    checkDB(inbox.error)
    return NextResponse.json({
      groupId, isMember, canCompose,
      enabled: preferences.data?.notification_prefs?.project100CommunityReminders === true,
      alerts: inbox.data ?? [],
    }, { headers })
  } catch (error) {
    return impactErrorResponse(error)
  }
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request)
  if (blocked) return blocked
  try {
    const session = await getProject100Session(request)
    if (!session?.user.id) throw new ImpactError('Authentication required.', 401)
    const { groupId, enabled } = reminderPreference.parse(await request.json())
    const db = createAdminClient()
    const memberId = session.user.id
    await impactProfile(db, memberId)
    if (!await isGroupMember(db, memberId, groupId)) throw new ImpactError('Join this community to set a preference.', 403)
    const { error } = await db.rpc('merge_profile_notification_prefs', {
      p_profile_id: memberId,
      p_patch: { project100CommunityReminders: enabled },
    })
    checkDB(error)
    return NextResponse.json({ groupId, enabled }, { headers })
  } catch (error) {
    return impactErrorResponse(error)
  }
}
