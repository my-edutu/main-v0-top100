import type { NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { nipostApiConfigured, verifyNipostApiAccess } from '@/lib/courier/nipost-api.server'

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request)
  if ('error' in auth) return auth.error
  const headers = { 'Cache-Control': 'private, no-store' }
  if (!nipostApiConfigured()) return Response.json({ status: 'not_configured' }, { headers })
  try {
    if (await verifyNipostApiAccess()) return Response.json({ status: 'connected' }, { headers })
  } catch {
    // Return a safe status for operators. Never expose account or credential data.
  }
  return Response.json({ status: 'unverified' }, { headers })
}
