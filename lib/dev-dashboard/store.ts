import type { AwardOrder } from '@/lib/awards'
import type { FestivalInterest, FestivalResponse, FestivalTicket } from '@/lib/festival/interest'
import type {
  AwardPaymentCurrency,
  AwardPaymentView,
} from '@/lib/awards/payment'
import type { EventInvitation } from '@/lib/events/invitations-client'
import type { GroupMessageView, GroupSummary } from '@/lib/groups/types'
import type { WhatsAppGroupKey } from '@/lib/groups/whatsapp'
import type {
  ConversationSummary,
  DirectMessage,
  MemberFeatureSubmission,
  MemberNotification,
  MemberProfile,
} from '@/lib/member-hub'
import type { MemberPost } from '@/lib/member-posts/types'
import type { ImpactUpdate } from "@/lib/project100/impact/types"
import type { DemoImpactPayment } from './project100-payments'
import type { Project100PreviewState } from './project100-preview'
import type { Opportunity } from '@/lib/opportunities/types'
import type { AwardeeDirectoryEntry } from '@/types/profile'

export const DEMO_MEMBER_ID = 'demo-member-1'
export const DEMO_PUBLIC_SLUG = 'amara-okafor-demo'

export const DEMO_AWARD_PRICE_OPTIONS: AwardPaymentView['priceOptions'] = [
  { currency: 'NGN', amountMinor: 2_500_000, display: '₦25,000' },
  { currency: 'USD', amountMinor: 2_000, display: '$20' },
]

export type DemoAwardPaymentState = {
  status: AwardPaymentView['status']
  selectedCurrency: AwardPaymentCurrency | null
  attempt: AwardPaymentView['currentAttempt']
  confirmedPayment: AwardPaymentView['confirmedPayment']
  callbackConsumed: boolean
}

export type DemoMagazinePaymentState = {
  status: 'unpaid' | 'pending' | 'paid'
  selectedCurrency: AwardPaymentCurrency | null
  attempt: { id: string; currency: AwardPaymentCurrency; amountMinor: number; status: 'open' | 'succeeded'; checkoutUrl: string } | null
  callbackConsumed: boolean
}

export type DemoConversation = {
  summary: ConversationSummary
  messages: DirectMessage[]
}

export type DemoGroup = {
  summary: GroupSummary
  messages: GroupMessageView[]
  pendingMembers: Array<Record<string, unknown>>
}

export type DemoInboxMessage = {
  id: string
  name: string
  email: string
  subject: string
  message: string
  type: 'partnership' | 'volunteer'
  status: 'unread' | 'read' | 'replied'
  created_at: string
  updated_at: string
}

export type DemoDashboardStore = {
  deliveryQuote?: import('@/lib/awards/delivery/types').DeliveryOrderView
  deliveryAssistance?: Partial<Record<
    import('@/lib/awards/delivery/assistance').AssistanceCarrier,
    import('@/lib/awards/delivery/assistance').Assistance
  >>
  project100ImpactBio?: string;
  project100ProfileKey?: string;
  project100Updates?: { update: ImpactUpdate; photo: Buffer | null; membersOnly?: boolean; publicStory?: boolean }[]
  project100Referrals?: Map<string, import("@/lib/project100/impact/candidates").CandidateRecord>
  project100Payments?: DemoImpactPayment[]
  writeProject100Preview?: (state: Project100PreviewState) => void
  project100WelcomeCompleted?: boolean
  project100RemindersEnabled?: boolean
  project100Community?: import("@/lib/project100/impact/community").CommunityView
  project100Membership?: NonNullable<import("@/lib/project100/impact/types").ImpactView["membership"]>
  programmeInterest?: { id: string; details: import("@/lib/programme-manager/interest").CommunityDetails }
  festivalInterest?: FestivalInterest | null
  festivalResponse?: FestivalResponse
  festivalTicket?: FestivalTicket | null
  profile: MemberProfile
  notifications: MemberNotification[]
  featureSubmissions: MemberFeatureSubmission[]
  posts: MemberPost[]
  conversations: DemoConversation[]
  groups: DemoGroup[]
  whatsappGroupKey: WhatsAppGroupKey | null
  messages: DemoInboxMessage[]
  opportunities: Opportunity[]
  invitations: EventInvitation[]
  awardOrder: AwardOrder | null
  awardPayment: DemoAwardPaymentState
  magazinePayment: DemoMagazinePaymentState
  whatsappChannelJoinedAt: string | null
  welcomeReadAt: string | null
  handbookPromptSeenAt: string | null
  handbookReadAt: string | null
  homeScreenAddedAt: string | null
  introPublishedConfirmedAt: string | null
  top100MomentCompletedAt: string | null
  externalShareConfirmedAt: string | null
  externalSharePlatform: string | null
  sequence: number
}

const createdAt = '2026-08-01T09:00:00.000Z'

export function createDemoDashboardStore(): DemoDashboardStore {
  return {
    profile: {
      id: DEMO_MEMBER_ID,
      name: 'Amara Okafor',
      email: 'demo@top100.local',
      inviteCode: 'LOCAL-DEMO',
      awardeeId: 'demo-awardee-1',
      publicSlug: DEMO_PUBLIC_SLUG,
      status: 'approved',
      profileStatus: 'approved',
      headline: 'Climate-tech founder and community builder',
      bio: 'Amara builds practical climate tools for growing African cities and mentors early-stage founders across the continent.',
      location: 'Lagos, Nigeria',
      organization: 'GreenGrid Africa',
      field: 'Climate Technology',
      avatarInitials: 'AO',
      onboardingCompletedAt: createdAt,
      onboardingStep: 4,
      recruiterVisible: true,
      emailVisible: false,
      showInDirectory: true,
      allowDirectMessages: true,
      opportunityAlerts: true,
      magazineAlerts: true,
      messageAlerts: true,
      eventReminders: true,
      hideEmailFromRecruiters: true,
      requireProfileApproval: false,
      securityEmails: true,
      bioUpdateCount: 0,
      bioUpdateLimit: 20,
      createdAt,
    },
    notifications: [
      {
        id: 'demo-notification-1',
        title: 'Welcome to your awardee workspace',
        message: 'Your profile is ready. Explore the community and update your BIO.',
        audience: 'approved',
        status: 'sent',
        createdAt,
        readBy: [],
        category: 'member',
        ctaLabel: 'Update BIO',
        ctaUrl: '/dashboard/me/profile',
      },
      {
        id: 'demo-handbook-notification',
        title: 'Your 2026 participant handbook is ready',
        message: 'Find your first steps, programme information, and key dates in one guide.',
        audience: 'all',
        status: 'sent',
        createdAt: '2026-10-09T09:00:00.000Z',
        readBy: [],
        category: 'admin',
        ctaLabel: 'Open handbook',
        ctaUrl: '/handbooks/2026-participant-handbook.pdf',
      },
      {
        id: 'demo-whatsapp-groups-notification',
        title: 'Your AFL WhatsApp community is here',
        message: 'Connect with fellow Africa Future Leaders. Open Groups to discover your assigned WhatsApp group.',
        audience: 'approved',
        status: 'sent',
        createdAt: '2026-10-13T09:00:00.000Z',
        readBy: [],
        category: 'admin',
        ctaLabel: 'Discover your group',
        ctaUrl: '/dashboard/discover/groups',
        campaignId: 'afl-whatsapp-member-groups',
      },
    ],
    featureSubmissions: [],
    posts: [
      {
        id: 'demo-post-1',
        slug: 'building-for-resilient-cities',
        title: 'Building for resilient African cities',
        excerpt: 'Three lessons from shipping climate tools with local communities.',
        body: 'The best climate products start with the people who understand the problem first-hand. This post captures three lessons from our field work.',
        coverUrl: null,
        tags: ['Climate', 'Leadership'],
        status: 'published',
        moderationNote: null,
        publishedAt: '2026-08-05T08:00:00.000Z',
        viewCount: 184,
        createdAt: '2026-08-04T16:00:00.000Z',
        updatedAt: '2026-08-05T08:00:00.000Z',
      },
    ],
    conversations: [
      {
        summary: {
          id: 'demo-conversation-1',
          otherMember: {
            id: 'demo-member-2',
            name: 'Kwame Mensah',
            headline: 'Founder, Civic Labs',
            slug: 'kwame-mensah-demo',
            avatarUrl: null,
            initials: 'KM',
          },
          lastMessage: {
            body: 'Would you like to join the roundtable next week?',
            mine: false,
            createdAt: '2026-08-10T16:25:00.000Z',
          },
          unreadCount: 1,
          lastMessageAt: '2026-08-10T16:25:00.000Z',
        },
        messages: [
          {
            id: 'demo-message-1',
            conversationId: 'demo-conversation-1',
            senderId: 'demo-member-2',
            mine: false,
            body: 'Would you like to join the roundtable next week?',
            createdAt: '2026-08-10T16:25:00.000Z',
            readAt: null,
          },
        ],
      },
    ],
    groups: [
      {
        summary: {
          id: 'demo-group-1',
          slug: 'climate-innovators',
          name: 'Climate Innovators',
          description: 'Awardees building practical responses to climate challenges.',
          topic: 'Climate',
          coverUrl: null,
          visibility: 'open',
          isArchived: false,
          memberCount: 48,
          createdAt: '2026-07-20T09:00:00.000Z',
          membership: { role: 'member', status: 'active', unreadCount: 1 },
        },
        messages: [
          {
            id: 'demo-group-message-1',
            groupId: 'demo-group-1',
            authorId: 'demo-member-2',
            authorName: 'Kwame Mensah',
            authorInitials: 'KM',
            mine: false,
            body: 'Sharing the agenda for our founder showcase this Friday.',
            isDeleted: false,
            createdAt: '2026-08-10T12:00:00.000Z',
          },
        ],
        pendingMembers: [],
      },
      {
        summary: {
          id: 'demo-group-2',
          slug: 'future-of-work-africa',
          name: 'Future of Work Africa',
          description: 'Ideas and opportunities shaping work across the continent.',
          topic: 'Future of Work',
          coverUrl: null,
          visibility: 'open',
          isArchived: false,
          memberCount: 73,
          createdAt: '2026-07-18T09:00:00.000Z',
          membership: null,
        },
        messages: [],
        pendingMembers: [],
      },
    ],
    whatsappGroupKey: null,
    messages: [],
    opportunities: [
      {
        id: 'demo-opportunity-1',
        title: 'Pan-African Climate Fellowship',
        slug: 'pan-african-climate-fellowship',
        type: 'Fellowship',
        organization: 'Africa Climate Network',
        location: 'Hybrid',
        summary: 'A six-month fellowship for founders scaling climate solutions.',
        description: 'Join a cohort of builders receiving mentorship, peer support, and catalytic funding.',
        applicationUrl: 'https://example.com/climate-fellowship',
        contactEmail: null,
        deadline: '2026-09-30',
        amountNote: 'Up to $10,000 in project support',
        visibility: 'approved',
        isFeatured: true,
        status: 'published',
        isSaved: false,
        createdAt: '2026-08-07T08:00:00.000Z',
        updatedAt: '2026-08-07T08:00:00.000Z',
      },
      {
        id: 'demo-opportunity-2',
        title: 'Emerging Leaders Mentorship Sprint',
        slug: 'emerging-leaders-mentorship-sprint',
        type: 'Mentorship',
        organization: 'Top100 Africa',
        location: 'Remote',
        summary: 'Four focused weeks with an experienced African operator.',
        description: 'A practical mentorship sprint designed around one current leadership challenge.',
        applicationUrl: 'https://example.com/mentorship',
        contactEmail: null,
        deadline: '2026-10-15',
        amountNote: null,
        visibility: 'members',
        isFeatured: false,
        status: 'published',
        isSaved: true,
        createdAt: '2026-08-06T08:00:00.000Z',
        updatedAt: '2026-08-06T08:00:00.000Z',
      },
    ],
    invitations: [],
    awardOrder: null,
    awardPayment: {
      status: 'unpaid',
      selectedCurrency: null,
      attempt: null,
      confirmedPayment: null,
      callbackConsumed: false,
    },
    magazinePayment: {
      status: 'unpaid',
      selectedCurrency: null,
      attempt: null,
      callbackConsumed: false,
    },
    whatsappChannelJoinedAt: null,
    welcomeReadAt: null,
    handbookPromptSeenAt: null,
    handbookReadAt: null,
    homeScreenAddedAt: null,
    introPublishedConfirmedAt: null,
    top100MomentCompletedAt: null,
    externalShareConfirmedAt: null,
    externalSharePlatform: null,
    sequence: 100,
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __top100DemoDashboardStore: DemoDashboardStore | undefined
}

export function getDemoDashboardStore(): DemoDashboardStore {
  if (!globalThis.__top100DemoDashboardStore) {
    globalThis.__top100DemoDashboardStore = createDemoDashboardStore()
  }

  // Hot reloads keep the demo store on globalThis. Upgrade an existing local
  // session created before the payment-only state was added.
  if (!globalThis.__top100DemoDashboardStore.awardPayment) {
    globalThis.__top100DemoDashboardStore.awardPayment = {
      status: 'unpaid',
      selectedCurrency: null,
      attempt: null,
      confirmedPayment: null,
      callbackConsumed: false,
    }
  }
  if (!globalThis.__top100DemoDashboardStore.messages) {
    globalThis.__top100DemoDashboardStore.messages = []
  }
  globalThis.__top100DemoDashboardStore.whatsappChannelJoinedAt ??= null
  globalThis.__top100DemoDashboardStore.whatsappGroupKey ??= null
  if (!globalThis.__top100DemoDashboardStore.notifications.some((notification) => notification.campaignId === 'afl-whatsapp-member-groups')) {
    globalThis.__top100DemoDashboardStore.notifications.push({
      id: 'demo-whatsapp-groups-notification',
      title: 'Your AFL WhatsApp community is here',
      message: 'Connect with fellow Africa Future Leaders. Open Groups to discover your assigned WhatsApp group.',
      audience: 'approved',
      status: 'sent',
      createdAt: '2026-10-13T09:00:00.000Z',
      readBy: [],
      category: 'admin',
      ctaLabel: 'Discover your group',
      ctaUrl: '/dashboard/discover/groups',
      campaignId: 'afl-whatsapp-member-groups',
    })
  }
  globalThis.__top100DemoDashboardStore.welcomeReadAt ??= null
  globalThis.__top100DemoDashboardStore.top100MomentCompletedAt ??= null
  globalThis.__top100DemoDashboardStore.externalShareConfirmedAt ??= null
  globalThis.__top100DemoDashboardStore.externalSharePlatform ??= null
  globalThis.__top100DemoDashboardStore.homeScreenAddedAt ??= null
  globalThis.__top100DemoDashboardStore.introPublishedConfirmedAt ??= null
  globalThis.__top100DemoDashboardStore.magazinePayment ??= {
    status: 'unpaid',
    selectedCurrency: null,
    attempt: null,
    callbackConsumed: false,
  }
  // Remove the retired roundtable fixture from demo stores kept alive by HMR.
  globalThis.__top100DemoDashboardStore.invitations =
    globalThis.__top100DemoDashboardStore.invitations.filter(
      invitation => invitation.eventId !== 'demo-event-1',
    )

  return globalThis.__top100DemoDashboardStore
}

export function demoAwardeeDirectoryEntry(
  store: DemoDashboardStore,
): AwardeeDirectoryEntry {
  const { profile } = store
  const country = profile.location.split(',').at(-1)?.trim() || null

  return {
    awardee_id: profile.awardeeId ?? 'demo-awardee-1',
    profile_id: profile.id,
    slug: profile.publicSlug ?? DEMO_PUBLIC_SLUG,
    name: profile.name,
    email: profile.emailVisible ? profile.email : null,
    country,
    current_school: null,
    field_of_study: profile.field || null,
    bio: profile.bio || null,
    avatar_url: profile.avatarUrl ?? null,
    cover_image_url: null,
    portfolio_cover_url: store.profile.portfolioCoverUrl ?? null,
    headline: profile.headline || null,
    tagline: profile.organization || null,
    location: profile.location || null,
    achievements: [],
    gallery: [],
    video_links: [],
    social_links: {},
    interests: profile.field ? [profile.field] : [],
    cohort: 'Top100 Africa Future Leaders demo',
    metadata: { local_demo: true },
    year: 2026,
    featured: false,
    is_public: profile.showInDirectory,
    role: 'user',
  }
}
