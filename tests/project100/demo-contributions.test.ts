import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from '@/lib/dev-dashboard/auth'
import { handleDemoMemberRequest } from '@/lib/dev-dashboard/handler'
import { createDemoDashboardStore } from '@/lib/dev-dashboard/store'

const lagos = '00000000-0000-4000-8000-000000000025'
const otherGroup = '00000000-0000-4000-8000-000000000026'
const endpoint = 'http://localhost:3000/api/member/project100/impact'
const headers = { host: 'localhost:3000', cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}` }
const input = {
  groupId: lagos, amount: '1250.50', currency: 'NGN', attribution: 'personal', anonymous: true,
  idempotencyKey: '00000000-0000-4000-8000-000000000123',
}

function checkoutRequest(contribution = input) {
  return new NextRequest(endpoint, { method: 'POST', headers, body: JSON.stringify({ action: 'checkout', input: contribution }) })
}

describe('Project100 local checkout preview', () => {
  it('records the exact custom amount once and exposes only public attribution in the group list', async () => {
    const store = createDemoDashboardStore()
    store.project100Membership = { group_id: lagos, residence_country: 'Nigeria', residence_state: 'Lagos' }
    const checkout = (contribution = input) => handleDemoMemberRequest(checkoutRequest(contribution), ['project100', 'impact'], store, 'development')
    const first = await (await checkout()).json()
    expect(first).toMatchObject({ status: 'paid' })
    expect(first).not.toHaveProperty('checkoutUrl')
    expect(await (await checkout()).json()).toEqual(first)
    expect((await checkout({ ...input, amount: '3000' })).status).toBe(409)

    const read = async (groupId: string) => (await handleDemoMemberRequest(
      new NextRequest(`${endpoint}?group=${groupId}`, { headers }), ['project100', 'impact'], store, 'development',
    )).json()
    const view = await read(lagos)
    expect(view).toMatchObject({ checkoutEnabled: true, checkoutPreview: true, totals: { raised: { NGN: 125050, USD: 0 } } })
    expect(view.supporters).toEqual([{
      id: first.contributionId, group_id: lagos, display_name: 'Anonymous supporter', amount_minor: 125050,
      currency: 'NGN', paid_at: expect.any(String),
    }])
    expect(view.groups.find((group: { id: string }) => group.id === lagos).raised.NGN).toBe(125050)
    expect((await read(otherGroup)).supporters).toEqual([])
  })

  it('rejects a different group and disables simulated payments in production', async () => {
    const store = createDemoDashboardStore()
    store.project100Membership = { group_id: lagos, residence_country: 'Nigeria', residence_state: 'Lagos' }
    const path = ['project100', 'impact']
    expect((await handleDemoMemberRequest(checkoutRequest({ ...input, groupId: otherGroup }), path, store, 'development')).status).toBe(403)
    expect((await handleDemoMemberRequest(checkoutRequest(), path, store, 'production')).status).toBe(401)
    expect(store.project100Payments).toBeUndefined()
  })
})
