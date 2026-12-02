import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

import { createAdminClient } from '@/lib/supabase/server'
import { trackActiveAwardDeliveries } from '@/lib/awards/delivery/tracking-worker'

export const runtime = 'nodejs'
export const maxDuration = 60

function authorized(request: NextRequest) {
  const expected = Buffer.from(process.env.CRON_SECRET ?? '')
  const received = Buffer.from(request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '')
  return Boolean(expected.length && expected.length === received.length && timingSafeEqual(expected, received))
}

/** Dokploy cron entry point for best-effort carrier tracking refreshes. */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 })
  try {
    const result = await trackActiveAwardDeliveries(createAdminClient())
    return NextResponse.json(result, { status: result.errors || result.skipped ? 503 : 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[award-delivery-tracking] worker failed', error instanceof Error ? error.message : 'Unknown error')
    return NextResponse.json({ message: 'Award delivery tracking unavailable.' }, { status: 503 })
  }
}
