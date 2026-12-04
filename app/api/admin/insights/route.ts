import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/api/require-admin'
import { loadPlatformInsights } from '@/lib/admin/platform-insights'
import { createAdminClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request)
  if ('error' in admin) return admin.error

  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    const data = await loadPlatformInsights(createAdminClient())
    if ([data.awardees, data.posts, data.events, data.videos, data.accounts].some(source => source !== null)) {
      return NextResponse.json(data, { headers })
    }
  } catch (error) {
    console.error('Could not load platform insights', error)
  }
  return NextResponse.json({ message: 'Platform totals are unavailable.' }, { status: 503, headers })
}
