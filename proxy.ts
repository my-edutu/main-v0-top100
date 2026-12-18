import { NextResponse, type NextRequest } from 'next/server'

const DEFAULT_FORMS_DOMAIN = 'forms.top100afl.com'

function normalizeHostname(value: string | null): string {
  return (value ?? '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
}

export function proxy(request: NextRequest) {
  const configuredDomain = (process.env.FORMS_PORTAL_DOMAIN || DEFAULT_FORMS_DOMAIN)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
  const requestHost = normalizeHostname(request.headers.get('host'))

  if (!requestHost || requestHost !== configuredDomain) return NextResponse.next()

  const { pathname } = request.nextUrl
  if (pathname.startsWith('/api/') || pathname.startsWith('/_next/') || pathname === '/forms' || pathname.startsWith('/forms/')) {
    return NextResponse.next()
  }

  const destination = request.nextUrl.clone()
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  if (normalizedPath === '/') {
    destination.pathname = '/forms'
    return NextResponse.rewrite(destination)
  }
  destination.pathname = `/forms${normalizedPath}`
  return NextResponse.rewrite(destination)
}

export const config = {
  matcher: ['/((?!api/|_next/|.*\\..*).*)'],
}
