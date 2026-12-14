import type { NextRequest } from 'next/server'
import { randomInt, randomUUID } from 'node:crypto'
import { festivalInterestSchema, pickupPaymentState } from '@/lib/festival/interest'
import { canAttendFestival } from '@/lib/festival/config'
import { festivalResponseSubmissionSchema } from '@/lib/festival/response-submission'
import { nigeriaState } from '@/lib/awards/locations'
import { isImpactDestination, type ImpactView } from '@/lib/project100/impact/types'
import { impactBioPatch, joinSchema } from '@/lib/project100/impact/validation'
import { isProject100Language } from '@/lib/project100/locale'
import { androidCheckoutRejection, isAndroidPlayRequest } from '@/lib/play-distribution'
import { assistanceCarrier, assistanceRecipient, memberAssistanceAction } from '@/lib/awards/delivery/assistance'
import { deliveryContactSchema } from '@/lib/awards/delivery/schema'
import { deliveryPreviewSchema, type DeliveryPreviewQuote } from '@/lib/awards/delivery-preview'
import { getLiveDeliveryPreview, getLiveDeliveryCentres } from '@/lib/awards/delivery-preview-server'
import { checkRateLimit, createRateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { deliveryLocationQuery } from '@/lib/awards/delivery-locations'
import { getDeliveryLocationOptions, suggestDeliveryCities } from '@/lib/awards/delivery-locations-server'

import { hasValidDemoSession } from '@/lib/dev-dashboard/auth'
import { demoProject100Groups } from '@/lib/dev-dashboard/project100-groups'
import { project100PreviewSaveError, restoreProject100Preview, saveProject100Preview } from '@/lib/dev-dashboard/project100-preview'
import {
  DEMO_MEMBER_ID,
  DEMO_AWARD_PRICE_OPTIONS,
  getDemoDashboardStore,
  type DemoDashboardStore,
} from '@/lib/dev-dashboard/store'
import { nextAvailableSlug, slugifyGroupName } from '@/lib/groups/types'
import { slugifyTitle } from '@/lib/member-posts/types'
import { awardReturnPath } from '@/lib/awards/return-url'
import { needsClaim } from '@/lib/awards/status'
import { validateOnboarding } from '@/lib/dashboard/onboarding'
import { profileCareerSchema } from '@/lib/profile-career'
import type { PortfolioCoverFields } from '@/lib/portfolio-cover/types'
import { preparePortrait, validatePortraitUpload } from '@/lib/portfolio-cover/image'
import { renderPortfolioCover } from '@/lib/portfolio-cover/render-cover'
import { CONTRIBUTION_AREAS, contributionSchema } from '@/lib/community-contributions'
import { AVATAR_PRESET, processUpload } from '@/lib/image-processing'
import { uploadMedia } from '@/lib/media/storage'
import { deriveAwardeeJourney } from '@/lib/dashboard/awardee-journey'
import { DEFAULT_AWARDEE_JOURNEY_SETTINGS } from '@/lib/dashboard/awardee-journey-settings'
import { magazineBillingCurrency, normalizeMagazineCountryCode } from '@/lib/magazine/billing-country'
import { MEMBER_GROUPS_ENABLED, memberGroupsLockedResponse } from '@/lib/groups/access'
import { getWhatsAppGroup, WHATSAPP_GROUPS } from '@/lib/groups/whatsapp'
import type { AwardPaymentCurrency } from '@/lib/payments/bachs/types'
import { opportunityDeadlineDay } from '@/lib/opportunities/types'
import { interestSchema } from '@/lib/programme-manager/interest'
import { AWARD_COUPON_QUOTE } from '@/lib/awards/payment-price'
import { totalKobo } from '@/lib/awards/money'

const DEMO_HOME_DELIVERY_PRICE_KOBO = 950_000

function routeAwardeeJourney(request: NextRequest, store: DemoDashboardStore) {
  if (request.method === 'GET') {
    const state = deriveAwardeeJourney({
      profile: {
        fullName: store.profile.name,
        headline: store.profile.headline,
        bio: store.profile.bio,
        location: store.profile.location,
        organization: store.profile.organization,
        field: store.profile.field,
        avatarUrl: store.profile.avatarUrl ?? null,
      },
      welcomeReadAt: store.welcomeReadAt,
      handbookEligible: true,
      handbookPromptSeenAt: store.handbookPromptSeenAt,
      handbookReadAt: store.handbookReadAt,
      introPublishedConfirmedAt: store.introPublishedConfirmedAt,
      hasPublishedIntroPost: store.posts.some((post) => post.status === 'published' && post.tags.includes('afl-introduction')),
      externalShareConfirmedAt: store.externalShareConfirmedAt,
      externalSharePlatform: store.externalSharePlatform,
      magazine: {
        paymentStatus: store.magazinePayment.status,
        applicationStatus: store.featureSubmissions[0]?.status ?? null,
      },
      award: { paymentStatus: store.awardPayment.status, certificateAvailable: false },
    })
    return json({ journey: {
      state,
      settings: DEFAULT_AWARDEE_JOURNEY_SETTINGS,
      moment: { completedAt: store.top100MomentCompletedAt },
      handbook: {
        eligible: true,
        promptSeenAt: store.handbookPromptSeenAt,
        readAt: store.handbookReadAt,
      },
      homeScreenAddedAt: store.homeScreenAddedAt,
      introPublishedConfirmedAt: store.introPublishedConfirmedAt,
      whatsappChannelJoinedAt: store.whatsappChannelJoinedAt,
    } })
  }
  if (request.method !== 'PATCH') return null

  return readBody(request).then((body) => {
    if (!body || Object.keys(body).some((key) => !['welcomeRead', 'externalShareConfirmed', 'externalSharePlatform', 'top100MomentComplete', 'whatsappChannelJoined', 'handbookPromptSeen', 'handbookRead', 'homeScreenAdded', 'introPublished', 'previewReset'].includes(key))) {
      return json({ message: 'Choose a supported onboarding update.' }, 400)
    }
    if (body.previewReset !== undefined) {
      if (body.previewReset !== true || Object.keys(body).length !== 1) {
        return json({ message: 'Choose a supported onboarding update.' }, 400)
      }
      store.top100MomentCompletedAt = null
      return json({ saved: true })
    }
    if (body.welcomeRead !== undefined && body.welcomeRead !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.top100MomentComplete !== undefined && body.top100MomentComplete !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.externalShareConfirmed !== undefined) {
      if (typeof body.externalShareConfirmed !== 'boolean') return json({ message: 'Choose a supported onboarding update.' }, 400)
      if (body.externalShareConfirmed && !['linkedin', 'facebook', 'instagram', 'other'].includes(body.externalSharePlatform)) {
        return json({ message: 'Choose a supported onboarding update.' }, 400)
      }
    }
    if (body.whatsappChannelJoined !== undefined && body.whatsappChannelJoined !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.handbookPromptSeen !== undefined && body.handbookPromptSeen !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.handbookRead !== undefined && body.handbookRead !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.homeScreenAdded !== undefined && body.homeScreenAdded !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    if (body.introPublished !== undefined && body.introPublished !== true) return json({ message: 'Choose a supported onboarding update.' }, 400)
    const now = new Date().toISOString()
    if (body.whatsappChannelJoined === true) store.whatsappChannelJoinedAt ??= now
    if (body.welcomeRead === true) store.welcomeReadAt ??= now
    if (body.top100MomentComplete === true) store.top100MomentCompletedAt ??= now
    if (body.handbookPromptSeen === true) store.handbookPromptSeenAt ??= now
    if (body.handbookRead === true) store.handbookReadAt ??= now
    if (body.homeScreenAdded === true) store.homeScreenAddedAt ??= now
    if (body.introPublished === true) store.introPublishedConfirmedAt ??= now
    if (body.externalShareConfirmed === true) {
      store.externalShareConfirmedAt = now
      store.externalSharePlatform = String(body.externalSharePlatform)
    } else if (body.externalShareConfirmed === false) {
      store.externalShareConfirmedAt = null
      store.externalSharePlatform = null
    }
    return json({ saved: true })
  })
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status })
}

async function readBody(request: Request): Promise<Record<string, any> | null> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}

function nextId(store: DemoDashboardStore, prefix: string): string {
  store.sequence += 1
  return `${prefix}-${store.sequence}`
}

function requestUrl(request: NextRequest): URL {
  return request.nextUrl ?? new URL(request.url)
}

function mePayload(store: DemoDashboardStore) {
  return {
    member: store.profile,
    notifications: store.notifications,
    featureSubmissions: store.featureSubmissions,
  }
}

function routeMe(request: NextRequest, store: DemoDashboardStore) {
  if (request.method === 'GET') return json(mePayload(store))
  if (request.method !== 'PATCH') return null

  return readBody(request).then((patch) => {
    if (!patch) return json({ message: 'Invalid request body.' }, 400)
    if ('project100Language' in patch && !isProject100Language(patch.project100Language)) {
      return json({ message: 'Choose English or French for Project100.' }, 400)
    }

    const career = 'career' in patch ? profileCareerSchema.safeParse(patch.career) : null
    if (career && !career.success) {
      return json({ message: 'Enter valid organization details and a LinkedIn company link, if available.' }, 400)
    }
    if (isProject100Language(patch.project100Language) && !saveProject100Preview(store, { language: patch.project100Language })) {
      return json({ message: project100PreviewSaveError }, 503)
    }
    if (career?.success) store.profile.career = career.data

    const editable = [
      'name',
      'headline',
      'bio',
      'location',
      'organization',
      'field',
      'recruiterVisible',
      'emailVisible',
      'showInDirectory',
      'allowDirectMessages',
      'opportunityAlerts',
      'magazineAlerts',
      'messageAlerts',
      'eventReminders',
      'hideEmailFromRecruiters',
      'requireProfileApproval',
      'securityEmails',
    ] as const

    for (const key of editable) {
      if (patch[key] !== undefined) (store.profile as any)[key] = patch[key]
    }
    return json({ member: store.profile })
  })
}

async function routePosts(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path.length === 1 && request.method === 'GET') return json({ posts: store.posts })

  if (path.length === 1 && request.method === 'POST') {
    const body = await readBody(request)
    const title = String(body?.title ?? '').trim()
    const content = String(body?.body ?? '').trim()
    if (title.length < 3 || content.length < 20) {
      return json({ message: 'Add a title and a longer post before saving.' }, 400)
    }
    const now = new Date().toISOString()
    const status = body?.status === 'published' ? 'published' : 'draft'
    const post = {
      id: nextId(store, 'demo-post'),
      slug: slugifyTitle(title),
      title,
      excerpt: body?.excerpt ? String(body.excerpt) : null,
      body: content,
      coverUrl: body?.coverUrl ? String(body.coverUrl) : null,
      tags: Array.isArray(body?.tags) ? body.tags.map(String).slice(0, 6) : [],
      status,
      moderationNote: null,
      publishedAt: status === 'published' ? now : null,
      viewCount: 0,
      createdAt: now,
      updatedAt: now,
    } as const
    store.posts.unshift(post)
    return json({ post }, 201)
  }

  const postId = path[1]
  const index = store.posts.findIndex((post) => post.id === postId)
  if (path.length !== 2 || index < 0) return json({ message: 'Post not found.' }, 404)

  if (request.method === 'DELETE') {
    store.posts.splice(index, 1)
    return json({ ok: true })
  }

  if (request.method === 'PATCH') {
    const patch = await readBody(request)
    if (!patch) return json({ message: 'Invalid request body.' }, 400)
    const current = store.posts[index]
    const now = new Date().toISOString()
    const nextStatus = patch.status === 'published' ? 'published' : patch.status === 'draft' ? 'draft' : current.status
    const updated = {
      ...current,
      ...(typeof patch.title === 'string' ? { title: patch.title.trim() } : {}),
      ...(typeof patch.body === 'string' ? { body: patch.body.trim() } : {}),
      ...(patch.excerpt !== undefined ? { excerpt: patch.excerpt ? String(patch.excerpt) : null } : {}),
      ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl ? String(patch.coverUrl) : null } : {}),
      ...(Array.isArray(patch.tags) ? { tags: patch.tags.map(String).slice(0, 6) } : {}),
      status: nextStatus,
      publishedAt: current.publishedAt ?? (nextStatus === 'published' ? now : null),
      updatedAt: now,
    }
    store.posts[index] = updated
    return json({ post: updated })
  }

  return null
}

async function routeConversations(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path.length === 1 && request.method === 'GET') {
    const conversations = store.conversations.map((item) => item.summary)
    const unreadTotal = conversations.reduce((total, item) => total + item.unreadCount, 0)
    return json({ conversations, unreadTotal })
  }

  if (path.length === 1 && request.method === 'POST') {
    const body = await readBody(request)
    const text = String(body?.body ?? '').trim()
    if (!text) return json({ message: 'Write a message before sending.' }, 400)
    const conversationId = nextId(store, 'demo-conversation')
    const createdAt = new Date().toISOString()
    store.conversations.unshift({
      summary: {
        id: conversationId,
        otherMember: {
          id: String(body?.recipientProfileId ?? 'demo-member-2'),
          name: 'Demo Awardee',
          headline: 'Top100 Africa awardee',
          slug: null,
          avatarUrl: null,
          initials: 'DA',
        },
        lastMessage: { body: text, mine: true, createdAt },
        unreadCount: 0,
        lastMessageAt: createdAt,
      },
      messages: [
        {
          id: nextId(store, 'demo-message'),
          conversationId,
          senderId: DEMO_MEMBER_ID,
          mine: true,
          body: text,
          createdAt,
          readAt: createdAt,
        },
      ],
    })
    return json({ conversationId }, 201)
  }

  const conversation = store.conversations.find((item) => item.summary.id === path[1])
  if (!conversation) return json({ message: 'Conversation not found.' }, 404)

  if (path.length === 2 && request.method === 'GET') {
    conversation.summary.unreadCount = 0
    for (const message of conversation.messages) {
      if (!message.mine && !message.readAt) message.readAt = new Date().toISOString()
    }
    return json({ conversation: conversation.summary, messages: conversation.messages })
  }

  if (path.length === 2 && request.method === 'POST') {
    const body = await readBody(request)
    const text = String(body?.body ?? '').trim()
    if (!text) return json({ message: 'Write a message before sending.' }, 400)
    const createdAt = new Date().toISOString()
    const message = {
      id: nextId(store, 'demo-message'),
      conversationId: conversation.summary.id,
      senderId: DEMO_MEMBER_ID,
      mine: true,
      body: text,
      createdAt,
      readAt: createdAt,
    }
    conversation.messages.push(message)
    conversation.summary.lastMessage = { body: text, mine: true, createdAt }
    conversation.summary.lastMessageAt = createdAt
    return json({ message }, 201)
  }

  return null
}

async function routeGroups(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (!MEMBER_GROUPS_ENABLED) return memberGroupsLockedResponse()

  if (path.length === 1 && request.method === 'GET') {
    return json({ groups: store.groups.map((item) => item.summary) })
  }

  if (path.length === 1 && request.method === 'POST') {
    const body = await readBody(request)
    const name = String(body?.name ?? '').trim()
    if (name.length < 3) return json({ message: 'Give the group a name of at least 3 characters' }, 400)
    const group = {
      id: nextId(store, 'demo-group'),
      slug: nextAvailableSlug(
        slugifyGroupName(name),
        store.groups.map((item) => item.summary.slug),
      ),
      name,
      description: String(body?.description ?? '').trim(),
      topic: String(body?.topic ?? '').trim(),
      coverUrl: null,
      visibility: body?.visibility === 'private' || body?.visibility === 'request' ? body.visibility : 'open',
      isArchived: false,
      memberCount: 1,
      createdAt: new Date().toISOString(),
      membership: { role: 'owner', status: 'active', unreadCount: 0 },
    } as const
    store.groups.unshift({ summary: group, messages: [], pendingMembers: [] })
    return json({ group }, 201)
  }

  const group = store.groups.find((item) => item.summary.id === path[1])
  if (!group) return json({ message: 'This group no longer exists.' }, 404)

  if (path.length === 2 && request.method === 'GET') {
    if (group.summary.membership) group.summary.membership.unreadCount = 0
    return json({ group: group.summary, messages: group.messages, pendingMembers: group.pendingMembers })
  }

  if (path[2] === 'messages') {
    if (request.method === 'GET') return json({ messages: group.messages, hasMore: false })
    if (request.method === 'POST') {
      const body = await readBody(request)
      const text = String(body?.body ?? '').trim()
      if (!text) return json({ message: 'Write something before sending' }, 400)
      const message = {
        id: nextId(store, 'demo-group-message'),
        groupId: group.summary.id,
        authorId: DEMO_MEMBER_ID,
        authorName: store.profile.name,
        authorInitials: store.profile.avatarInitials,
        mine: true,
        body: text,
        isDeleted: false,
        createdAt: new Date().toISOString(),
      }
      group.messages.push(message)
      return json({ message }, 201)
    }
    if (request.method === 'DELETE') {
      const id = requestUrl(request).searchParams.get('messageId')
      const index = group.messages.findIndex((item) => item.id === id)
      if (index < 0) return json({ message: 'That message no longer exists.' }, 404)
      group.messages.splice(index, 1)
      return json({ ok: true })
    }
  }

  if (path[2] === 'membership') {
    if (request.method === 'POST') {
      const alreadyMember = Boolean(group.summary.membership)
      if (!group.summary.membership) {
        group.summary.membership = { role: 'member', status: 'active', unreadCount: 0 }
        group.summary.memberCount += 1
      }
      return json({ status: group.summary.membership.status, alreadyMember })
    }
    if (request.method === 'DELETE') {
      if (group.summary.membership?.role === 'owner') {
        return json({ message: 'You are the only owner of this group.' }, 409)
      }
      if (group.summary.membership) group.summary.memberCount = Math.max(0, group.summary.memberCount - 1)
      group.summary.membership = null
      return json({ ok: true })
    }
    if (request.method === 'PATCH') return json({ ok: true })
  }

  return null
}

async function routeOpportunities(request: NextRequest, path: string[], store: DemoDashboardStore) {
  // Keep the sample listings open as the calendar advances.
  function openSample(item: DemoDashboardStore['opportunities'][number]) {
    return {
      ...item,
      deadline: item.deadline && opportunityDeadlineDay(new Date(Date.now() + (item.isFeatured ? 14 : 28) * 86_400_000)),
    }
  }

  if (path.length === 1 && request.method === 'GET') {
    const params = requestUrl(request).searchParams
    const type = params.get('type')?.toLowerCase()
    const query = params.get('q')?.trim().toLowerCase()
    const savedOnly = params.get('saved') === '1'
    const opportunities = store.opportunities.filter((item) => {
      if (type && item.type.toLowerCase() !== type) return false
      if (savedOnly && !item.isSaved) return false
      if (query) {
        const haystack = `${item.title} ${item.organization ?? ''} ${item.summary ?? ''}`.toLowerCase()
        if (!haystack.includes(query)) return false
      }
      return true
    })
    return json({ opportunities: opportunities.map(openSample), tiers: ['public', 'members', 'approved'] })
  }

  const opportunity = store.opportunities.find((item) => item.id === path[1])
  if (!opportunity) return json({ message: 'Opportunity not found.' }, 404)
  if (request.method === 'GET') return json({ opportunity: openSample(opportunity) })
  if (request.method === 'POST') opportunity.isSaved = true
  else if (request.method === 'DELETE') opportunity.isSaved = false
  else return null
  return json({ isSaved: opportunity.isSaved })
}

async function routeInvitations(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path.length === 1 && request.method === 'GET') {
    return json({
      invitations: store.invitations,
      pendingCount: store.invitations.filter((item) => item.rsvp === 'pending').length,
    })
  }
  const invitation = store.invitations.find((item) => item.id === path[1])
  if (!invitation) return json({ message: 'Invitation not found.' }, 404)
  if (request.method === 'POST') {
    invitation.seenAt = invitation.seenAt ?? new Date().toISOString()
    return json({ invitation })
  }
  if (request.method === 'PATCH') {
    const body = await readBody(request)
    if (!['attending', 'declined', 'maybe'].includes(body?.rsvp)) {
      return json({ message: 'Choose a valid RSVP.' }, 400)
    }
    invitation.rsvp = body?.rsvp
    invitation.rsvpAt = new Date().toISOString()
    return json({ invitation })
  }
  return null
}

async function routeContributions(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path.length !== 1 || request.method !== 'POST') return null

  let payload: Record<string, unknown> | null = null
  let receiptName = ''
  if (request.headers.get('content-type')?.includes('multipart/form-data')) {
    const formData = await request.formData()
    const receipt = formData.get('receipt')
    receiptName = receipt instanceof File ? receipt.name : ''
    payload = {
      campaign: String(formData.get('campaign') ?? ''),
      kind: String(formData.get('kind') ?? ''),
      area: String(formData.get('area') ?? ''),
      name: String(formData.get('name') ?? ''),
      details: String(formData.get('details') ?? ''),
      amount: String(formData.get('amount') ?? ''),
      currency: String(formData.get('currency') ?? ''),
      consent: String(formData.get('consent') ?? '') === 'true',
    }
  } else {
    payload = await readBody(request)
  }

  const parsed = contributionSchema.safeParse(payload)
  if (!parsed.success) return json({ message: parsed.error.issues[0].message }, 400)
  const data = parsed.data
  const areaLabel = data.campaign === 'give-back' && data.area === 'partnership-team'
    ? 'Partnership proposals'
    : CONTRIBUTION_AREAS.find(option => option.value === data.area)?.label ?? (data.area || 'Not selected')
  const receiptLine = data.kind === 'cash'
    ? receiptName ? `Donation receipt: ${receiptName}` : 'Donation receipt: Not uploaded yet.'
    : ''
  const now = new Date().toISOString()
  // Keep the route usable during dev-server hot reloads that retain a store
  // created before the inbox collection was added.
  store.messages ??= []
  store.messages.unshift({
    id: nextId(store, 'demo-contribution'),
    name: data.name,
    email: store.profile.email,
    subject: `${data.campaign === 'volunteer' ? 'Top100 volunteer' : 'Social impact initiative'} — ${data.kind === 'cash' ? 'Cash donation' : 'Services'}`,
    message: [
      `Member ID: ${DEMO_MEMBER_ID}`,
      `Support: ${data.kind}`,
      `Focus area: ${areaLabel}`,
      ...(data.kind === 'cash' ? [`Donation amount: ${data.currency} ${data.amount}`, receiptLine] : []),
      '',
      data.details,
      '',
      'Member agreed to be contacted about this submission.',
    ].join('\n'),
    type: data.campaign === 'volunteer' ? 'volunteer' : 'partnership',
    status: 'unread',
    created_at: now,
    updated_at: now,
  })
  return json({ saved: true, adminUrl: '/admin/messages' }, 201)
}

async function routeAward(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path.length === 2 && path[1] === 'delivery-assistance') {
    const postalParcel = { origin: 'Lagos', weightKg: 1 }
    const requests = store.deliveryAssistance ??= {}
    if (request.method === 'GET') {
      const entries = Object.values(requests)
      const { searchParams } = new URL(request.url)
      if (searchParams.get('offers') === '1') return json({ offers: entries.flatMap(entry => {
        const carrier = entry.recipient.carrier
        return carrier && entry.status !== 'closed' ? [{ carrier, status: entry.status, amount_minor: entry.amount_minor }] : []
      }) })
      const carrier = assistanceCarrier.optional().safeParse(searchParams.get('carrier') ?? undefined)
      if (!carrier.success) return json({ message: 'Choose a delivery courier.' }, 400)
      const current = carrier.data ? requests[carrier.data] : entries.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
      return json({ request: current ?? null, postalParcel })
    }
    if (request.method !== 'POST') return json({ message: 'Method not allowed.' }, 405)
    const parsed = memberAssistanceAction.safeParse(await readBody(request))
    if (!parsed.success) return json({ message: 'Check the recipient and address.' }, 400)
    const action = parsed.data
    if (action.action === 'nipost_api_quote') return json({ message: 'Online NIPOST quotes require a merchant account.' }, 503)
    if (action.action === 'request') {
      const recipient = assistanceRecipient(action.recipient, postalParcel)
      const carrier = 'carrier' in recipient ? recipient.carrier : 'local'
      const current = requests[carrier]
      if (!current || current.status === 'closed') requests[carrier] = {
        id: randomUUID(), recipient, updated_at: new Date().toISOString(), status: 'requested', amount_minor: null, route_description: null,
      }
      return json({ request: requests[carrier] })
    }
    const current = Object.values(requests).find(entry => entry.id === action.id)
    if (!current || current.updated_at !== action.updated_at) return json({ message: 'Refresh your request.' }, 409)
    if (action.action === 'postal_quote' || action.action === 'guo_quote') {
      const guo = action.action === 'guo_quote'
      if (current.status !== 'accepted' || current.recipient.carrier !== (guo ? 'guo' : 'nipost') ||
        !current.amount_minor || store.awardPayment.status !== 'paid')
        return json({ message: 'A paid award and an accepted delivery offer are required.' }, 409)
      if (store.deliveryQuote && !['quoted', 'expired'].includes(store.deliveryQuote.status))
        return json({ message: 'Check the existing delivery before starting another.' }, 409)
      const recipient = current.recipient
      store.deliveryQuote = { id: randomUUID(), status: 'quoted', currency: 'NGN', amountMinor: current.amount_minor,
        recipientName: recipient.recipientName, phone: recipient.phone, addressLine1: recipient.address, addressLine2: '',
        city: recipient.city, state: recipient.state, country: recipient.country ?? 'Nigeria', postalCode: recipient.postalCode,
        deliveryMode: recipient.preference, destination: current.route_description ?? '',
        ...(guo ? { courierName: 'GUO Logistics' } : { postalCounter: true, courierName: 'NIPOST' }),
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(), paidAt: null, waybill: null, trackingUrl: null }
      return json({ deliveryId: store.deliveryQuote.id })
    }
    const accepting = action.action === 'accept'
    if (!(accepting ? current.status === 'offered' : ['requested', 'offered'].includes(current.status)))
      return json({ message: 'Refresh your request.' }, 409)
    const updated = { ...current, updated_at: new Date().toISOString(), status: accepting ? 'accepted' as const : 'closed' as const }
    requests[current.recipient.carrier ?? 'local'] = updated
    return json({ request: updated })
  }
  if (request.method === 'GET' && path.length === 2 && ['delivery-options', 'delivery-cities'].includes(path[1])) {
    const params = new URL(request.url).searchParams
    const parsed = deliveryLocationQuery.safeParse(Object.fromEntries(params))
    if (!parsed.success || (path[1] === 'delivery-cities' && !parsed.data.query)) return json({ message: 'Choose a country and enter a valid location search.' }, 400)
    const rate = await checkRateLimit({ ...RATE_LIMITS.QUERY, identifier: 'dev-dashboard:delivery-locations' })
    if (!rate.success) return createRateLimitResponse(rate, 'Too many requests. Please wait a moment.')
    const live = process.env.DEV_DASHBOARD_LIVE_DELIVERY_QUOTES === 'true'
    if (path[1] === 'delivery-options') return json(await getDeliveryLocationOptions(parsed.data.countryCode, live))
    try {
      return json({ suggestions: live ? await suggestDeliveryCities({ ...parsed.data, query: parsed.data.query! }) : [] })
    } catch {
      return json({ message: 'City suggestions are unavailable. Enter your city manually.' }, 503)
    }
  }
  const saveQuote = path.length === 2 && path[1] === 'delivery'
  if (saveQuote && request.method === 'GET') return json({ delivery: store.deliveryQuote ?? null, checkoutInAppUnavailable: true })
  if ((saveQuote || (path.length === 2 && path[1] === 'delivery-quote')) && request.method === 'POST') {
    if (saveQuote && store.awardPayment.status !== 'paid') return json({ message: 'Confirm your award payment before arranging delivery.' }, 409)
    const payload = await readBody(request) ?? {}
    const { contact, ...previewAddress } = payload
    const { recipientName, phone, ...orderAddress } = payload
    const recipient = saveQuote ? deliveryContactSchema.safeParse({ recipientName, phone }) : deliveryContactSchema.optional().safeParse(contact)
    if (!recipient.success) return json({ message: 'Check the recipient and phone.' }, 400)
    const parsed = deliveryPreviewSchema.safeParse(saveQuote ? orderAddress : previewAddress)
    if (!parsed.success) return json({ message: parsed.error.issues[0]?.message ?? 'Check your delivery details.' }, 400)
    const details = parsed.data
    if (saveQuote && details.countryCode !== 'NG') return json({ message: 'Submit an international delivery request.' }, 400)
    let quote: DeliveryPreviewQuote
    if (process.env.DEV_DASHBOARD_LIVE_DELIVERY_QUOTES === 'true') {
      const rate = await checkRateLimit({ ...RATE_LIMITS.QUERY, identifier: 'dev-dashboard:live-delivery' })
      if (!rate.success) return createRateLimitResponse(rate, 'Too many quote requests. Please wait a moment.')
      const result = await getLiveDeliveryPreview(details, recipient.data && { ...recipient.data, email: store.profile.email })
      if (!result.ok) return json({ message: result.message, code: result.code }, result.status)
      quote = result.quote
    } else {
      if (details.deliveryMode === 'service_centre' && details.serviceCentreId !== 9001)
        return json({ message: 'Choose the sample GIG centre for this preview.' }, 400)
      quote = {
        amountMinor: details.countryCode !== 'NG' ? 9_200_000 : details.deliveryMode === 'home' ? DEMO_HOME_DELIVERY_PRICE_KOBO : 700_000,
        currency: 'NGN', deliveryMode: details.deliveryMode, sample: true,
        ...(details.countryCode !== 'NG' ? { international: true } : {}),
        destination: details.deliveryMode === 'service_centre' ? `Sample GIG collection centre, ${details.state}` : [details.addressLine1, details.city, details.state, details.country].filter(Boolean).join(', '),
      }
    }
    if (!saveQuote || !recipient.data) return json({ quote })
    store.deliveryQuote = {
      ...details, ...recipient.data, id: crypto.randomUUID(), status: 'quoted',
      country: details.country, currency: quote.currency, amountMinor: quote.amountMinor,
      destination: quote.destination ?? '', courierName: quote.sample ? 'Sample delivery quote' : quote.courierName,
      deliveryEta: quote.deliveryEta, expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
      waybill: null, paidAt: null, trackingUrl: null,
    }
    return json({ delivery: store.deliveryQuote, quote })
  }
  if (path[1] === 'service-centres' && path.length === 2 && request.method === 'GET') {
    const params = requestUrl(request).searchParams
    const state = nigeriaState(params.get('state') ?? '')
    const city = params.get('city')?.trim() ?? ''
    if (!state || city.length > 100) return json({ message: 'Choose a valid Nigerian state or FCT.' }, 400)
    if (process.env.DEV_DASHBOARD_LIVE_DELIVERY_QUOTES === 'true') {
      const rate = await checkRateLimit({ ...RATE_LIMITS.QUERY, identifier: 'dev-dashboard:live-delivery' })
      if (!rate.success) return createRateLimitResponse(rate, 'Too many requests. Please wait a moment.')
      try {
        return json({ serviceCentres: await getLiveDeliveryCentres(state.name, city) })
      } catch {
        return json({ message: 'We could not check GIG collection centres right now.', code: 'service_centre_unavailable' }, 503)
      }
    }
    return json({ serviceCentres: [{ id: 9001, name: 'Sample GIG collection centre', address: `${[city, state.name].filter(Boolean).join(', ')} · Local preview only` }] })
  }
  const paymentRead = path[1] === 'payment' && path.length === 2 && request.method === 'GET'
  const paymentReconcile = path[1] === 'payment' && path[2] === 'reconcile' && path.length === 3 && request.method === 'POST'
  if (paymentRead || paymentReconcile) {
    const callback = paymentRead && requestUrl(request).searchParams.get('payment') === 'done'
    const payment = store.awardPayment

    // The local checkout is intentionally deterministic: only the explicit
    // callback URL can complete the pending attempt, and it can do so once.
    if (
      callback &&
      payment.status === 'pending' &&
      payment.attempt &&
      !payment.callbackConsumed
    ) {
      const paidAt = new Date().toISOString()
      payment.status = 'paid'
      payment.confirmedPayment = {
        currency: payment.attempt.currency,
        amountMinor: payment.attempt.amountMinor,
        paidAt,
      }
      payment.attempt = null
      payment.callbackConsumed = true
    }

    return json({
      status: payment.status,
      priceOptions: DEMO_AWARD_PRICE_OPTIONS,
      currentAttempt: payment.status === 'paid' ? null : payment.attempt,
      confirmedPayment: payment.confirmedPayment,
      needsPayment: payment.status !== 'paid',
      awardReceived: store.awardOrder?.status === 'delivered',
    })
  }

  if (path[1] === 'payment' && path[2] === 'coupon' && path.length === 3 && request.method === 'POST') {
    const body = await readBody(request)
    if (body?.useDefaultCoupon !== true || Object.keys(body).length !== 1) {
      return json({ message: 'This coupon is unavailable in the local preview.' }, 422)
    }
    const payment = store.awardPayment
    return json(payment.status === 'paid' || payment.attempt ? null : AWARD_COUPON_QUOTE)
  }

  if (path[1] === 'payment' && path[2] === 'checkout' && path.length === 3 && request.method === 'POST') {
    const body = await readBody(request)
    const keys = body ? Object.keys(body) : []
    if (
      !body ||
      keys.some((key) => key !== 'countryCode' && key !== 'email' && key !== 'useDefaultCoupon') ||
      ('useDefaultCoupon' in body && body.useDefaultCoupon !== true) ||
      typeof body.countryCode !== 'string' ||
      typeof body.email !== 'string' ||
      body.email.trim().length > 320 ||
      !/^\S+@\S+\.\S+$/.test(body.email.trim())
    ) {
      return json({ message: 'Enter your billing country and a valid email address.' }, 400)
    }

    try {
      normalizeMagazineCountryCode(body.countryCode)
    } catch {
      return json({ message: 'Select a valid country.' }, 400)
    }

    if (store.awardPayment.status === 'paid') {
      return json({ message: 'Your award payment is already confirmed.' }, 409)
    }

    if (store.awardPayment.status === 'pending' && store.awardPayment.attempt) {
      return json({ message: 'A payment checkout is already being confirmed.' }, 409)
    }

    const selectedOption = body.useDefaultCoupon
      ? AWARD_COUPON_QUOTE
      : DEMO_AWARD_PRICE_OPTIONS.find((option) => option.currency === 'USD')
    if (!selectedOption) return json({ message: 'Award checkout is unavailable. Please try again.' }, 503)

    const attemptId = nextId(store, 'demo-bachs-attempt')
    store.awardPayment = {
      status: 'pending',
      selectedCurrency: selectedOption.currency,
      attempt: {
        id: attemptId,
        currency: selectedOption.currency,
        amountMinor: selectedOption.amountMinor,
        status: 'open',
        expiresAt: null,
        checkoutUrl: awardReturnPath({ paymentDone: true, demo: true }),
      },
      confirmedPayment: null,
      callbackConsumed: false,
    }

    return json({
      checkoutUrl: awardReturnPath({ paymentDone: true, demo: true }),
      attemptId,
    })
  }

  const awardPriceKobo = 2_500_000
  if (path.length === 1 && request.method === 'GET') {
    return json({
      order: store.awardOrder,
      awardPriceKobo,
      needsClaim: needsClaim(store.awardOrder?.status ?? null),
    })
  }
  if (path[1] === 'quote' && request.method === 'POST') {
    const body = await readBody(request)
    if (!body) return json({ message: 'Invalid request body.' }, 400)
    const now = new Date().toISOString()
    store.awardOrder = {
      id: 'demo-award-order-1',
      status: 'quoted',
      recipientName: String(body.recipientName ?? store.profile.name),
      phone: String(body.phone ?? ''),
      email: String(body.email ?? store.profile.email),
      addressLine1: String(body.addressLine1 ?? ''),
      addressLine2: String(body.addressLine2 ?? ''),
      city: String(body.city ?? ''),
      state: String(body.state ?? ''),
      country: String(body.country ?? ''),
      postalCode: String(body.postalCode ?? ''),
      awardAmountKobo: awardPriceKobo,
      shippingAmountKobo: DEMO_HOME_DELIVERY_PRICE_KOBO,
      totalAmountKobo: totalKobo(awardPriceKobo, DEMO_HOME_DELIVERY_PRICE_KOBO),
      currency: 'NGN',
      quoteExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      waybill: null,
      trackingUrl: null,
      deliveryStatus: null,
      paidAt: null,
      createdAt: now,
    }
    return json({ order: store.awardOrder, message: 'Local demo shipping quote generated.' })
  }
  if (path[1] === 'checkout' && request.method === 'POST') {
    if (!store.awardOrder) return json({ message: 'Add delivery details first.' }, 400)
    const paidAt = new Date().toISOString()
    store.awardOrder.status = 'paid'
    store.awardOrder.paidAt = paidAt
    return json({
      authorizationUrl: awardReturnPath({ paymentDone: true, demo: true }),
      reference: 'LOCAL-DEMO-PAYMENT',
    })
  }
  if (path[1] === 'track' && request.method === 'GET') {
    if (!store.awardOrder) return json({ message: 'Award order not found.' }, 404)
    return json({ order: store.awardOrder, message: 'Preview tracking only. No real courier shipment has been created.' })
  }
  return null
}

function routeMagazinePayment(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path[1] !== 'payment') return null

  if (path.length === 2 && request.method === 'GET') {
    const params = requestUrl(request).searchParams
    if (params.get('payment') === 'done' && params.get('demo') === '1'
      && store.magazinePayment.status === 'pending' && store.magazinePayment.attempt
      && !store.magazinePayment.callbackConsumed) {
      store.magazinePayment.status = 'paid'
      store.magazinePayment.attempt.status = 'succeeded'
      store.magazinePayment.callbackConsumed = true
    }
    const campaign = DEFAULT_AWARDEE_JOURNEY_SETTINGS.magazineCampaign
    const attempt = store.magazinePayment.attempt
    return json({
      payment: {
        campaign,
        orderStatus: store.magazinePayment.status,
        applicationEligible: store.magazinePayment.status === 'paid',
        currentAttempt: store.magazinePayment.status === 'paid' || !attempt ? null : {
          id: attempt.id,
          status: attempt.status,
          currency: attempt.currency,
          amountMinor: attempt.amountMinor,
          expiresAt: null,
          checkoutUrl: attempt.checkoutUrl,
        },
      },
    })
  }

  if (path.length === 3 && path[2] === 'checkout' && request.method === 'POST') {
    return readBody(request).then((body) => {
      if (!body || Object.keys(body).some((key) => !['name', 'email', 'countryCode'].includes(key))
        || Object.keys(body).length !== 3
        || typeof body.name !== 'string' || !body.name.trim()
        || typeof body.email !== 'string' || !/^\S+@\S+\.\S+$/.test(body.email.trim())
        || typeof body.countryCode !== 'string') {
        return json({ message: 'Enter your name, a valid email, and country to continue.' }, 400)
      }
      if (store.magazinePayment.status === 'paid') return json({ message: 'Your magazine payment is already confirmed.' }, 409)
      if (store.magazinePayment.status === 'pending' && store.magazinePayment.attempt) {
        return json({ message: 'A magazine payment is already being confirmed.' }, 409)
      }

      const campaign = DEFAULT_AWARDEE_JOURNEY_SETTINGS.magazineCampaign
      if (!campaign.applicationOpen) return json({ message: 'This magazine campaign is closed to new payments.' }, 409)
      let currency: AwardPaymentCurrency
      try {
        currency = magazineBillingCurrency(body.countryCode)
      } catch {
        return json({ message: 'Select a valid country.' }, 400)
      }
      const amountMinor = currency === 'NGN' ? campaign.ngnAmountMinor : campaign.usdAmountMinor
      const attemptId = nextId(store, 'demo-magazine-payment')
      const checkoutUrl = '/dashboard/me/feature?payment=done&demo=1'
      store.magazinePayment = {
        status: 'pending',
        selectedCurrency: currency,
        attempt: { id: attemptId, currency, amountMinor, status: 'open', checkoutUrl },
        callbackConsumed: false,
      }
      return json({ checkoutUrl, attemptId })
    })
  }

  return null
}

async function routePortfolioCover(request: NextRequest, path: string[], store: DemoDashboardStore) {
  if (path[1] === 'download' && request.method === 'GET') {
    const coverUrl = store.profile.portfolioCoverUrl ?? ''
    const match = coverUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/)
    if (!match) return json({ message: 'Create your cover before downloading it.' }, 404)
    const image = Buffer.from(match[1], 'base64')
    return new Response(image, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': 'attachment; filename="afl-2026-cover.png"',
        'Content-Length': String(image.byteLength),
        'Content-Type': 'image/png',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
  if (path[1] !== 'generations') return null
  if (path.length === 3 && path[2] === 'current' && request.method === 'GET') return json({ enabled: true, coverUrl: store.profile.portfolioCoverUrl ?? null })
  if (path.length === 2 && request.method === 'POST') {
    const form = await request.formData()
    const file = form.get('portrait')
    if (!(file instanceof File)) return json({ message: 'Choose a portrait photo to continue.' }, 400)
    if (form.get('consent') !== 'true') return json({ message: 'Confirm that you have permission to use this photo.' }, 400)
    let fields: PortfolioCoverFields = {}
    try { fields = JSON.parse(String(form.get('fields') ?? '{}')) as PortfolioCoverFields } catch { return json({ message: 'Check the name shown on your cover.' }, 400) }
    const original = Buffer.from(await file.arrayBuffer())
    const validation = validatePortraitUpload(original, file.type)
    if (!validation.ok) return json({ message: validation.code === 'too_large' ? 'Portrait must be 8 MB or smaller.' : 'Upload a valid JPG, PNG or WebP image.' }, 400)
    const portrait = await preparePortrait(original)
    const rendered = await renderPortfolioCover({ portrait, memberName: fields.name || store.profile.name, fields })
    const coverUrl = `data:image/png;base64,${rendered.toString('base64')}`
    store.profile.portfolioCoverUrl = coverUrl
    return json({ coverUrl })
  }
  return json({ message: 'Local portfolio cover demo route not implemented.' }, 501)
}

export async function handleDemoMemberRequest(
  request: NextRequest,
  path: string[],
  demoStore?: DemoDashboardStore,
  environment = process.env.NODE_ENV,
): Promise<Response> {
  if (!hasValidDemoSession(request, environment)) {
    return json({ message: 'Authentication required.' }, 401)
  }
  const store = demoStore ?? getDemoDashboardStore()
  if (!demoStore && (path[0] === 'me' || path[0] === 'project100')) {
    try {
      restoreProject100Preview(store)
    } catch {
      console.warn('[project100-preview] Could not read local state')
      return json({ message: 'Could not load the local Project100 preview. Try again.' }, 503)
    }
  }

  let response: Response | null = null
  switch (path[0]) {
    case 'programme-interest': {
      if (path.length !== 1) break
      const asInterest = (id: string) => ({ id, kind: 'community', activity_id: null })
      if (request.method === 'GET') {
        const interests = store.programmeInterest ? [asInterest(store.programmeInterest.id)] : []
        return json(request.nextUrl.searchParams.get('scope') === 'community' ? { interests } : { activities: [], interests })
      }
      if (request.method === 'POST') {
        const parsed = interestSchema.safeParse(await readBody(request))
        if (!parsed.success || parsed.data.kind !== 'community') {
          return json({ message: 'Check your answers and confirm before submitting.' }, 400)
        }
        if (store.programmeInterest) return json({ interest: asInterest(store.programmeInterest.id), alreadyRecorded: true })
        const id = randomUUID()
        store.programmeInterest = { id, details: parsed.data.community_details }
        return json({ interest: asInterest(id) }, 201)
      }
      if (request.method === 'DELETE') {
        const body = await readBody(request)
        if (store.programmeInterest && body?.id === store.programmeInterest.id) delete store.programmeInterest
        return json({ message: 'Interest withdrawn.' })
      }
      break
    }
    case 'project100': {
      if (path.join('/') === 'project100/impact/profile') {
        if (!store.project100Membership) return json({ message: 'Choose your community first.' }, 409)
        if (request.method === 'PATCH') {
          const patch = impactBioPatch.safeParse(await readBody(request))
          if (!patch.success) return json({ message: 'Invalid bio.' }, 400)
          if (!saveProject100Preview(store, patch.data)) return json({ message: project100PreviewSaveError }, 503)
        } else if (request.method === 'POST' || request.method === 'DELETE') {
          const profileKey = request.method === 'POST' ? store.project100ProfileKey ?? randomUUID() : null
          if (!saveProject100Preview(store, { profileKey })) return json({ message: project100PreviewSaveError }, 503)
        } else if (request.method !== 'GET') return json({ message: 'Method not allowed.' }, 405)
        return json({ key: store.project100ProfileKey ?? null, bio: store.project100ImpactBio ?? '' })
      }
      if (path.length === 3 && path[1] === 'impact' && path[2] === 'community') {
        const { demoProject100Community } = await import('./project100-community')
        return demoProject100Community(request, store)
      }
      if (path.length === 3 && path[1] === 'impact' && path[2] === 'reminders') {
        const { demoProject100Reminders } = await import('./project100-community')
        return demoProject100Reminders(request, store)
      }
      if (path.length === 3 && path[1] === 'impact' && path[2] === 'updates') {
        const { demoProject100Updates } = await import('./project100-updates')
        return demoProject100Updates(request, store)
      }
      if (path.length === 3 && path[1] === 'impact' && (path[2] === 'candidates' || path[2] === 'documents')) {
        const { demoProject100Candidates, demoProject100Documents } = await import('./project100-records')
        return path[2] === 'candidates' ? demoProject100Candidates(request, store) : demoProject100Documents(request, store)
      }
      if (path.length !== 2 || path[1] !== 'impact') break
      const { demoProject100Funding, simulateProject100Checkout, reconcileDemoProject100Checkout } = await import('./project100-payments')
      const selectedGroup = request.nextUrl.searchParams.get('group')
      const funding = demoProject100Funding(store, selectedGroup)
      const groups = demoProject100Groups.map(group => ({
        ...group,
        raised: funding.raisedByGroup.get(group.id) ?? { NGN: 0, USD: 0 },
        spent: { NGN: 0, USD: 0 },
        members: store.project100Membership?.group_id === group.id ? 1 : 0,
      }))
      if (request.method === 'POST') {
        const body = await request.json().catch(() => null)
        if (body?.action === 'checkout')
          return androidCheckoutRejection(request) ?? simulateProject100Checkout(store, body.input)
        if (body?.action === 'reconcile')
          return reconcileDemoProject100Checkout(store, body.input)
        if (body?.action !== 'join') return json({ message: 'Choose a supported Project100 action.' }, 400)
        const parsed = joinSchema.safeParse(body.input)
        if (!parsed.success || !groups.some(group => group.id === parsed.data.groupId && isImpactDestination(group)))
          return json({ message: 'Choose an available impact group.' }, 400)
        const groupId = parsed.data.groupId
        if (store.project100Membership && store.project100Membership.group_id !== groupId)
          return json({ message: 'Your Project100 group is already confirmed and cannot be changed.' }, 409)
        if (!store.project100Membership && !saveProject100Preview(store, { membership: {
          group_id: groupId,
          residence_country: parsed.data.residenceCountry ?? 'Unspecified',
          residence_state: parsed.data.residenceState ?? null,
        } })) return json({ message: project100PreviewSaveError }, 503)
        return json({ groupId })
      }
      if (request.method !== 'GET') break
      const view: ImpactView = {
        groups, membership: store.project100Membership ?? null,
        projects: [], supporters: funding.supporters, memberNames: [], spending: [], contributions: funding.contributions,
        updates: (store.project100Updates ?? [])
          .filter(({ update, membersOnly }) => update.group_id === selectedGroup && (!membersOnly || selectedGroup === store.project100Membership?.group_id))
          .map(({ update }) => update),
        totals: { raised: funding.totals, spent: { NGN: 0, USD: 0 } },
        checkoutEnabled: !isAndroidPlayRequest(request), checkoutPreview: true, canSupportAnyGroup: false,
      }
      if (request.nextUrl.searchParams.get("report") === "1") {
        if (selectedGroup) view.myConfirmedTotal = funding.raisedByGroup.get(selectedGroup) ?? { NGN: 0, USD: 0 }
        const groupId = store.project100Membership?.group_id
        const goal = store.project100Community?.goal
        view.reportGoals = groupId && goal ? {
          [groupId]: { children: goal.children, targetMinor: goal.targetMinor, currency: goal.currency },
        } : {}
      }
      response = json(view)
      break
    }
    case 'recommendation-letters': {
      if (path.length === 2 && path[1] === 'recommender' && request.method === 'GET') {
        const { recommenderResponse } = await import('@/lib/award-letters/recommender')
        return recommenderResponse()
      }
      if (path.length !== 1 || !['GET', 'POST'].includes(request.method)) break
      const { handleDemoRecommendations } = await import('@/lib/award-letters/recommendations-demo')
      return handleDemoRecommendations(request, store, pickupPaymentState(store.awardPayment))
    }
    case 'award-certificate': {
      if (path.length !== 1 || request.method !== 'GET') break
      const { renderAwardCertificate } = await import('@/lib/award-certificates/pdf')
      return renderAwardCertificate(store.profile.name, true)
    }
    case 'award-letters': {
      if (path.length !== 1 || request.method !== 'POST') break
      const { parseLetterRequest } = await import('@/lib/award-letters/request')
      const input = await parseLetterRequest(request)
      if (!input) return json({ message: 'Check the name, recipient and opportunity fields.' }, 400)
      if (input.kind !== 'invitation') return json({ message: 'Create recommendation letters from Saved letters.' }, 400)
      const { renderLetter } = await import('@/lib/award-letters/render')
      try {
        return Response.json(await renderLetter(input, '2026', true), {
          headers: { 'Cache-Control': 'private, no-store' },
        })
      } catch (error) {
        return error instanceof RangeError
          ? json({ message: error.message }, 400)
          : json({ message: 'Your letter could not be prepared. Please try again.' }, 503)
      }
    }
    case 'festival-rsvp': {
      if (path.length !== 1 || !['GET', 'POST'].includes(request.method)) break
      if (!canAttendFestival(store.profile.status)) return json({ message: 'This form is available to approved Top100 awardees.' }, 403)
      if (request.method === 'POST') {
        const parsed = festivalResponseSubmissionSchema.safeParse(await readBody(request))
        if (!parsed.success) return json({ message: 'Check your entries and try again.' }, 400)
        const current = store.festivalResponse ?? { attending: null, awardee: null, guest: null, dispatch: null }
        store.festivalResponse = 'rsvp' in parsed.data
          ? { ...parsed.data.rsvp, dispatch: parsed.data.rsvp.pickup === 'dispatch' ? current.dispatch : null }
          : { ...current, pickup: 'dispatch', dispatch: parsed.data.dispatch }
      }
      return json({ response: store.festivalResponse ?? null })
    }
    case 'festival-interest': {
      if (!canAttendFestival(store.profile.status))
        return json({ message: 'Festival registration is available to approved Top100 awardees.' }, 403)
      const payment = pickupPaymentState(store.awardPayment)
      if (path[1] === 'ticket' && request.method === 'GET') {
        if (payment !== 'confirmed') return json({ message: 'Confirmed award payment is required to download your ticket.' }, payment === 'unavailable' ? 503 : 403)
        if (!store.festivalTicket || !store.festivalInterest) return json({ message: 'Register for the festival to get your ticket.' }, 404)
        const { renderFestivalTicket } = await import('@/lib/festival/ticket')
        return new Response(new Uint8Array(await renderFestivalTicket({ ...store.festivalInterest, id: `PREVIEW-${store.festivalTicket.id}` })), { headers: {
          'Content-Type': 'image/png', 'Content-Disposition': 'attachment; filename="festival-preview-ticket.png"', 'Cache-Control': 'private, no-store',
        } })
      }
      if (path[1] === 'ticket-email' && request.method === 'POST') {
        if (!store.festivalTicket || payment !== 'confirmed') return json({ message: 'Register with confirmed award payment before requesting a ticket.' }, 409)
        return json({ interest: store.festivalInterest, payment, ticket: store.festivalTicket })
      }
      if (path.length > 1) break
      if (request.method === 'POST') {
        const parsed = festivalInterestSchema.safeParse(await readBody(request))
        if (!parsed.success) return json({ message: parsed.error.issues[0]?.message ?? 'Check your details.' }, 400)
        if (payment !== 'confirmed') return json({ message: 'Confirmed award payment is required before festival registration.', payment }, payment === 'unavailable' ? 503 : 409)
        store.festivalInterest = { ...parsed.data, updatedAt: new Date().toISOString() }
        store.festivalTicket ??= { id: randomUUID(), registeredAt: new Date().toISOString(), emailStatus: 'preview' }
      } else if (request.method !== 'GET') break
      response = json({
        interest: store.festivalInterest ?? null,
        payment,
        ticket: payment === 'confirmed' ? store.festivalTicket ?? null : null,
      })
      break
    }
    case 'onboarding-journey':
      response = await routeAwardeeJourney(request, store)
      break
    case 'visits':
      response = json({ count: 1 })
      break
    case 'onboarding': {
      if (request.method !== 'POST') break
      const body = await readBody(request)
      if (!body) return json({ message: 'Invalid form.' }, 400)
      if (body.reset === true) {
        store.profile.onboardingCompletedAt = null
        store.profile.onboardingStep = 0
        store.top100MomentCompletedAt = null
        return json({ member: store.profile })
      }
      if (body.complete) {
        const error = validateOnboarding(body)
        if (error) return json({ message: error }, 400)
      }
      for (const key of ['headline', 'location', 'field', 'bio'] as const) if (typeof body[key] === 'string') store.profile[key] = body[key].trim()
      store.profile.onboardingStep = Number(body.step) || 0
      if (body.complete) store.profile.onboardingCompletedAt = new Date().toISOString()
      response = json({ member: store.profile })
      break
    }
    case 'me':
      response = await routeMe(request, store)
      break
    case 'avatar': {
      if (request.method !== 'POST') break
      const formData = await request.formData()
      const file = formData.get('file')
      if (!(file instanceof File) || file.size === 0) {
        response = json({ error: 'No file provided.' }, 400)
        break
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        response = json({ error: 'Choose a JPG, PNG, or WebP image.' }, 400)
        break
      }
      if (file.size > 5 * 1024 * 1024) {
        response = json({ error: 'File size too large. Maximum size is 5MB.' }, 400)
        break
      }

      const processed = await processUpload(await file.arrayBuffer(), AVATAR_PRESET, file.type)
      // Keep local preview usable even when a storage bucket is not configured.
      // When storage is available, prefer the same persistent media path used
      // by the production avatar endpoint.
      let avatarUrl = `data:${processed.contentType};base64,${processed.data.toString('base64')}`
      try {
        const uploaded = await uploadMedia({
          bucket: process.env.SUPABASE_AVATARS_BUCKET ?? 'avatars',
          path: `users/${DEMO_MEMBER_ID}-${Date.now()}.${processed.extension}`,
          body: processed.data,
          contentType: processed.contentType,
          cacheControl: String(60 * 60 * 24 * 365),
          upsert: false,
        })
        if (uploaded.publicUrl) avatarUrl = uploaded.publicUrl
      } catch (error) {
        console.warn('[demo-avatar] storage unavailable; using local preview avatar', error)
      }
      store.profile.avatarUrl = avatarUrl
      response = json({ url: avatarUrl })
      break
    }
    case 'posts':
      response = await routePosts(request, path, store)
      break
    case 'conversations':
      response = await routeConversations(request, path, store)
      break
    case 'notifications':
      if (request.method === 'GET') return json({ unreadCount: store.notifications.filter(item => !item.readBy.includes(DEMO_MEMBER_ID)).length })
      if (request.method === 'PATCH') {
        const body = await readBody(request)
        const ids = body?.all === true ? null : new Set([String(body?.notificationId ?? '')])
        for (const item of store.notifications) {
          if ((!ids || ids.has(item.id)) && !item.readBy.includes(DEMO_MEMBER_ID)) item.readBy.push(DEMO_MEMBER_ID)
        }
        response = json({ ok: true })
      }
      break
    case 'features':
      if (request.method === 'POST') {
        if (store.magazinePayment.status !== 'paid') {
          return json({ message: 'Pay the separate magazine feature fee before submitting your application.' }, 402)
        }
        const body = await readBody(request)
        if (!body?.title || !body?.summary) return json({ message: 'Add a title and summary.' }, 400)
        const submission = {
          id: nextId(store, 'demo-feature'),
          memberId: DEMO_MEMBER_ID,
          memberName: store.profile.name,
          title: String(body.title),
          category: ['bio', 'story', 'product', 'project'].includes(body.category) ? body.category : 'story',
          summary: String(body.summary),
          contactEmail: String(body.contactEmail ?? store.profile.email),
          status: 'pending',
          createdAt: new Date().toISOString(),
        } as const
        store.featureSubmissions.push(submission)
        response = json({ submission }, 201)
      }
      break
    case 'groups':
      response = await routeGroups(request, path, store)
      break
    case 'whatsapp-group': {
      if (request.method !== 'POST') break
      if (store.profile.status !== 'approved') {
        response = json({ message: 'Approved members can access WhatsApp groups.' }, 403)
        break
      }
      const created = store.whatsappGroupKey === null
      if (created) store.whatsappGroupKey = Object.values(WHATSAPP_GROUPS)[randomInt(0, 3)].key
      const group = getWhatsAppGroup(store.whatsappGroupKey)
      if (!group) {
        response = json({ message: 'Your group could not be loaded. Please try again.' }, 500)
        break
      }
      response = json({ group, created })
      break
    }
    case 'opportunities':
      response = await routeOpportunities(request, path, store)
      break
    case 'event-invitations':
      response = await routeInvitations(request, path, store)
      break
    case 'contributions':
      response = await routeContributions(request, path, store)
      break
    case 'award':
      response = await routeAward(request, path, store)
      break
    case 'magazine':
      response = await routeMagazinePayment(request, path, store)
      break
    case 'portfolio-cover':
      response = await routePortfolioCover(request, path, store)
      break
  }

  return response ?? json({ message: `Local dashboard demo route not implemented: ${request.method} /${path.join('/')}` }, 501)
}
