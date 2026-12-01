import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { createAdminClient, sendTransactionalEmail } = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  sendTransactionalEmail: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient }))
vi.mock('@/lib/email/send', () => ({ sendTransactionalEmail }))

import { POST } from '@/app/api/internal/email-outbox/process/route'

const groupId = '11111111-1111-4111-8111-111111111111'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

describe('Project100 community reminder delivery', () => {
  it.each([false, true])('rechecks recipient eligibility at delivery for announcements=%s', async announcement => {
    vi.stubEnv('EMAIL_OUTBOX_WORKER_SECRET', 'local-worker-test')
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://console.top100afl.com')
    const jobs = ['current', 'opted-out', 'moved'].map(id => ({
      id,
      kind: 'project100_community_reminder',
      recipient_id: id,
      sender_name: 'Sample member',
      metadata: announcement
        ? { groupId, announcementId: 'staff-post', subject: 'Meetup', message: 'Come to the <school>.' }
        : { groupId },
    }))
    const rpc = vi.fn(async (name: string) =>
      ({ data: name === 'claim_member_email_outbox' ? jobs : null, error: null }))
    createAdminClient.mockReturnValue({
      rpc,
      from(table: string) {
        const filters = new Map<string, unknown>()
        const query = {
          select: () => query,
          eq(field: string, value: unknown) {
            filters.set(field, value)
            return query
          },
          async maybeSingle() {
            const member = filters.get(table === 'profiles' ? 'id' : 'member_id')
            if (table === 'profiles') {
              return { data: {
                email: `${member}@example.test`,
                full_name: 'Sample recipient',
                membership_status: 'approved',
                notification_prefs: { project100CommunityReminders: member !== 'opted-out' },
              }, error: null }
            }
            expect(filters.get('group_id')).toBe(groupId)
            expect(filters.get('project100_support_groups.active')).toBe(true)
            return { data: member === 'moved' ? null : { project100_support_groups: { name: 'Lagos impact group' } }, error: null }
          },
        }
        return query
      },
    })
    sendTransactionalEmail.mockResolvedValue({ ok: true })

    const response = await POST(new NextRequest('http://localhost:3000/api/internal/email-outbox/process', {
      method: 'POST',
      headers: { authorization: 'Bearer local-worker-test' },
    }))

    expect(await response.json()).toEqual({ claimed: 3, sent: 1, deferred: 2 })
    expect(sendTransactionalEmail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      to: 'current@example.test',
      idempotencyKey: 'current',
      text: expect.stringContaining(`https://console.top100afl.com/dashboard/me/project100-scholarship/groups/${groupId}`),
    }))
    if (announcement) expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({
      subject: 'Meetup', html: expect.stringContaining('Come to the &lt;school&gt;.'),
      text: expect.stringContaining('/reminders'),
    }))
  })
})
