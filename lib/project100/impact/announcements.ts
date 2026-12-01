import { z } from 'zod'

export const announcementEndpoint = '/api/admin/project100/impact/announcements'
export const reminderEndpoint = '/api/member/project100/impact/reminders'
export const announcementGroup = z.guid()

export const announcementInput = z.strictObject({
  groupId: announcementGroup,
  requestId: z.uuid(),
  audienceVersion: z.string().regex(/^[0-9a-f]{32}$/),
  subject: z.string().trim().min(1, 'Enter a subject.').max(120).refine(value => !/[\r\n\t\p{Cc}]/u.test(value), 'Use a single line for the subject.'),
  message: z.string().trim().min(1, 'Enter a message.').max(2000),
  inApp: z.boolean(),
  email: z.boolean(),
}).refine(draft => draft.inApp || draft.email, 'Choose at least one delivery channel.')

export const reminderPreference = z.strictObject({ action: z.literal('preference'), groupId: announcementGroup, enabled: z.boolean() })

export type AnnouncementAudience = { groupName: string; members: number; emailOptIns: number; audienceVersion: string }
export type AnnouncementResult = { notified: number; queued: number }
export type AnnouncementHistory = {
  id: string; subject: string; notified_count: number; email_count: number; created_at: string
}
export type CommunityAlert = { id: string; title: string; body: string; delivered_at: string; read_at: string | null }
export type CommunityReminderView = { groupId: string; isMember: boolean; canCompose: boolean; enabled: boolean; alerts: CommunityAlert[] }

export function announcementCounts({ notified, queued }: AnnouncementResult, preview = false) {
  const channels = []
  if (notified) channels.push(`${notified} ${notified === 1 ? 'dashboard notification' : 'dashboard notifications'}`)
  if (queued) channels.push(`${queued} ${queued === 1 ? 'email' : 'emails'} ${preview ? 'to queue' : 'queued'}`)
  return channels.join(' · ')
}
