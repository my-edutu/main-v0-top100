import { existsSync } from 'node:fs'
import path from 'node:path'
import meritList from '@/private/awardees/merit-list-2025.json'
import { NextRequest, NextResponse } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET as listAwardees } from '@/app/api/awardees/route'
import { GET as getAwardee } from '@/app/api/awardees/[id]/route'
import { GET as listEvents } from '@/app/api/events/route'
import { GET as insights } from '@/app/api/admin/insights/route'
import { GET as editSearch } from '@/app/api/awardees/search/route'
import { POST as verifyEditor } from '@/app/api/awardees/verify-email/route'

const mocks = vi.hoisted(() => ({
  publicClient: vi.fn(), adminClient: vi.fn(), guard: vi.fn(), enabled: vi.fn(), cookie: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.publicClient, createAdminClient: mocks.adminClient }))
vi.mock('@/lib/api/require-admin', () => ({ requireAdmin: mocks.guard }))
vi.mock('@/lib/legacy-self-service', () => ({ legacySelfServiceEnabled: mocks.enabled }))
vi.mock('@/lib/api/awardee-session', () => ({ setAwardeeSessionCookie: mocks.cookie }))
vi.mock('@/lib/rate-limit', () => ({
  getClientIdentifier: () => 'fixture', RATE_LIMITS: { AUTH: {} }, checkRateLimit: () => ({ success: true }),
}))
vi.mock('@/lib/homepage-feed', () => ({ getHomepageEvents: () => { throw new Error('Unexpected public fallback') } }))

const url = (path: string) => new NextRequest('http://localhost' + path)
const context = { params: Promise.resolve({ id: '123' }) }

function query(result: { data: unknown; error: unknown }) {
  const settled = Promise.resolve(result)
  const builder = {
    from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue(result), single: vi.fn().mockResolvedValue(result),
    then: settled.then.bind(settled),
  }
  return builder
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.guard.mockResolvedValue({ error: NextResponse.json({ message: 'Sign in' }, { status: 401 }) })
})

it('serves public lists and detail from visible directory fields with the ordinary client', async () => {
  const db = query({ data: [], error: null })
  mocks.publicClient.mockResolvedValue({ from: (name: string) => db.from(name) })
  expect((await listAwardees(url('/api/awardees'))).status).toBe(200)
  db.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
  expect((await getAwardee(url('/api/awardees/123'), context)).status).toBe(404)
  expect(db.from.mock.calls).toEqual([['awardee_directory'], ['awardee_directory']])
  expect(db.eq.mock.calls).toContainEqual(['is_public', true])
  for (const [fields] of db.select.mock.calls) {
    expect(fields).toContain('id:awardee_id')
    expect(fields).not.toMatch(/\*|email|metadata|phone|social_links/)
  }
  expect(mocks.adminClient).not.toHaveBeenCalled()
})

it('requires staff authorization before opening any full registry or reporting query', async () => {
  for (const status of [401, 403]) {
    mocks.guard.mockResolvedValue({ error: NextResponse.json({}, { status }) })
    expect((await listEvents(url('/api/events?scope=admin'))).status).toBe(status)
    expect((await listAwardees(url('/api/awardees?scope=admin'))).status).toBe(status)
    expect((await getAwardee(url('/api/awardees/123?admin=true'), context)).status).toBe(status)
    expect((await insights(url('/api/admin/insights'))).status).toBe(status)
  }
  expect(mocks.adminClient).not.toHaveBeenCalled()
})

it('signals when the staff event registry fails', async () => {
  mocks.guard.mockResolvedValue({ user: { id: 'staff' } })
  mocks.adminClient.mockReturnValue(query({ data: null, error: { code: 'NS' } }))
  expect((await listEvents(url('/api/events?scope=admin'))).status).toBe(503)
})

it('checks the self-service setting before searching for editable profiles', async () => {
  const db = query({ data: [], error: null })
  mocks.adminClient.mockReturnValue(db)
  mocks.enabled.mockResolvedValue(false)
  expect((await editSearch(url('/api/awardees/search?q=Ada'))).status).toBe(404)
  expect(db.from).not.toHaveBeenCalled()
})

it('prefills only editable fields after the opted-in editor verifies the profile', async () => {
  mocks.enabled.mockResolvedValue(true)
  mocks.adminClient.mockReturnValue(query({ data: {
    id: '123', email: 'owner@example.test', name: 'Ada', bio: 'Profile biography',
    metadata: { private: true }, social_links: { linkedin: 'https://linkedin.com/in/example' },
  }, error: null }))
  const verify = (email: string) => verifyEditor(new NextRequest('http://localhost/api/awardees/verify-email', {
    method: 'POST', body: JSON.stringify({ awardeeId: '123', email }),
  }))
  const wrong = await verify('different@example.test')
  expect(wrong.status).toBe(403)
  expect(await wrong.json()).not.toHaveProperty('profile')
  expect(mocks.cookie).not.toHaveBeenCalled()
  const { profile } = await (await verify('owner@example.test')).json()
  expect(profile).toMatchObject({ id: '123', name: 'Ada', bio: 'Profile biography', social_links: { linkedin: 'https://linkedin.com/in/example' } })
  expect(profile).not.toHaveProperty('email')
  expect(profile).not.toHaveProperty('metadata')
  expect(mocks.cookie).toHaveBeenCalledOnce()
})

it('publishes only approved merit-list fields and keeps the workbook off the site', () => {
  const workbook = 'top100 Africa future Leaders 2025.xlsx'
  expect(existsSync(path.join('public', workbook))).toBe(false)
  expect(meritList).toHaveLength(418)
  for (const row of meritList) {
    expect(Object.keys(row).sort()).toEqual(['cgpa', 'country', 'department', 'featured', 'name'])
    expect(row.name.trim()).not.toBe('')
  }
  expect(JSON.stringify(meritList)).not.toMatch(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)
})
