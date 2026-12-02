'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { usePathname, useRouter } from 'next/navigation'

import { finishDashboardOnboarding } from '@/lib/dashboard/onboarding'
import { fetchMemberHubState, type MemberNotification, type MemberProfile } from '@/lib/member-hub'
import { isProject100DashboardPath, project100AccountEndpoint, project100SignInFor, project100SignInPath } from '@/lib/project100/guest-access'
import dynamic from 'next/dynamic'
import { DashboardLoading } from '../_components/dashboard-loading'
const Onboarding = dynamic(() => import('../_components/onboarding').then(module => module.Onboarding), { loading: () => <DashboardLoading label="Opening your welcome" /> })
const Top100MomentGate = dynamic(() => import('../_components/top100-moment').then(module => module.Top100MomentGate), { loading: () => <DashboardLoading label="Loading your dashboard" /> })

type DashboardMemberContextValue = {
  member: MemberProfile
  notifications: MemberNotification[]
  loadedAt: number
  replaceNotifications: (notifications: MemberNotification[]) => void
  replaceMember: (member: MemberProfile) => void
  refreshMember: () => Promise<void>
  dashboardVisitReady: boolean
}

const DashboardMemberContext = createContext<DashboardMemberContextValue | null>(null)

export function DashboardMemberProvider({ children, hasProject100Cookie = false }: { children: ReactNode; hasProject100Cookie?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const [member, setMember] = useState<MemberProfile | null>(null)
  const [notifications, setNotifications] = useState<MemberNotification[]>([])
  const [loadedAt, setLoadedAt] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [recordedVisitMemberId, setRecordedVisitMemberId] = useState<string | null>(null)
  const [replayingWelcome, setReplayingWelcome] = useState(false)
  const [welcomeReplayError, setWelcomeReplayError] = useState('')
  const replaceMember = useCallback((nextMember: MemberProfile) => {
    setMember(nextMember)
    setError('')
  }, [])
  const completeOnboarding = useCallback((nextMember: MemberProfile) => {
    finishDashboardOnboarding(nextMember, replaceMember, destination => {
      router.replace(destination)
    })
  }, [replaceMember, router])

  const refreshMember = useCallback(async () => {
    setLoading(true)

    try {
      if (hasProject100Cookie && isProject100DashboardPath(window.location.pathname)) {
        const response = await fetch(project100AccountEndpoint, { cache: 'no-store' })
        if (response.ok) {
          const { member: guest } = await response.json() as { member: MemberProfile }
          setMember(guest)
          setNotifications([])
          setLoadedAt(Date.now())
          setError('')
          return
        }
        if (response.status === 401) {
          window.location.replace(project100SignInFor(window.location.pathname + window.location.search))
          return
        }
        throw new Error('Could not load your Project100 account.')
      }
      const state = await fetchMemberHubState()
      setNotifications(state.notifications)
      const currentMember = state.members.find(
        (candidate) => candidate.id === state.currentMemberId,
      )

      if (!currentMember) {
        throw new Error('We could not find your member profile.')
      }

      setMember(currentMember)
      setLoadedAt(Date.now())
      setError('')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'We could not load your member profile.',
      )
      throw cause
    } finally {
      setLoading(false)
    }
  }, [hasProject100Cookie])

  useEffect(() => {
    void refreshMember().catch(() => undefined)
  }, [refreshMember])

  useEffect(() => {
    if (!member?.onboardingCompletedAt || member.project100Guest) return
    let cancelled = false
    void fetch('/api/member/visits', { method: 'POST' }).then(async response => {
      if (!response.ok) return
      const data = await response.json()
      if (!cancelled) setMember(current => current ? { ...current, dashboardLoginCount: data.count } : current)
    }).catch(() => undefined).finally(() => {
      if (!cancelled) setRecordedVisitMemberId(member.id)
    })
    return () => { cancelled = true }
  }, [member?.id, member?.onboardingCompletedAt, member?.project100Guest])

  if (loading && !member && !error) {
    return (
      <DashboardLoading fullScreen label="Loading your member dashboard" />
    )
  }

  if (!member) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-[#faf8f3] px-5 py-10 text-[#171412]">
        <section className="w-full max-w-sm rounded-[22px] bg-white px-6 py-8 text-center sm:px-9" aria-labelledby="dashboard-load-error">
          <svg className="mx-auto h-[88px] w-[112px]" viewBox="0 0 112 88" fill="none" aria-hidden="true">
            <ellipse cx="56" cy="47" rx="53" ry="37" fill="#fff4cf" />
            <rect x="16" y="12" width="71" height="55" rx="10" fill="#fffcf2" stroke="#9c7645" strokeWidth="1.5" />
            <path d="M16 26h71" stroke="#9c7645" strokeWidth="1.5" />
            <path d="M24 19h.01m5 0h.01m5 0h.01" stroke="#9c7645" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="24" y="35" width="21" height="23" rx="3" fill="#f4e6c5" />
            <path d="M51 37h23m-23 8h15m-15 8h10" stroke="#d2b68a" strokeWidth="2" strokeLinecap="round" />
            <circle cx="83" cy="59" r="20" fill="#ffda44" stroke="#fffcf2" strokeWidth="3" />
            <path d="M74 57a9 9 0 1 1 1.5 7m-1.5-7v-6m0 6h6" stroke="#754822" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div role="alert">
            <h1 id="dashboard-load-error" className="mt-4 text-2xl font-semibold leading-tight tracking-[-0.035em]">Your dashboard couldn’t load</h1>
            <p className="mt-2 text-sm leading-6 text-[#625b52]">
              {error || 'Please try loading your dashboard again.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshMember().catch(() => undefined)}
            disabled={loading}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-[12px] bg-[#ffdf45] px-5 text-sm font-semibold text-[#211c03] hover:bg-[#f2d033] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#816500] disabled:opacity-65"
          >
            {loading ? 'Retrying…' : 'Retry dashboard'}
          </button>
          {hasProject100Cookie && <a href={project100SignInPath} className="mt-4 block underline">Sign in to Project100</a>}
        </section>
      </div>
    )
  }

  const isLocalPreview = process.env.NODE_ENV !== 'production' && member.id === 'demo-member-1'
  const awardDark =
    pathname === '/dashboard/me/award' ||
    pathname.startsWith('/dashboard/me/award/payment')
  const showDashboardOnboarding = pathname === '/dashboard'

  async function replayWelcome() {
    if (replayingWelcome) return
    setReplayingWelcome(true)
    setWelcomeReplayError('')
    try {
      const response = await fetch('/api/member/onboarding-journey', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ previewReset: true }),
      })
      if (!response.ok) throw new Error('Could not reopen the welcome flow.')
      window.location.reload()
    } catch {
      setWelcomeReplayError('Could not reopen the welcome flow. Try again.')
      setReplayingWelcome(false)
    }
  }

  return (
    <DashboardMemberContext.Provider value={{ member, notifications, loadedAt, replaceNotifications: setNotifications, refreshMember, replaceMember, dashboardVisitReady: recordedVisitMemberId === member.id }}>
      {isLocalPreview && <div className={`award-preview-banner px-4 py-2 text-center text-xs text-orange-900 ${awardDark ? 'award-preview-dark' : 'bg-orange-50'}`}>Local preview · sample account and activity {member.onboardingCompletedAt && <button type="button" className="ml-2 underline disabled:opacity-60" onClick={() => void replayWelcome()} disabled={replayingWelcome}>{replayingWelcome ? 'Reopening welcome…' : 'Replay welcome'}</button>}{welcomeReplayError && <span role="alert" className="ml-2">{welcomeReplayError}</span>}</div>}
      {member.project100Guest ? children : !member.onboardingCompletedAt ? (
        <Onboarding member={member} onComplete={completeOnboarding} />
      ) : showDashboardOnboarding ? (
        <Top100MomentGate
          member={member}
          welcomeFlowEnabled={member.status === 'approved' && Boolean(member.onboardingCompletedAt)}
        >
          {children}
        </Top100MomentGate>
      ) : children}
    </DashboardMemberContext.Provider>
  )
}

export function useDashboardMember() {
  const context = useContext(DashboardMemberContext)

  if (!context) {
    throw new Error('useDashboardMember must be used within DashboardMemberProvider')
  }

  return context
}
