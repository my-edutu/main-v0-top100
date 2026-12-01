import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getCurrentUser, maybeSingle, renderAwardCertificate } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  maybeSingle: vi.fn(),
  renderAwardCertificate: vi.fn(),
}))

vi.mock('@/lib/auth-server', () => ({ getCurrentUser }))
vi.mock('@/lib/supabase/server', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      expect(table).toBe('profiles')
      return { select: () => ({ eq: (column: string, value: string) => {
        expect([column, value]).toEqual(['id', 'member-1'])
        return { maybeSingle }
      } }) }
    },
  }),
}))
vi.mock('@/lib/award-certificates/pdf', () => ({ renderAwardCertificate }))

import { GET } from '@/app/api/member/award-certificate/route'

describe('award certificate download', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    getCurrentUser.mockResolvedValue({ id: 'member-1' })
    maybeSingle.mockResolvedValue({ data: { full_name: 'Adéọlá Okafor' }, error: null })
    renderAwardCertificate.mockResolvedValue(new Response('%PDF-1.7', {
      headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' },
    }))
  })

  it('uses the signed-in profile name without checking payment or awardee status', async () => {
    const result = await GET()
    expect(renderAwardCertificate).toHaveBeenCalledWith('Adéọlá Okafor')
    expect(result.headers.get('Content-Type')).toBe('application/pdf')
    expect(result.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('requires a signed-in member', async () => {
    getCurrentUser.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect(renderAwardCertificate).not.toHaveBeenCalled()
  })

  it('asks for a name when the profile does not have one', async () => {
    maybeSingle.mockResolvedValue({ data: { full_name: '  ' }, error: null })
    expect((await GET()).status).toBe(409)
    expect(renderAwardCertificate).not.toHaveBeenCalled()
  })
})
