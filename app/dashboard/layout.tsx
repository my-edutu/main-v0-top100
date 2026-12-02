import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { project100GuestCookie } from '@/lib/project100/guest-access'

import { DashboardShell } from './_components/dashboard-shell'
import { Project100LanguageProvider } from './_components/project100/language'
import { DashboardBadgeProvider } from './_providers/dashboard-badges'
import { DashboardMemberProvider } from './_providers/dashboard-member'

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const hasProject100Cookie = (await cookies()).has(project100GuestCookie)
  return (
    <DashboardMemberProvider hasProject100Cookie={hasProject100Cookie}>
      <DashboardBadgeProvider>
        <Project100LanguageProvider>
          <DashboardShell>{children}</DashboardShell>
        </Project100LanguageProvider>
      </DashboardBadgeProvider>
    </DashboardMemberProvider>
  )
}
