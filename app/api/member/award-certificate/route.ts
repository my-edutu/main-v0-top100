import { getCurrentUser } from '@/lib/auth-server'
import { renderAwardCertificate } from '@/lib/award-certificates/pdf'
import { createAdminClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

function unavailable(message: string, status: number) {
  return Response.json({ message }, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.id) return unavailable('Sign in to download your certificate.', 401)
  try {
    const { data: profile, error } = await createAdminClient().from('profiles')
      .select('full_name').eq('id', user.id).maybeSingle()
    if (error) throw error
    const name = profile?.full_name?.trim()
    if (!name) return unavailable('Add your full name to your profile before downloading your certificate.', 409)
    return await renderAwardCertificate(name)
  } catch {
    return unavailable('Your certificate could not be prepared. Please try again.', 503)
  }
}
