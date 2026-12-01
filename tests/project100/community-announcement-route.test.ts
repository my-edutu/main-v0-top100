import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ admin: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/api/require-admin', () => ({ requireAdmin: mocks.admin }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }))
import { POST } from '@/app/api/admin/project100/impact/announcements/route'

const draft = {
  groupId: '11111111-1111-4111-8111-111111111111', requestId: '22222222-2222-4222-8222-222222222222',
  audienceVersion: '0123456789abcdef0123456789abcdef', subject: 'Group meetup', message: 'Meet at noon.', inApp: false, email: true,
}

function request(body: unknown, origin = 'https://top100afl.com') {
  return new NextRequest('https://top100afl.com/api/admin/project100/impact/announcements', {
    method: 'POST', headers: { origin, cookie: 'fixture=1' }, body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.admin.mockResolvedValue({ user: { id: 'current-admin' } })
  mocks.rpc.mockResolvedValue({ data: { notified: 0, queued: 1 }, error: null })
})

describe('Project100 admin announcement route', () => {
  it('blocks cross-origin mutations and non-admins before queuing', async () => {
    expect((await POST(request(draft, 'https://other.example'))).status).toBe(403)
    mocks.admin.mockResolvedValue({ error: new Response(null, { status: 403 }) })
    expect((await POST(request(draft))).status).toBe(403)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('accepts email alone and resolves the recipient list server-side', async () => {
    expect((await POST(request({ ...draft, recipientId: 'unsubscribed-member' }))).status).toBe(400)
    expect((await POST(request({ ...draft, email: false }))).status).toBe(400)
    const response = await POST(request(draft))
    expect(response.status).toBe(201)
    const { groupId, ...input } = draft
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('project100_community_announcement', {
      p_actor: 'current-admin', p_group: groupId, p_input: input, p_preview: false,
    })
  })
})
