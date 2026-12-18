import {
  LayoutDashboard,
  Users,
  UserPlus,
  LayoutGrid,
  Star,
  Trophy,
  Calendar,
  Ticket,
  Mic,
  Briefcase,
  Newspaper,
  FileText,
  Youtube,
  Megaphone,
  Home,
  ImageIcon,
  Mail,
  MessagesSquare,
  Bell,
  BarChart3,
  Settings,
  HeartHandshake,
  GraduationCap,
  Share2,
  Bot,
  BriefcaseBusiness,
  Network,
  ClipboardList,
  CalendarRange,
  Truck,
  MailOpen,
  Send,
  type LucideIcon,
} from 'lucide-react'

const project100Root = '/admin/project100-scholarship'
export const project100Sections = [
  { label: 'Communities', href: project100Root + '/communities' },
  { label: 'Operations managers', href: project100Root + '/operations-managers' },
  { label: 'Participants', href: project100Root + '/participants' },
  { label: 'Candidate referrals', href: project100Root + '/candidates' },
  { label: 'Invitations', href: project100Root + '/invitations' },
  { label: 'Country groups', href: project100Root + '/destinations' },
]

export interface NavItem {
  children?: { label: string; href: string }[]
  label: string
  href: string
  icon: LucideIcon
}

export interface NavGroup {
  /** Rendered as a SidebarGroupLabel. Null for the ungrouped lead item. */
  label: string | null
  items: NavItem[]
}

/**
 * Every reachable admin section, grouped for scannability.
 *
 * Previously this was a flat list of 13 that omitted six real routes — users,
 * homepage, interviews, invites, member-posts and opportunities were only
 * reachable by typing the URL.
 *
 * There is deliberately no 'Groups' entry: /api/admin/groups exists but
 * app/admin/groups/page.tsx does not, so a link here would 404. Add it when
 * that console is built.
 */
export const navGroups: NavGroup[] = [
  {
    label: null,
    items: [{ label: 'Overview', href: '/admin', icon: LayoutDashboard }],
  },
  {
    label: 'People',
    items: [
      { label: 'Awardees', href: '/admin/awardees', icon: Star },
      { label: 'Talent Network', href: '/admin/talent', icon: Network },
      { label: 'Team Operations', href: '/admin/team-operations', icon: BriefcaseBusiness },
      { label: 'Team Awardee Worklist', href: '/admin/team-operations/worklist', icon: ClipboardList },
      { label: 'Team Email Templates', href: '/admin/team-operations/templates', icon: MailOpen },
      { label: 'Users', href: '/admin/users', icon: Users },
      { label: 'Invites', href: '/admin/invites', icon: UserPlus },
      { label: 'Member Hub', href: '/admin/member-hub', icon: LayoutGrid },
      { label: 'Awardee conversations', href: '/admin/member-conversations', icon: MessagesSquare },
    ],
  },
  {
    label: 'Africa Future Leaders',
    items: [
      { label: 'Awards', href: '/admin/awards', icon: Trophy },
      { label: 'Award deliveries', href: '/admin/award-deliveries', icon: Truck },
      { label: 'Project100 Scholarship', href: project100Root, icon: GraduationCap, children: project100Sections },
      { label: 'Programmes & Impact', href: '/admin/programmes', icon: CalendarRange },
      { label: 'Events & invitations', href: '/admin/events', icon: Calendar },
      { label: 'Festival interest', href: '/admin/festival', icon: Ticket },
      { label: 'Interviews', href: '/admin/interviews', icon: Mic },
      { label: 'Opportunities', href: '/admin/opportunities', icon: Briefcase },
      { label: 'Feature Requests', href: '/admin/feature-requests', icon: Newspaper },
      { label: 'Awardee onboarding', href: '/admin/onboarding', icon: HeartHandshake },
      { label: 'AFL WhatsApp bot', href: '/admin/afl-bot', icon: Bot },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Editorial', href: '/admin/blog', icon: FileText },
      { label: 'Channel', href: '/admin/youtube', icon: Youtube },
      { label: 'Announcements', href: '/admin/announcements', icon: Megaphone },
      { label: 'Homepage', href: '/admin/homepage', icon: Home },
      { label: 'Member Posts', href: '/admin/member-posts', icon: ImageIcon },
      { label: 'Awardee features', href: '/admin/social', icon: Share2 },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Messages', href: '/admin/messages', icon: Mail },
      { label: 'Email campaigns', href: '/admin/email', icon: Send },
      { label: 'Notifications', href: '/admin/notifications', icon: Bell },
      { label: 'Insights', href: '/admin/analytics', icon: BarChart3 },
      { label: 'Settings', href: '/admin/settings', icon: Settings },
    ],
  },
]

/** Flat view of every nav item, in sidebar order. */
export const navItems: NavItem[] = navGroups.flatMap((group) => group.items)

/**
 * Whether `href` is the active nav entry for `pathname`.
 *
 * `/admin` is matched exactly, since a prefix match would light it up on every
 * admin page. Every other entry matches its own subtree, so `/admin/blog/new`
 * keeps "Editorial" highlighted — but only on a path segment boundary, so
 * `/admin/member-hub` does not activate `/admin/member`.
 */
export function isNavItemActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false
  if (href === '/admin') return pathname === '/admin'
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Title for the current page, used by the mobile header.
 *
 * Falls back to the longest matching prefix so nested routes such as
 * /admin/blog/edit/123 still name their section rather than going blank.
 */
export function resolvePageTitle(pathname: string | null): string {
  if (!pathname) return 'Admin'
  const match = navItems
    .filter((item) => isNavItemActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]
  return match?.children?.find(child => isNavItemActive(pathname, child.href))?.label ?? match?.label ?? 'Admin'
}
