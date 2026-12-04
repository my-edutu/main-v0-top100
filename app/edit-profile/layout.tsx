import type { ReactNode } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { legacySelfServiceEnabled } from '@/lib/legacy-self-service'
import { createAdminClient } from '@/lib/supabase/server'

export default async function EditProfileLayout({ children }: { children: ReactNode }) {
  await connection()
  try {
    if (await legacySelfServiceEnabled(createAdminClient())) return children
  } catch (error) {
    console.error('Could not check profile editor availability', error)
  }

  return (
    <section className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Edit your profile</h1>
      <p className="text-zinc-600">Sign in to your member dashboard to update your awardee profile.</p>
      <Link href="/dashboard/me/profile" className="inline-flex min-h-11 items-center rounded-lg bg-zinc-950 px-5 font-medium text-white">
        Open my profile
      </Link>
    </section>
  )
}
