import { describe, expect, it, vi, beforeEach } from 'vitest'

const services = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  checkAccess: vi.fn(),
  getResponse: vi.fn(),
  save: vi.fn(),
}))

vi.mock('@/lib/auth-server', () => ({ getCurrentUser: services.getCurrentUser }))
vi.mock('@/lib/festival/access', () => ({ checkFestivalAwardeeAccess: services.checkAccess }))
vi.mock('@/lib/festival/responses', () => ({
  getFestivalResponse: services.getResponse, saveFestivalResponse: services.save,
}))
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: async () => ({ success: true }), createRateLimitResponse: vi.fn(), RATE_LIMITS: { AUTH: {} },
}))

import { POST } from '@/app/api/member/festival-rsvp/route'

const address = {
  recipient: 'Amina Kamau', phone: '+254712345678', country: 'KE',
  city: 'Nairobi', region: 'Nairobi County', address: '10 Example Street', postalCode: '',
}

function submit(payload: unknown) {
  return POST(new Request('http://localhost/api/member/festival-rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }))
}

describe('International award dispatch requests', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    services.getCurrentUser.mockResolvedValue({ id: 'member-1' })
    services.checkAccess.mockResolvedValue(null)
    services.save.mockImplementation(async (_id, { dispatch }) => ({ pickup: 'dispatch', dispatch }))
  })

  it('saves the address on the signed-in awardee’s existing dispatch record', async () => {
    const response = await submit({ internationalDispatch: address })
    expect(response.status).toBe(200)
    const dispatch = { ...address, country: 'Kenya' }
    expect(services.save).toHaveBeenCalledWith('member-1', { dispatch })
    expect(await response.json()).toEqual({ response: { pickup: 'dispatch', dispatch } })
  })

  it.each(['Nigeria', 'NG', 'Unknown'])('rejects %s for international requests', async country => {
    expect((await submit({ internationalDispatch: { ...address, country } })).status).toBe(400)
    expect(services.save).not.toHaveBeenCalled()
  })

  it('keeps Nigerian manual dispatch requests available', async () => {
    const dispatch = { ...address, country: 'Nigeria', phone: '+2348031234567', city: 'Lagos' }
    expect((await submit({ dispatch })).status).toBe(200)
    expect(services.save).toHaveBeenCalledWith('member-1', { dispatch })
  })

  it('saves Iwo as the doorstep destination and records Osogbo separately', async () => {
    const iwoDispatch = { ...address, country: 'Nigeria', region: 'Osun', city: 'Iwo', phone: '+2348031234567' }
    const response = await submit({ iwoDispatch })
    expect(response.status).toBe(200)
    expect(services.save).toHaveBeenCalledWith('member-1', {
      dispatch: { ...iwoDispatch, requestType: 'iwo-doorstep' },
    })
  })

  it('rejects a different destination for the Iwo doorstep route', async () => {
    const iwoDispatch = { ...address, country: 'Nigeria', region: 'Osun', city: 'Osogbo' }
    expect((await submit({ iwoDispatch })).status).toBe(400)
    expect(services.save).not.toHaveBeenCalled()
  })
})
