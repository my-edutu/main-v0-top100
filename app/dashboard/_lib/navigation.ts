import {
  Bookmark,
  CalendarDays,
  Compass,
  FileText,
  Home,
  Newspaper,
  Rocket,
  Settings,
  Trophy,
  Truck,
  GraduationCap,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { CAREER_PROFILE_PATH, FOUNDERS_NETWORK_PATH } from '@/lib/founders-network'
import { isProject100GroupHome } from '@/lib/project100/impact/navigation'

export type DashboardColor =
  | 'ember'
  | 'saffron'
  | 'forest'
  | 'cobalt'
  | 'burgundy'
  | 'charcoal'

type DashboardNavItem = {
  label: string
  title?: string
  href: string
  icon: LucideIcon
  color: DashboardColor
}

export type PrimaryDashboardNavItem = DashboardNavItem & {
  id: 'home' | 'discover' | 'messages' | 'me'
}

export const primaryDashboardNav: PrimaryDashboardNavItem[] = [
  { id: 'home', label: 'Home', href: '/dashboard', icon: Home, color: 'ember' },
  { id: 'discover', label: 'Discover', href: '/dashboard/discover', icon: Compass, color: 'saffron' },
  { id: 'messages', label: 'Awardees', href: '/dashboard/discover/members', icon: Users, color: 'cobalt' },
  { id: 'me', label: 'Me', href: '/dashboard/me', icon: UserRound, color: 'burgundy' },
]

export const discoverNav: DashboardNavItem[] = [
  { label: 'Founders Network', href: FOUNDERS_NETWORK_PATH, icon: Rocket, color: 'forest' },
  { label: 'Members', href: '/dashboard/discover/members', icon: Users, color: 'forest' },
  { label: 'Groups', href: '/dashboard/discover/groups', icon: Users, color: 'cobalt' },
  { label: 'Opportunities', href: '/dashboard/discover/opportunities', icon: Compass, color: 'saffron' },
  {
    label: 'Saved',
    title: 'Saved opportunities',
    href: '/dashboard/discover/opportunities/saved',
    icon: Bookmark,
    color: 'burgundy',
  },
  { label: 'Events', href: '/dashboard/discover/events', icon: CalendarDays, color: 'ember' },
  { label: 'Programmes', href: '/dashboard/discover/programmes', icon: GraduationCap, color: 'saffron' },
  { label: 'Magazine', href: '/dashboard/discover/magazine', icon: FileText, color: 'charcoal' },
]

export const meNav: DashboardNavItem[] = [
  { label: 'Profile', href: '/dashboard/me/profile', icon: UserRound, color: 'forest' },
  { label: 'Schedule an interview', href: '/dashboard/me/interview', icon: CalendarDays, color: 'ember' },
  { label: 'Portfolio cover', href: '/dashboard/me/portfolio-cover', icon: Newspaper, color: 'saffron' },
  { label: 'Project100 Scholarship', href: '/dashboard/me/project100-scholarship', icon: GraduationCap, color: 'ember' },
  { label: 'My award', href: '/dashboard/me/award', icon: Trophy, color: 'saffron' },
  { label: 'Delivery cost', href: '/dashboard/me/delivery', icon: Truck, color: 'charcoal' },
  { label: 'Posts', href: '/dashboard/me/posts', icon: FileText, color: 'cobalt' },
  { label: 'Get featured', href: '/dashboard/me/feature', icon: Trophy, color: 'burgundy' },
  { label: 'Settings', href: '/dashboard/me/settings', icon: Settings, color: 'charcoal' },
]

const allDashboardNav = [...primaryDashboardNav, ...discoverNav, ...meNav]

export function isOpportunityDetailPath(pathname: string) {
  return /^\/dashboard\/discover\/opportunities\/(?!saved$)[^/]+$/.test(pathname)
}

export function isDashboardNavActive(pathname: string, href: string) {
  // The Awardees destination sits under Discover, but it is its own primary
  // destination. Keep both tabs from appearing active on the directory route.
  if (href === '/dashboard/discover' && pathname.startsWith('/dashboard/discover/members')) {
    return false
  }

  return href === '/dashboard'
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`)
}

export function resolveDashboardTitle(pathname: string) {
  if (isProject100GroupHome(pathname)) return 'Home'
  if (pathname === CAREER_PROFILE_PATH) return 'Career & organization'
  if (pathname === `${FOUNDERS_NETWORK_PATH}/submit`) return 'Your startup'
  if (pathname === '/dashboard/letters' || pathname.startsWith('/dashboard/letters/')) return 'Award letters'
  if (pathname === '/dashboard/festival') return 'Festival'
  if (pathname === '/dashboard/festival/ticket') return 'Festival ticket'
  if (pathname === '/dashboard/festival/rsvp') return 'Festival RSVP'
  if (pathname === '/dashboard/festival/dispatch') return 'Award dispatch'
  if (pathname === '/dashboard/festival/dispatch/international') return 'International delivery'
  if (pathname === '/dashboard/festival/dispatch/iwo') return 'Iwo doorstep delivery'
  if (pathname === '/dashboard/introductions') return 'Introductions'
  if (pathname === '/dashboard/applications') return 'Applications'
  if (pathname === '/dashboard/me/interview') return 'Request an interview'
  if (pathname.startsWith('/dashboard/discover/event-videos')) return 'Past sessions'
  const matchingItem = allDashboardNav
    .filter(({ href }) => isDashboardNavActive(pathname, href))
    .sort((left, right) => right.href.length - left.href.length)[0]

  return matchingItem?.title ?? matchingItem?.label ?? 'Dashboard'
}

export function groupExitDestination() {
  return '/dashboard/discover/groups'
}

export async function finishSuccessfulGroupLeave({
  clearSelection,
  clearDetail,
  refreshList,
  exitRoute,
}: {
  clearSelection: () => void
  clearDetail: () => void
  refreshList: () => Promise<void>
  exitRoute: () => void
}) {
  clearSelection()
  clearDetail()
  await refreshList()
  exitRoute()
}
