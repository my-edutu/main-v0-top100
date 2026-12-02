import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { hasValidDemoSession } from '@/lib/dev-dashboard/auth'
import { rejectCrossOriginMutation } from '@/lib/security/same-origin'
import { isAdminRole, parseRole } from '@/lib/types/roles'
import { onboardingComplete } from '@/lib/dashboard/onboarding'
import { isProject100DashboardPath, isProject100ImpactPath, isProject100Token, project100AccountEndpoint, project100GuestCookie, project100SignInFor } from '@/lib/project100/guest-access'

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Look up the user's app role in the profiles table using the service role key.
 * Used only for /admin route protection; bypasses RLS so the answer is
 * authoritative regardless of row-level policies.
 */
async function getRoleFromDatabase(userId: string): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey || !userId) return null

  try {
    const res = await fetch(
      `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=role`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      }
    )
    if (!res.ok) return null
    const rows = await res.json()
    return rows?.[0]?.role ?? null
  } catch {
    return null
  }
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // These are immutable files under public/. Their directory name overlaps
  // the protected dashboard route, so they must bypass session redirects.
  if (/^\/dashboard\/award\/(?:address|review|tracking)\.webp$/.test(pathname)) {
    return NextResponse.next({ request })
  }

  if (
    (pathname.startsWith('/api/member/') || pathname.startsWith('/api/admin/')) &&
    MUTATION_METHODS.has(request.method)
  ) {
    const rejection = rejectCrossOriginMutation(request)
    if (rejection) return rejection
  }

  // Local interactive dashboard demo. This guard independently requires both
  // NODE_ENV=development and a loopback Host header, so the cookie has no
  // meaning in preview/staging/production even if it is copied there.
  const guestCookiePresent = isProject100Token(request.cookies.get(project100GuestCookie)?.value)
  const guestApi = guestCookiePresent && (pathname === project100AccountEndpoint || isProject100ImpactPath(pathname))
  if (hasValidDemoSession(request) && !guestApi) {
    if (pathname.startsWith('/api/member/')) {
      const url = request.nextUrl.clone()
      url.pathname = pathname.replace(/^\/api\/member\//, '/api/dev-dashboard/')
      return NextResponse.rewrite(url)
    }
    if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
      return NextResponse.next({ request })
    }
  }

  // The Project100 shell verifies this opaque session through its account
  // endpoint. The cookie is ignored for every Top100 page and API.
  if ((isProject100DashboardPath(pathname) && guestCookiePresent) || (guestApi && !request.headers.has('authorization'))) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value }) => supabaseResponse.cookies.set(name, value))
        },
      },
    }
  )

  // IMPORTANT: Avoid writing any logic between createServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: Don't remove getClaims()
  const { data } = await supabase.auth.getClaims()

  const user = data?.claims

  // SECURITY: Check session expiration
  if (user) {
    const { data: sessionData } = await supabase.auth.getSession()
    const session = sessionData?.session

    if (session) {
      // Check if session is expired or about to expire
      const expiresAt = session.expires_at
      if (expiresAt) {
        const expirationTime = expiresAt * 1000 // Convert to milliseconds
        const now = Date.now()
        const timeUntilExpiry = expirationTime - now

        // If session expired or expires in less than 5 minutes, force re-authentication
        if (timeUntilExpiry <= 0) {
          console.log('[Security] Session expired, forcing logout')

          // Clear session
          await supabase.auth.signOut()

          // Redirect to the sign-in page matching the area they were in
          const url = request.nextUrl.clone()
          url.pathname = request.nextUrl.pathname.startsWith('/admin') ? '/admin/login' : '/login'
          url.searchParams.set('reason', 'expired')
          url.searchParams.set('redirect', request.nextUrl.pathname)
          return NextResponse.redirect(url)
        } else if (timeUntilExpiry < 5 * 60 * 1000 && request.nextUrl.pathname.startsWith('/admin')) {
          // Session expiring soon (< 5 minutes) for admin users - log warning
          console.warn('[Security] Admin session expiring in', Math.floor(timeUntilExpiry / 1000 / 60), 'minutes')
        }
      }
    }
  }

  // Protect admin routes: require authentication AND an admin role.
  // /admin/login is exempt — it only forwards to the admin sign-in screen.
  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = '/admin/login'
      url.search = ''
      url.searchParams.set('redirect', pathname)
      return NextResponse.redirect(url)
    }

    // Role check: trust the JWT claim (app_metadata is service-role writable
    // only), fall back to the profiles table when the claim is absent.
    let role = parseRole((user as any).app_metadata?.role)
    if (!isAdminRole(role)) {
      role = parseRole(await getRoleFromDatabase((user as any).sub))
    }

    if (!isAdminRole(role)) {
      console.warn('[Security] Non-admin user attempted to access', pathname)
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      url.search = ''
      return NextResponse.redirect(url)
    }
  }

  if (!user && request.nextUrl.pathname.startsWith('/dashboard')) {
    if (isProject100DashboardPath(pathname)) {
      return NextResponse.redirect(new URL(project100SignInFor(pathname + request.nextUrl.search), request.url))
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('redirect', request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  if (user && (pathname.startsWith('/dashboard') || pathname.startsWith('/api/member/'))) {
    const allowed = ['/api/member/me', '/api/member/onboarding', '/api/member/uploads', '/api/member/avatar']
    // Contact acknowledgement is independent of award onboarding. The handler
    // still verifies the signed-in recipient and fresh email proof itself.
    const isContactConfirmation = /^\/api\/member\/contact-confirmation\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)
    if (!allowed.includes(pathname) && !isContactConfirmation) {
      // Match /api/member/me: read only this authenticated user's preferences
      // authoritatively, independent of profile RLS visibility.
      let profile: { notification_prefs?: Record<string, unknown> } | undefined
      try {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!url || !key) throw new Error('Profile lookup unavailable')
        const result = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.sub)}&select=notification_prefs`, {
          headers: { apikey: key, Authorization: `Bearer ${key}` },
          cache: 'no-store',
        })
        if (!result.ok) throw new Error('Profile lookup unavailable')
        profile = (await result.json())[0]
      } catch {
        const response = NextResponse.json({ message: 'Your profile status could not be checked. Please retry.' }, { status: 503 })
        supabaseResponse.cookies.getAll().forEach(cookie => response.cookies.set(cookie))
        return response
      }
      if (!onboardingComplete(profile?.notification_prefs)) {
        if (pathname.startsWith('/api/member/')) return NextResponse.json({ message: 'Complete your profile setup first.', onboardingRequired: true }, { status: 403 })
        if (pathname !== '/dashboard/onboarding') {
          const url = request.nextUrl.clone(); url.pathname = '/dashboard/onboarding'; url.search = ''
          const response = NextResponse.redirect(url)
          supabaseResponse.cookies.getAll().forEach(cookie => response.cookies.set(cookie))
          return response
        }
      }
    }
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
  // creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse
}
