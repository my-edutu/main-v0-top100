import type { ReactNode } from 'react'

import { requireSignedInAwardeeAccess } from '@/lib/awards/access-server'

export const dynamic = 'force-dynamic'

export default async function AwardDeliveryLayout({ children }: { children: ReactNode }) {
  // The page explains the award-payment prerequisite and keeps a handoff
  // draft actionable. API writes and checkout still enforce confirmed award
  // payment server-side.
  await requireSignedInAwardeeAccess('/dashboard/me/award/delivery')
  return children
}
