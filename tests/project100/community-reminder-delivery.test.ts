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

it.each([
  ['project100_group_welcome','member','approved','/community'],
  ['project100_withdrawal_vote','guest','pending','/support'],
  ['project100_withdrawal_ready','admin','approved','?task=withdrawals'],
])('delivers %s through the authenticated worker with a private sign-in link',async (kind,role,status,path)=>{
  vi.stubEnv('EMAIL_OUTBOX_WORKER_SECRET','worker-test');
  const job={id:'job',kind,recipient_id:'person',metadata:{groupId,withdrawalId:'withdrawal'}};
  createAdminClient.mockReturnValue({
    rpc: async (name:string)=>({data:name==='claim_member_email_outbox'?[job]:null,error:null}),
    from(table:string){
      const rows:Record<string,unknown>={
        profiles:{role,email:role==='guest'?null:'person@example.test',membership_status:status,full_name:'Test donor',notification_prefs:{}},
        project100_guest_accounts:{email:'person@example.test'},
        project100_support_memberships:{project100_support_groups:{name:'Local community'}},
        project100_withdrawals:{status:kind==='project100_withdrawal_ready'?'authorized':'voting'},
        project100_withdrawal_voters:{approved:null},
      };
      const query={select:()=>query,eq:()=>query,is:()=>query,maybeSingle:async()=>({data:rows[table],error:null})};
      return query;
    },
  });
  sendTransactionalEmail.mockResolvedValue({ok:true});
  const response=await POST(new NextRequest('http://localhost/api/internal/email-outbox/process',{method:'POST',headers:{authorization:'Bearer worker-test'}}));
  expect(await response.json()).toEqual({claimed:1,sent:1,deferred:0});
  expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({to:'person@example.test',text:expect.stringContaining(path),idempotencyKey:'job'}));
});

it.each(['paid', 'pending', 'needs_review'])('emails a donor receipt only for confirmed funds (%s)', async status => {
  vi.stubEnv('EMAIL_OUTBOX_WORKER_SECRET', 'receipt-test')
  const job = { id: 'receipt-job', kind: 'project100_donation_receipt', recipient_id: 'donor', metadata: { contributionId: 'gift' } }
  const gift = { status, paid_at: '2026-12-05T12:00:00Z', amount_minor: 250000, currency: 'NGN', reference: 'AFL-P100-TEST',
    donor_name: 'Test <Contact>', payer_email: 'donor@example.invalid', organisation: 'School team', public_credit: true, anonymous: false }
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: gift, error: null }) }
  createAdminClient.mockReturnValue({ rpc: async (name: string) => ({ data: name === 'claim_member_email_outbox' ? [job] : null, error: null }), from: () => query })
  sendTransactionalEmail.mockResolvedValue({ ok: true })
  const result = await POST(new NextRequest('http://localhost/api/internal/email-outbox/process', {
    method: 'POST', headers: { authorization: 'Bearer receipt-test' },
  }))
  expect(result.status).toBe(200)
  if (status === 'paid') {
    expect(sendTransactionalEmail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      to: gift.payer_email, idempotencyKey: job.id, replyTo: 'partnership@top100afl.com',
      html: expect.stringContaining('Test &lt;Contact&gt;'), text: expect.stringContaining('AFL-P100-TEST'),
    }))
    const message = sendTransactionalEmail.mock.calls[0][0].text
    expect(message).toContain('2,500')
    expect(message).toContain('logo')
    expect(message).toContain('permission')
  } else expect(sendTransactionalEmail).not.toHaveBeenCalled()
})
