import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  session: vi.fn(), db: vi.fn(), profile: vi.fn(), rpc: vi.fn(), membership: vi.fn(), filters: vi.fn(),
}))
vi.mock('@/lib/auth-server', () => ({ getServerSession: mocks.session }))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: mocks.db }))
vi.mock('@/lib/project100/impact/server', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/project100/impact/server')>(), impactProfile: mocks.profile,
}))

import { GET, POST } from '@/app/api/member/project100/impact/reminders/route'

const groupId = '11111111-1111-4111-8111-111111111111'
function request(method: string, body?: unknown) {
  return new NextRequest(`https://top100afl.com/api/member/project100/impact/reminders?group=${groupId}`, {
    method,
    headers: body ? { 'content-type': 'application/json', origin: 'https://top100afl.com' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
}

beforeEach(() => {
  mocks.session.mockResolvedValue({ user: { id: 'member-1' } })
  mocks.profile.mockResolvedValue({ id: 'member-1', role: 'user' })
  mocks.membership.mockResolvedValue({ data: { group_id: groupId }, error: null })
  mocks.rpc.mockResolvedValue({ error: null })
  mocks.db.mockReturnValue({
    rpc: mocks.rpc,
    from(table: string) {
      const query = {
        select: () => query,
        eq(field: string, value: string) { mocks.filters(table, field, value); return query },
        order: () => query,
        maybeSingle: mocks.membership,
        single: async () => ({ data: { notification_prefs: {} }, error: null }),
        limit: async () => ({ data: [{ id: 'my-notification' }], error: null }),
      }
      return query
    },
  })
})

afterEach(() => vi.resetAllMocks())

describe('Project100 community updates', () => {
  it('returns the member preference and scopes inbox queries to the current account and group', async () => {
    const response = await GET(request('GET'))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ groupId, isMember: true, canCompose: false, enabled: false, alerts: [{ id: 'my-notification' }] })
    expect(mocks.filters).toHaveBeenCalledWith('user_notifications', 'user_id', 'member-1')
    expect(mocks.filters).toHaveBeenCalledWith('user_notifications', 'metadata->>project100GroupId', groupId)
  })

  it('allows staff to open the composer for a group and denies nonmembers', async () => {
    mocks.membership.mockResolvedValue({ data: null, error: null })
    expect((await GET(request('GET'))).status).toBe(403)
    mocks.profile.mockResolvedValue({ id: 'member-1', role: 'admin' })
    const response = await GET(request('GET'))
    expect(await response.json()).toMatchObject({ isMember: false, canCompose: true, alerts: [] })
    expect(mocks.filters).not.toHaveBeenCalledWith('user_notifications', expect.any(String), expect.any(String))
  })

  it('does not allow member-originated broadcasts', async () => {
    expect((await POST(request('POST', { action: 'send', groupId }))).status).toBe(400)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('persists the member opt-in only for their current group', async () => {
    const response = await POST(request('POST', { action: 'preference', groupId, enabled: true }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ groupId, enabled: true })
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('merge_profile_notification_prefs', { p_profile_id: 'member-1', p_patch: { project100CommunityReminders: true } })
    mocks.membership.mockResolvedValue({ data: null, error: null })
    expect((await POST(request('POST', { action: 'preference', groupId, enabled: false }))).status).toBe(403)
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
  })
})
