import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ db: vi.fn(), user: vi.fn(), admin: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: mocks.db }))
vi.mock('@/lib/api/require-admin', () => ({ requireAdmin: mocks.admin }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: mocks.user }))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => ({ success: true }), RATE_LIMITS: { QUERY: {} } }))
import { POST as member } from '@/app/api/member/award/delivery-assistance/route'
import { POST as staff } from '@/app/api/admin/delivery-assistance/route'

const id = '712deec5-2b86-4daa-97cb-5c7cbac09686'
const revision = { id, updated_at: '2026-12-02T10:00:00+00:00' }
const request = (body: object) => new NextRequest('http://localhost/api/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
function database(data: unknown) {
  const query = { update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle: async () => ({ data, error: null }) }
  mocks.db.mockReturnValue({ from: () => query })
  return query
}
beforeEach(() => {
  vi.resetAllMocks()
  mocks.user.mockResolvedValue({ id: 'member-a' })
  mocks.admin.mockResolvedValue({ user: { id: 'staff-b' } })
})
describe('assisted quote approval', () => {
  it('requires ownership, the offered state and the displayed revision to accept', async () => {
    const db = database(null)
    const response = await member(request({ action: 'accept', ...revision }))
    expect(response.status).toBe(409)
    expect(db.eq.mock.calls).toEqual([['member_id','member-a'], ['id',id], ['updated_at',revision.updated_at]])
    expect(db.in).toHaveBeenCalledWith('status', ['offered'])
  })
  it('rejects member-supplied pricing', async () => {
    expect((await member(request({ action: 'accept', ...revision, amount_minor: 10 }))).status).toBe(400)
    expect(mocks.db).not.toHaveBeenCalled()
  })
  it('looks up the accepted postal offer using the signed-in member and its revision', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'confirmed-quote-id', error: null })
    mocks.db.mockReturnValue({ rpc })
    const result = await member(request({ action: 'postal_quote', ...revision }))
    expect(await result.json()).toEqual({ deliveryId: 'confirmed-quote-id' })
    expect(rpc).toHaveBeenCalledWith('prepare_nipost_award_quote', {
      p_member: 'member-a', p_request: id, p_revision: revision.updated_at,
    })
  })
  it('stores a GUO request with the normalized Nigerian destination and chosen handoff', async () => {
    const insert = vi.fn().mockReturnValue({
      select: () => ({ single: async () => ({ data: { id }, error: null }) }),
    })
    mocks.db.mockReturnValue({ from: () => ({ insert }) })
    const response = await member(request({ action: 'request', recipient: {
      carrier: 'guo', recipientName: 'Ada Okeke', phone: '+2348012345678',
      state: 'lagos', city: 'Ikeja', address: '12 Allen Avenue', preference: 'service_centre',
    } }))
    expect(response.status).toBe(200)
    expect(insert).toHaveBeenCalledWith({ member_id: 'member-a', recipient: expect.objectContaining({
      carrier: 'guo', country: 'Nigeria', countryCode: 'NG', state: 'Lagos', preference: 'service_centre',
    }) })
  })
  it('starts GUO checkout from the member’s accepted offer instead of a submitted amount', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'confirmed-guo-quote', error: null })
    mocks.db.mockReturnValue({ rpc })
    const response = await member(request({ action: 'guo_quote', ...revision }))
    expect(await response.json()).toEqual({ deliveryId: 'confirmed-guo-quote' })
    expect(rpc).toHaveBeenCalledWith('prepare_counter_award_quote', {
      p_member: 'member-a', p_request: id, p_revision: revision.updated_at, p_provider: 'guo',
    })
    expect((await member(request({ action: 'guo_quote', ...revision, amount_minor: 10 }))).status).toBe(400)
  })
  it('binds the proposed route and full price to the staff member', async () => {
    const db = database({ id })
    const response = await staff(request({ action: 'offer', ...revision, route_description: 'Local dispatch to Iwo on Friday', amount_minor: 350000 }))
    expect(response.status).toBe(200)
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'offered', amount_minor: 350000, handled_by: 'staff-b' }))
    expect(db.eq).toHaveBeenCalledWith('status','requested')
  })
  it('requires staff access before publishing an offer', async () => {
    mocks.admin.mockResolvedValue({ error: new Response(null, { status: 403 }) })
    expect((await staff(request({}))).status).toBe(403)
    expect(mocks.db).not.toHaveBeenCalled()
  })
})
