import { Suspense } from 'react'
import { connection } from 'next/server'
import SignInContent from './page-content'
import { getAwardeeRegisterTotals } from '@/lib/awardees/register-summary.server'
import { getImpactStats } from '@/lib/impact-content'

async function AwardeeStats() {
  const stats = getImpactStats(await getAwardeeRegisterTotals())
  return (
    <dl className="relative grid grid-cols-3 gap-6 border-t border-zinc-200/80 pt-8 tabular-nums">
      {stats.map(stat => (
        <div key={stat.key}>
          <dt className="text-xs font-medium text-zinc-500">{stat.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">{stat.value.toLocaleString('en-US')}</dd>
        </div>
      ))}
    </dl>
  )
}

export default async function SignInPage() {
  await connection()
  return <SignInContent stats={<Suspense fallback={null}><AwardeeStats /></Suspense>} />
}
