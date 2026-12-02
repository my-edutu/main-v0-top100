import { NextRequest } from 'next/server'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from '@/lib/dev-dashboard/auth'
import { handleDemoMemberRequest } from '@/lib/dev-dashboard/handler'
import { restoreProject100Preview } from '@/lib/dev-dashboard/project100-preview'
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
      new NextRequest(`${endpoint}?group=${groupId}&report=1`, { headers }), ['project100', 'impact'], store, 'development',
    )).json()
    const view = await read(lagos)
    expect(view).toMatchObject({ checkoutEnabled: true, checkoutPreview: true, totals: { raised: { NGN: 125050, USD: 0 } } })
    expect(view.supporters).toEqual([{
      id: first.contributionId, group_id: lagos, display_name: 'Anonymous supporter', amount_minor: 125050,
      currency: 'NGN', paid_at: expect.any(String),
    }])
    expect(view.groups.find((group: { id: string }) => group.id === lagos).raised.NGN).toBe(125050)
    expect(view.myConfirmedTotal).toEqual({ NGN: 125050, USD: 0 })
    expect(await read(otherGroup)).toMatchObject({ supporters: [], myConfirmedTotal: { NGN: 0, USD: 0 } })
  })

  it('rejects a different group and disables simulated payments in production', async () => {
    const store = createDemoDashboardStore()
    store.project100Membership = { group_id: lagos, residence_country: 'Nigeria', residence_state: 'Lagos' }
    const path = ['project100', 'impact']
    expect((await handleDemoMemberRequest(checkoutRequest({ ...input, groupId: otherGroup }), path, store, 'development')).status).toBe(403)
    expect((await handleDemoMemberRequest(checkoutRequest(), path, store, 'production')).status).toBe(401)
    expect(store.project100Payments).toBeUndefined()
  })

  it('opens the same receipt and recognises a retry after a server restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'project100-preview-'))
    const file = join(dir, 'state.json')
    const path = ['project100', 'impact']
    try {
      const store = createDemoDashboardStore()
      restoreProject100Preview(store, file)
      const joinRequest = new NextRequest(endpoint, { method: 'POST', headers,
        body: JSON.stringify({ action: 'join', input: { groupId: lagos, residenceCountry: 'Nigeria', residenceState: 'Lagos' } }),
      })
      expect((await handleDemoMemberRequest(joinRequest, path, store, 'development')).ok).toBe(true)
      const preference = new NextRequest('http://localhost:3000/api/member/me', { method: 'PATCH', headers,
        body: JSON.stringify({ project100Language: 'fr' }),
      })
      expect((await handleDemoMemberRequest(preference, ['me'], store, 'development')).ok).toBe(true)
      const paid = await (await handleDemoMemberRequest(checkoutRequest(), path, store, 'development')).json()

      const restarted = createDemoDashboardStore()
      restoreProject100Preview(restarted, file)
      expect(restarted.profile.project100Language).toBe('fr')
      expect(restarted.project100Membership?.group_id).toBe(lagos)
      const receipt = new NextRequest(`${endpoint}/documents?kind=record&source=contribution&id=${paid.contributionId}`, { headers })
      const record = await handleDemoMemberRequest(receipt, [...path, 'documents'], restarted, 'development')
      expect(record.status).toBe(200)
      expect(await record.json()).toMatchObject({ entry: { record: { id: paid.contributionId, amount_minor: 125050 } } })
      expect(await (await handleDemoMemberRequest(checkoutRequest(), path, restarted, 'development')).json()).toEqual(paid)
      expect(restarted.project100Payments).toHaveLength(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
