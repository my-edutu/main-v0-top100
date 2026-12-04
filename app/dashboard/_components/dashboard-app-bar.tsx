'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bell, Mail, Search } from 'lucide-react'

import { isOpportunityDetailPath, resolveDashboardTitle } from '../_lib/navigation'
import { awardLettersPath, letterOptions } from '../_lib/award-letters'
import { useDashboardBadges } from '../_providers/dashboard-badges'
import { useDashboardMember } from '../_providers/dashboard-member'
import { top100DashboardTheme } from '@/lib/dashboard/theme'
import { isProject100GroupHome, project100Path } from '@/lib/project100/impact/navigation'
import { isProject100DashboardPath, project100AccountEndpoint, project100SignInPath } from '@/lib/project100/guest-access'
import { MemberAvatar } from './member-avatar'
import { Project100LanguageSwitch } from './project100/language'

const backClassName = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#171412] transition hover:bg-[#FFE7D5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2'

function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null

  return (
    <span className="hub-count absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[#171717] px-1 text-[10px] font-semibold leading-none text-white">
      {count > 99 ? '99+' : count}
    </span>
  )
}

export function DashboardAppBar() {
  const pathname = usePathname()
  const router = useRouter()
  const { member } = useDashboardMember()
  const isProject100 = isProject100DashboardPath(pathname)
  const project100InFrench = isProject100 && member.project100Language === 'fr'
  const isProject100Home = isProject100GroupHome(pathname)
  const { unreadUpdates } = useDashboardBadges()
  const isHome = pathname === '/dashboard'
  const isNewPost = pathname === '/dashboard/me/posts/new'
  const isConversation = pathname.startsWith('/dashboard/messages/')
  const previewKind = pathname === `${awardLettersPath}/recommendation/preview` ? 'recommendation'
    : pathname === `${awardLettersPath}/invitation/preview` ? 'invitation' : null
  const isLetterForm = pathname === `${awardLettersPath}/recommendation` || pathname === `${awardLettersPath}/invitation`
  const PageTitle = pathname === awardLettersPath || previewKind ? 'h1' : 'span'
  const isMembersRoute = pathname === '/dashboard/discover/members'
  const isOpportunitiesRoute = pathname === '/dashboard/discover/opportunities'
  const isOpportunityDetail = isOpportunityDetailPath(pathname)
  const hasStickyHeader = isHome || isOpportunitiesRoute || isOpportunityDetail
  const [isScrolled, setIsScrolled] = useState(false)
  const title = project100InFrench ? (isProject100Home ? 'Accueil' : 'Bourse Project100')
    : previewKind ? `${letterOptions[previewKind].title} preview` : pathname === '/dashboard/me/profile' ? 'Update your profile' : resolveDashboardTitle(pathname)
  const backArrow = <ArrowLeft className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
  const inAppHistory = useRef<string[]>([])
  const [guestSignOut, setGuestSignOut] = useState<'idle' | 'pending' | 'failed'>('idle')

  async function signOutGuest() {
    setGuestSignOut('pending')
    try {
      const response = await fetch(project100AccountEndpoint, { method: 'DELETE' })
      if (!response.ok) throw new Error('Sign-out failed')
      window.location.replace(project100SignInPath)
    } catch {
      setGuestSignOut('failed')
    }
  }

  useEffect(() => {
    function restoreVisitedPath() {
      // Browser Back can revisit a page without using the app-bar button.
      // Drop the pages we just left so the next tap doesn't reopen them.
      const history = inAppHistory.current
      // Next may have already appended the restored pathname to our list.
      // Look before the current entry for the visit we're returning to.
      const index = history.lastIndexOf(window.location.pathname, history.length - 2)
      if (index >= 0) history.splice(index + 1)
    }
    window.addEventListener('popstate', restoreVisitedPath)
    return () => window.removeEventListener('popstate', restoreVisitedPath)
  }, [])

  useEffect(() => {
    if (!pathname.startsWith('/dashboard')) return

    const history = inAppHistory.current
    if (history.at(-1) !== pathname) {
      history.push(pathname)
      if (history.length > 30) history.shift()
    }
  }, [pathname])

  function goBack() {
    const history = inAppHistory.current
    if (history.at(-1) === pathname) history.pop()
    if (previewKind) {
      router.replace(`${awardLettersPath}/${previewKind}`)
      return
    }
    if (isLetterForm) {
      router.replace(awardLettersPath)
      return
    }
    const previousPath = history.pop()
    if (member.project100Guest) {
      router.replace(previousPath && isProject100DashboardPath(previousPath) ? previousPath : project100Path)
      return
    }
    if (previousPath?.startsWith('/dashboard')) return router.replace(previousPath)
    if (isOpportunityDetail) return router.replace('/dashboard/discover/opportunities')
    if (isOpportunitiesRoute) return router.replace('/dashboard/discover')
    router.replace('/dashboard')
  }

  useEffect(() => {
    if (!isMembersRoute) return

    const handleScroll = () => setIsScrolled(window.scrollY > 96)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [isMembersRoute])

  return (
    <header lang={project100InFrench ? 'fr' : undefined} className={`hub-app-bar h-[60px] border-b text-[#171412] ${hasStickyHeader ? 'sticky top-0 z-40' : ''} ${isOpportunityDetail ? '!bg-white' : ''} ${top100DashboardTheme.appBar}`}>
      <div className="flex h-full items-center gap-2 px-4 sm:px-6">
        {isHome ? (
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/dashboard/me"
              aria-label={`Open ${member.name}'s account`}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
            >
              <MemberAvatar src={member.avatarUrl} initials={member.avatarInitials} />
            </Link>
            <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
              Hey, {member.name.trim().split(/\s+/)[0]}.
            </h1>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1">
            {member.project100Guest && (isProject100Home || pathname === project100Path) ? null : isProject100Home ? (
              <Link href="/dashboard" replace className={backClassName}
                aria-label={project100InFrench ? 'Retour au tableau de bord Top100' : 'Back to Top100 dashboard'}>
                {backArrow}
              </Link>
            ) : (
              <button
                type="button"
                onClick={goBack}
                aria-label={project100InFrench ? 'Retour' : previewKind ? 'Back to letter details' : isLetterForm ? 'Back to all letters' : 'Go back'}
                className={backClassName}
              >
                {backArrow}
              </button>
            )}
            {!isConversation && <PageTitle className="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</PageTitle>}
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          {isOpportunitiesRoute && (
            <button
              id="opportunity-search-button"
              type="button"
              aria-label="Search opportunities"
              aria-controls="opportunity-search"
              onClick={() => window.dispatchEvent(new Event('dashboard:toggle-opportunity-search'))}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#171412] transition hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
            >
              <Search className="h-5 w-5" strokeWidth={2.35} aria-hidden="true" />
            </button>
          )}
          {isMembersRoute && isScrolled ? (
            <button
              type="button"
              aria-label="Search awardees"
              onClick={() => window.dispatchEvent(new Event('dashboard:focus-awardee-search'))}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#171412] transition hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
            >
              <Search className="h-5 w-5" strokeWidth={2.35} aria-hidden="true" />
            </button>
          ) : null}
          {isProject100Home && <Project100LanguageSwitch />}
          {!isProject100 && (
            <>
              <Link
                href="/dashboard/updates"
                aria-label={unreadUpdates > 0 ? `Updates (${unreadUpdates} unread)` : 'Updates'}
                className="relative flex h-11 w-11 items-center justify-center rounded-xl text-[#171412] transition hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
              >
                <Bell className="h-5 w-5" strokeWidth={2.35} aria-hidden="true" />
                <CountBadge count={unreadUpdates} />
              </Link>
              <a
                href="mailto:nigeriatop100@gmail.com?subject=Africa%20Future%20Leaders%20member%20support"
                aria-label="Contact customer support by email"
                title="Contact support"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#171412] transition hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
              >
                <Mail className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
              </a>
            </>
          )}
          {isNewPost ? (
            <button
              type="submit"
              form="member-post-form"
              aria-label={member.status === 'approved' ? 'Publish post' : 'Save post'}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-orange-500 px-5 text-sm font-semibold text-[#171412] transition hover:bg-orange-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
            >
              {member.status === 'approved' ? 'Post' : 'Save'}
            </button>
          ) : member.project100Guest ? (
            <button type="button" disabled={guestSignOut === 'pending'} onClick={() => void signOutGuest()}
              className="min-h-11 whitespace-nowrap rounded-xl px-2 text-sm font-medium hover:bg-orange-50">
              {guestSignOut === 'failed' ? (project100InFrench ? 'Réessayer' : 'Retry sign out')
                : (project100InFrench ? 'Se déconnecter' : 'Sign out')}
            </button>
          ) : !isHome ? (
            <Link
              href="/dashboard/me"
              aria-label={project100InFrench ? 'Ouvrir votre compte' : `Open ${member.name}'s account`}
              className="flex h-11 w-11 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-800 focus-visible:ring-offset-2"
            >
              <MemberAvatar src={member.avatarUrl} initials={member.avatarInitials} />
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  )
}
