import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { ogMetadata } from '@/lib/og'
import { pageOg } from '@/lib/og-pages'

// The page below is a client component and cannot export metadata itself.
export const metadata: Metadata = {
  title: 'Claim Your Awardee Profile',
  description: 'Find your Top100 Africa Future Leaders awardee record and claim your profile using your registered email address or an invitation from the team.',
  ...ogMetadata(pageOg('/signup'), { url: '/signup' }),
}

export default function SignupLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
