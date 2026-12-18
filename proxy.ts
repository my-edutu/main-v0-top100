import { NextResponse, type NextRequest } from 'next/server'
import { androidPlayLaunchResponse } from '@/lib/play-distribution'
import { updateSession } from '@/utils/supabase/middleware'

const DEFAULT_FORMS_DOMAIN = 'forms.top100afl.com'

function normalizeHostname(value: string | null): string {
  return (value ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
}

export async function proxy(request: NextRequest) {
  const playResponse = androidPlayLaunchResponse(request)
  if (playResponse) return playResponse

  const sessionResponse = await updateSession(request)
  const configuredDomain = (process.env.FORMS_PORTAL_DOMAIN || DEFAULT_FORMS_DOMAIN)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
  const requestHost = normalizeHostname(request.headers.get('host'))

  if (!requestHost || requestHost !== configuredDomain) return sessionResponse

  const { pathname } = request.nextUrl
  if (
    pathname.startsWith('/api/') || pathname.startsWith('/_next/') ||
    pathname === '/forms' || pathname.startsWith('/forms/')
  ) {
    return sessionResponse
  }

  const destination = request.nextUrl.clone()
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  if (normalizedPath === '/') {
    destination.pathname = '/forms'
    const rewrite = NextResponse.rewrite(destination)
    sessionResponse.cookies.getAll().forEach((cookie) => rewrite.cookies.set(cookie))
    return rewrite
  }
  destination.pathname = `/forms${normalizedPath}`
  const rewrite = NextResponse.rewrite(destination)
  sessionResponse.cookies.getAll().forEach((cookie) => rewrite.cookies.set(cookie))
  return rewrite
}

export const config = {
  // Preserve the session, role, onboarding and request integrity middleware's
  // existing route coverage while moving to Next.js 16's proxy convention.
  matcher: [
    '/api/member/:path*',
    '/api/admin/:path*',
    '/((?!api|og|_next/static|_next/image|favicon.ico).*)',
  ],
}
