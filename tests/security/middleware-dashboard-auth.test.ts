import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from '@/lib/dev-dashboard/auth'
import { project100GuestCookie } from '@/lib/project100/guest-access'
import { project100Path } from '@/lib/project100/impact/navigation'
import { updateSession } from '@/utils/supabase/middleware'

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getClaims: async () => ({ data: { claims: null }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      signOut: async () => ({ error: null }),
    },
  }),
}))

function dashboardRequest(cookieValue?: string) {
  const headers = new Headers({ host: 'localhost:3000' })
  if (cookieValue !== undefined) {
    headers.set('cookie', `${DEV_DASHBOARD_COOKIE}=${cookieValue}`)
  }
  return new NextRequest('http://localhost:3000/dashboard/messages?tab=unread', { headers })
}

function memberApiRequest(
  cookieValue: string,
  origin = 'http://localhost:3000',
  method = 'GET',
) {
  return new NextRequest('http://localhost:3000/api/member/me', {
    method,
    headers: {
      host: 'localhost:3000',
      cookie: `${DEV_DASHBOARD_COOKIE}=${cookieValue}`,
      origin,
    },
  })
}

describe('dashboard middleware authentication boundary', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('redirects a placeholder-key dashboard request without a demo cookie', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const response = await updateSession(dashboardRequest())

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/login?redirect=%2Fdashboard%2Fmessages',
    )
  })

  it('only opens the Project100 shell for a separate guest session cookie', async () => {
    const guest = (path: string) => new NextRequest(`http://localhost:3000${path}`, {
      headers: { cookie: `${project100GuestCookie}=${'A'.repeat(43)}` },
    })
    expect((await updateSession(guest(project100Path))).headers.get('x-middleware-next')).toBe('1')
    expect((await updateSession(guest(project100Path + '/groups'))).headers.get('x-middleware-next')).toBe('1')
    expect((await updateSession(new NextRequest(`http://localhost:3000${project100Path}/groups`))).headers.get('location'))
      .toBe('http://localhost:3000/project100/join?mode=sign-in&next=' + encodeURIComponent(project100Path + '/groups'))
    for (const path of ['/dashboard', '/dashboard/messages', project100Path + '-other', '/admin/project100-scholarship']) {
      expect((await updateSession(guest(path))).status).toBe(307)
    }
  })

  it('serves public award illustrations without requiring a dashboard session', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const response = await updateSession(
      new NextRequest('http://localhost:3000/dashboard/award/address.webp'),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-next')).toBe('1')
  })

  it('admits and rewrites requests with the exact demo cookie', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const dashboard = await updateSession(dashboardRequest(DEV_DASHBOARD_COOKIE_VALUE))
    expect(dashboard.status).toBe(200)
    expect(dashboard.headers.get('x-middleware-next')).toBe('1')

    const memberApi = await updateSession(memberApiRequest(DEV_DASHBOARD_COOKIE_VALUE))
    expect(memberApi.status).toBe(200)
    expect(memberApi.headers.get('x-middleware-rewrite')).toBe(
      'http://localhost:3000/api/dev-dashboard/me',
    )
  })

  it('redirects a placeholder-key dashboard request with an invalid demo cookie', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const response = await updateSession(dashboardRequest('forged-demo-cookie'))

    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/login?redirect=%2Fdashboard%2Fmessages',
    )
  })

  it('rejects cross-origin cookie-authenticated member mutations before routing', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const request = memberApiRequest(
      DEV_DASHBOARD_COOKIE_VALUE,
      'https://attacker.example',
      'PATCH',
    )
    const response = await updateSession(request)

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ message: 'Cross-origin request blocked.' })
  })

  it('rejects cross-origin cookie-authenticated admin mutations before routing', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'placeholder-local-dev-key')

    const response = await updateSession(
      new NextRequest('http://localhost:3000/api/admin/opportunities', {
        method: 'POST',
        headers: {
          cookie: 'sb-auth=token',
          origin: 'https://attacker.example',
        },
      }),
    )

    expect(response.status).toBe(403)
  })
})
