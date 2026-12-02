import sharp from 'sharp'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from '@/lib/dev-dashboard/auth'
import { handleDemoMemberRequest } from '@/lib/dev-dashboard/handler'
import { createDemoDashboardStore, type DemoDashboardStore } from '@/lib/dev-dashboard/store'

function demoRequest(method: string, pathname: string, body?: unknown, authenticated = true) {
  const headers = new Headers({ host: 'localhost:3000' })
  if (authenticated) {
    headers.set('cookie', `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}`)
  }
  if (body !== undefined) headers.set('content-type', 'application/json')

  return new NextRequest(`http://localhost:3000/api/member/${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function call(
  store: DemoDashboardStore,
  method: string,
  pathname: string,
  body?: unknown,
  authenticated = true,
) {
  const request = demoRequest(method, pathname, body, authenticated)
  const pathSegments = request.nextUrl.pathname
    .replace(/^\/api\/member\/?/, '')
    .split('/')
    .filter(Boolean)
  const response = await handleDemoMemberRequest(request, pathSegments, store, 'development')
  return { response, data: await response.json() }
}

describe('interactive local dashboard demo API', () => {
  let store: DemoDashboardStore

  beforeEach(() => {
    vi.stubEnv('PORTFOLIO_IMAGE_GENERATION_DEMO', '1')
    store = createDemoDashboardStore()
  })

  it('rejects requests without the local demo session', async () => {
    const { response, data } = await call(store, 'GET', 'me', undefined, false)
    expect(response.status).toBe(401)
    expect(data.message).toBe('Authentication required.')
  })

  it('loads the saved Iwo doorstep request with the original address and branch request', async () => {
    const iwoDispatch = {
      recipient: 'Amina Example', phone: '+2348031234567', country: 'Nigeria', city: 'Iwo', region: 'Osun',
      address: '12 Sample Street, near the sample market', postalCode: '',
    }
    expect((await call(store, 'GET', 'festival-rsvp')).data).toEqual({ response: null })
    expect((await call(store, 'POST', 'festival-rsvp', { iwoDispatch })).response.status).toBe(200)
    expect((await call(store, 'GET', 'festival-rsvp')).data.response).toMatchObject({
      pickup: 'dispatch', dispatch: { ...iwoDispatch, requestType: 'iwo-doorstep' },
    })
  })

  it('locks the first Project100 destination and returns it on later visits', async () => {
    const path = 'project100/impact'
    const initial = await call(store, 'GET', path)
    const lagos = initial.data.groups.find((group: { state: string }) => group.state === 'Lagos')
    const ghana = initial.data.groups.find((group: { country: string }) => group.country === 'Ghana')
    const nationalGroups = initial.data.groups.filter((group: { country: string }) => group.country !== 'Nigeria')
    expect(nationalGroups.every((group: { state: string | null }) => group.state === null)).toBe(true)
    expect(new Set(nationalGroups.map((group: { country: string }) => group.country)).size).toBe(nationalGroups.length)
    expect(initial.data.membership).toBeNull()
    expect((await call(store, 'POST', path, { action: 'join', input: { groupId: lagos.id } })).response.status).toBe(200)
    expect((await call(store, 'POST', path, { action: 'join', input: { groupId: ghana.id } })).response.status).toBe(409)
    expect((await call(store, 'GET', path)).data.membership.group_id).toBe(lagos.id)
  })

  it('requires the demo member to win the ballot before setting a Project100 goal', async () => {
    const impact = 'project100/impact'
    const community = `${impact}/community`
    const { data } = await call(store, 'GET', impact)
    const groupId = data.groups.find((group: { country: string }) => group.country === 'Cameroon').id
    const submitGoal = { action: 'set-goal', groupId, goal: { children: '10', cost: '30', currency: 'USD', revision: 0 } }
    await call(store, 'POST', impact, { action: 'join', input: { groupId } })

    expect((await call(store, 'POST', community, submitGoal)).response.status).toBe(403)
    await call(store, 'POST', community, { action: 'stand', groupId })
    expect((await call(store, 'POST', community, submitGoal)).response.status).toBe(403)
    await call(store, 'POST', community, { action: 'vote', groupId, candidateId: store.profile.id })

    expect((await call(store, 'POST', community, submitGoal)).response.status).toBe(200)
    expect((await call(store, 'GET', `${community}?group=${groupId}`)).data.goal.targetMinor).toBe(30000)
    expect((await call(store, 'POST', community, submitGoal)).response.status).toBe(409)
  })

  it('loads and persists profile edits', async () => {
    const initial = await call(store, 'GET', 'me')
    expect(initial.data.member.name).toBe('Amara Okafor')

    const updated = await call(store, 'PATCH', 'me', {
      headline: 'Building inclusive climate technology',
      recruiterVisible: false,
    })
    expect(updated.response.status).toBe(200)
    expect(updated.data.member.headline).toBe('Building inclusive climate technology')
    expect(updated.data.member.recruiterVisible).toBe(false)

    const reloaded = await call(store, 'GET', 'me')
    expect(reloaded.data.member.headline).toBe('Building inclusive climate technology')
  })

  it('treats the sample account as already onboarded and only reopens setup on reset', async () => {
    const initial = await call(store, 'GET', 'me')
    expect(initial.data.member.onboardingCompletedAt).toEqual(expect.any(String))

    const reset = await call(store, 'POST', 'onboarding', { reset: true })
    expect(reset.data.member.onboardingCompletedAt).toBeNull()

    const completed = await call(store, 'POST', 'onboarding', {
      headline: store.profile.headline,
      location: store.profile.location,
      field: store.profile.field,
      bio: store.profile.bio,
      step: 4,
      complete: true,
    })
    expect(completed.data.member.onboardingCompletedAt).toEqual(expect.any(String))
  })

  it('persists WhatsApp confirmation across journey reloads and rejects false confirmations', async () => {
    expect((await call(store, 'GET', 'onboarding-journey')).data.journey.whatsappChannelJoinedAt).toBeNull()
    expect((await call(store, 'PATCH', 'onboarding-journey', { whatsappChannelJoined: false })).response.status).toBe(400)
    expect((await call(store, 'PATCH', 'onboarding-journey', { whatsappChannelJoined: true })).response.status).toBe(200)
    const completedAt = (await call(store, 'GET', 'onboarding-journey')).data.journey.whatsappChannelJoinedAt
    expect(completedAt).toEqual(expect.any(String))
    await call(store, 'PATCH', 'onboarding-journey', { whatsappChannelJoined: true })
    expect((await call(store, 'GET', 'onboarding-journey')).data.journey.whatsappChannelJoinedAt).toBe(completedAt)
  })

  it('persists home-screen and published-introduction confirmations across journey reloads', async () => {
    const saved = await call(store, 'PATCH', 'onboarding-journey', {
      homeScreenAdded: true,
      introPublished: true,
    })
    expect(saved.response.status).toBe(200)

    const journey = (await call(store, 'GET', 'onboarding-journey')).data.journey
    expect(journey.homeScreenAddedAt).toEqual(expect.any(String))
    expect(journey.introPublishedConfirmedAt).toEqual(expect.any(String))
    expect(journey.state.coreSteps.find((step: { id: string }) => step.id === 'introduction').complete).toBe(true)
  })

  it('serves and persists the awardee onboarding journey in the local demo', async () => {
    const initial = await call(store, 'GET', 'onboarding-journey')
    expect(initial.response.status).toBe(200)
    expect(initial.data.journey.settings.founderName).toBe('Nwosu Paul Light')
    expect(initial.data.journey.state.coreSteps).toHaveLength(4)
    expect(initial.data.journey.handbook).toMatchObject({ eligible: true, readAt: null, promptSeenAt: null })
    expect(initial.data.journey.state.coreSteps[1]).toMatchObject({ complete: false, status: 'Add your BIO and profile photo' })

    const saved = await call(store, 'PATCH', 'onboarding-journey', { welcomeRead: true })
    expect(saved.data.saved).toBe(true)
    const reloaded = await call(store, 'GET', 'onboarding-journey')
    expect(reloaded.data.journey.state.coreSteps[0].complete).toBe(true)

    const handbookRead = await call(store, 'PATCH', 'onboarding-journey', { handbookRead: true })
    expect(handbookRead.data.saved).toBe(true)
    const handbookReloaded = await call(store, 'GET', 'onboarding-journey')
    expect(handbookReloaded.data.journey.handbook.readAt).toEqual(expect.any(String))
    expect(handbookReloaded.data.journey.state.coreSteps.find((step: { id: string }) => step.id === 'handbook').complete).toBe(true)
  })

  it('keeps Groups locked and prevents local-demo group mutations', async () => {
    const initialGroupCount = store.groups.length
    const list = await call(store, 'GET', 'groups')
    const create = await call(store, 'POST', 'groups', { name: 'A new group' })

    expect(list.response.status).toBe(423)
    expect(list.data).toMatchObject({ locked: true })
    expect(create.response.status).toBe(423)
    expect(store.groups).toHaveLength(initialGroupCount)
  })

  it('assigns the local demo member one WhatsApp group and reuses it on return', async () => {
    const first = await call(store, 'POST', 'whatsapp-group', {
      groupKey: 'group-1',
      inviteUrl: 'https://evil.example',
    })
    const second = await call(store, 'POST', 'whatsapp-group')

    expect(first.response.status).toBe(200)
    expect(first.data.created).toBe(true)
    expect(first.data.group.key).toMatch(/^group-[123]$/)
    expect(first.data.group.inviteUrl).toMatch(/^https:\/\/chat\.whatsapp\.com\//)
    expect(second.data).toEqual({ ...first.data, created: false })
    expect(store.whatsappGroupKey).toBe(first.data.group.key)
  })

  it('includes the approved-member WhatsApp launch notice in the local demo inbox', async () => {
    const { data } = await call(store, 'GET', 'me')
    const notification = data.notifications.find((item: { campaignId?: string }) => item.campaignId === 'afl-whatsapp-member-groups')

    expect(notification).toMatchObject({
      title: 'Your AFL WhatsApp community is here',
      audience: 'approved',
      ctaLabel: 'Discover your group',
      ctaUrl: '/dashboard/discover/groups',
    })
  })

  it('does not assign a WhatsApp group to a local-demo member without approval', async () => {
    store.profile.status = 'pending'

    const { response, data } = await call(store, 'POST', 'whatsapp-group')

    expect(response.status).toBe(403)
    expect(data.group).toBeUndefined()
    expect(store.whatsappGroupKey).toBeNull()
  })

  it('creates, updates, and deletes member posts', async () => {
    const created = await call(store, 'POST', 'posts', {
      title: 'Notes from the demo workspace',
      body: 'This is a long enough demo post body to exercise the interactive editor.',
      status: 'draft',
      tags: ['Leadership'],
    })
    expect(created.response.status).toBe(201)
    expect(created.data.post.title).toBe('Notes from the demo workspace')

    const postId = created.data.post.id as string
    const updated = await call(store, 'PATCH', `posts/${postId}`, {
      title: 'Updated notes from the demo workspace',
      status: 'published',
    })
    expect(updated.data.post.status).toBe('published')
    expect(updated.data.post.publishedAt).toEqual(expect.any(String))

    const removed = await call(store, 'DELETE', `posts/${postId}`)
    expect(removed.response.status).toBe(200)
    const list = await call(store, 'GET', 'posts')
    expect(list.data.posts.some((post: { id: string }) => post.id === postId)).toBe(false)
  })

  it('tracks a published onboarding introduction post in the journey', async () => {
    const created = await call(store, 'POST', 'posts', {
      title: 'My Top100 Africa Future Leaders introduction',
      body: 'I am proud to join the Africa Future Leaders community and share the work I am building.',
      status: 'published',
      tags: ['afl-introduction'],
    })

    expect(created.response.status).toBe(201)
    const journey = (await call(store, 'GET', 'onboarding-journey')).data.journey
    expect(journey.state.coreSteps.find((step: { id: string }) => step.id === 'introduction').complete).toBe(true)
  })

  it('sends direct messages and returns them on the next read', async () => {
    const list = await call(store, 'GET', 'conversations')
    const conversationId = list.data.conversations[0].id as string

    const sent = await call(store, 'POST', `conversations/${conversationId}`, {
      body: 'Hello from the local dashboard demo.',
    })
    expect(sent.response.status).toBe(201)
    expect(sent.data.message.mine).toBe(true)

    const detail = await call(store, 'GET', `conversations/${conversationId}`)
    expect(detail.data.messages.at(-1).body).toBe('Hello from the local dashboard demo.')
  })

  it('marks notifications read and stores a feature submission', async () => {
    const marked = await call(store, 'PATCH', 'notifications', { all: true })
    expect(marked.data.ok).toBe(true)

    store.magazinePayment.status = 'paid'

    const feature = await call(store, 'POST', 'features', {
      memberId: 'demo-member-1',
      memberName: 'Amara Okafor',
      title: 'Climate founders to watch',
      category: 'story',
      summary: 'A local-only feature submission for dashboard testing.',
      contactEmail: 'demo@top100.local',
    })
    expect(feature.response.status).toBe(201)

    const me = await call(store, 'GET', 'me')
    expect(me.data.notifications.every((notification: { readBy: string[] }) => notification.readBy.length === 1)).toBe(true)
    expect(me.data.featureSubmissions.at(-1).title).toBe('Climate founders to watch')
  })

  it('saves community contributions for the admin inbox', async () => {
    const submitted = await call(store, 'POST', 'contributions', {
      campaign: 'volunteer',
      kind: 'services',
      area: 'partnership-team',
      name: 'Amara Okafor',
      details: '',
      consent: true,
    })

    expect(submitted.response.status).toBe(201)
    expect(submitted.data).toMatchObject({ saved: true, adminUrl: '/admin/messages' })
    expect(store.messages[0]).toMatchObject({
      type: 'volunteer',
      status: 'unread',
      subject: expect.stringContaining('Services'),
    })
    expect(store.messages[0].message).toContain('Focus area: Partnership team')
  })

  it('persists opportunity bookmarks and reflects the empty invitation state', async () => {
    const opportunities = await call(store, 'GET', 'opportunities')
    const opportunityId = opportunities.data.opportunities[0].id as string
    const saved = await call(store, 'POST', `opportunities/${opportunityId}`)
    expect(saved.data.isSaved).toBe(true)
    const savedOnly = await call(store, 'GET', 'opportunities?saved=1')
    expect(savedOnly.data.opportunities.map((item: { id: string }) => item.id)).toContain(opportunityId)

    const invitations = await call(store, 'GET', 'event-invitations')
    expect(invitations.data.invitations).toEqual([])
  })

  it('simulates award quoting without an external provider', async () => {
    const quote = await call(store, 'POST', 'award/quote', {
      recipientName: 'Amara Okafor',
      phone: '+2348000000000',
      email: 'demo@top100.local',
      addressLine1: '1 Demo Street',
      city: 'Lagos',
      state: 'Lagos',
      country: 'Nigeria',
    })
    expect(quote.data.order.shippingAmountKobo).toBe(950000)
    expect(quote.data.order.totalAmountKobo).toBe(3450000)

    const awaitingClaim = await call(store, 'GET', 'award')
    expect(awaitingClaim.data.needsClaim).toBe(true)

    const checkout = await call(store, 'POST', 'award/checkout')
    expect(checkout.data.authorizationUrl).toBe('/dashboard/me/award/payment?payment=done&demo=1')

    const completed = await call(store, 'GET', 'award')
    expect(completed.data.order.status).toBe('paid')
    expect(completed.data.order.paidAt).toEqual(expect.any(String))
  })

  it('simulates the Bachs award-fee contract without delivery data', async () => {
    const initial = await call(store, 'GET', 'award/payment')
    expect(initial.response.status).toBe(200)
    expect(initial.data).toMatchObject({
      status: 'unpaid',
      needsPayment: true,
      priceOptions: [
        { currency: 'NGN', amountMinor: 2_500_000, display: '₦25,000' },
        { currency: 'USD', amountMinor: 2_000, display: '$20' },
      ],
      currentAttempt: null,
      confirmedPayment: null,
    })
    expect(JSON.stringify(initial.data)).not.toMatch(/shipping|gig|address/i)

    const invalid = await call(store, 'POST', 'award/payment/checkout', {
      countryCode: 'NG',
      email: 'billing@example.com',
      amountMinor: 1,
    })
    expect(invalid.response.status).toBe(400)

    const checkout = await call(store, 'POST', 'award/payment/checkout', {
      countryCode: 'NG',
      email: 'billing@example.com',
    })
    expect(checkout.response.status).toBe(200)
    expect(checkout.data.checkoutUrl).toBe('/dashboard/me/award/payment?payment=done&demo=1')
    expect(checkout.data.attemptId).toEqual(expect.stringContaining('demo-bachs-attempt-'))

    const pending = await call(store, 'GET', 'award/payment')
    expect(pending.data).toMatchObject({
      status: 'pending',
      needsPayment: true,
      currentAttempt: {
        currency: 'USD',
        amountMinor: 2_000,
        status: 'open',
      },
      confirmedPayment: null,
    })

    const callback = await call(store, 'GET', 'award/payment?payment=done&demo=1')
    expect(callback.data).toMatchObject({
      status: 'paid',
      needsPayment: false,
      currentAttempt: null,
      confirmedPayment: {
        currency: 'USD',
        amountMinor: 2_000,
      },
    })
    expect(callback.data.confirmedPayment.paidAt).toEqual(expect.any(String))

    const replay = await call(store, 'GET', 'award/payment?payment=done&demo=1')
    expect(replay.data).toEqual(callback.data)
    expect(JSON.stringify(replay.data)).not.toMatch(/shipping|gig|address/i)
  })

  it('simulates the separate magazine payment locally and unlocks applications only after return', async () => {
    const initial = await call(store, 'GET', 'magazine/payment')
    expect(initial.response.status).toBe(200)
    expect(initial.data.payment).toMatchObject({
      campaign: { id: 'afl-magazine-2026', ngnAmountMinor: 1_000_000, usdAmountMinor: 1_000, applicationOpen: true },
      orderStatus: 'unpaid',
      applicationEligible: false,
      currentAttempt: null,
    })

    const blocked = await call(store, 'POST', 'features', { title: 'A member story', summary: 'A sufficiently long magazine story summary.' })
    expect(blocked.response.status).toBe(402)

    const invalid = await call(store, 'POST', 'magazine/payment/checkout', { name: 'Amara Okafor', email: 'demo@top100.local', countryCode: 'NG', currency: 'USD' })
    expect(invalid.response.status).toBe(400)

    const invalidCountry = await call(store, 'POST', 'magazine/payment/checkout', { name: 'Amara Okafor', email: 'demo@top100.local', countryCode: 'ZZ' })
    expect(invalidCountry.response.status).toBe(400)

    const checkout = await call(store, 'POST', 'magazine/payment/checkout', { name: 'Amara Okafor', email: 'amara@example.com', countryCode: 'NG' })
    expect(checkout.response.status).toBe(200)
    expect(checkout.data).toMatchObject({ checkoutUrl: '/dashboard/me/feature?payment=done&demo=1' })

    const pending = await call(store, 'GET', 'magazine/payment')
    expect(pending.data.payment).toMatchObject({
      orderStatus: 'pending',
      applicationEligible: false,
      currentAttempt: { currency: 'NGN', amountMinor: 1_000_000, status: 'open' },
    })

    const callback = await call(store, 'GET', 'magazine/payment?payment=done&demo=1')
    expect(callback.data.payment).toMatchObject({ orderStatus: 'paid', applicationEligible: true, currentAttempt: null })
    expect((await call(store, 'GET', 'onboarding-journey')).data.journey.state.recommendedActions.find((item: { id: string }) => item.id === 'magazine').status).toBe('Payment confirmed — apply now')

    const application = await call(store, 'POST', 'features', { title: 'A member story', summary: 'A sufficiently long magazine story summary.' })
    expect(application.response.status).toBe(201)
    expect(application.data.submission.title).toBe('A member story')

    const replay = await call(store, 'GET', 'magazine/payment?payment=done&demo=1')
    expect(replay.data.payment).toEqual(callback.data.payment)
  })

  it('simulates international magazine checkout in USD based on the selected country', async () => {
    const checkout = await call(store, 'POST', 'magazine/payment/checkout', { name: 'Amara Okafor', email: 'amara@example.com', countryCode: 'GB' })
    expect(checkout.response.status).toBe(200)
    const pending = await call(store, 'GET', 'magazine/payment')
    expect(pending.data.payment.currentAttempt).toMatchObject({ currency: 'USD', amountMinor: 1_000 })
  })

  // Allow cold native/font initialization, matching the renderer integration tests.
  it('creates a template cover without changing the original member avatar', async () => {
    const portrait = await sharp({ create: { width: 160, height: 240, channels: 3, background: '#c9a56a' } }).jpeg().toBuffer()
    const form = new FormData()
    form.set('portrait', new File([portrait], 'portrait.jpg', { type: 'image/jpeg' }))
    form.set('consent', 'true')
    form.set('fields', JSON.stringify({ name: 'Amara Okafor', school: 'University of Lagos', cgpa: '4.8 / 5.0' }))
    const request = new NextRequest('http://localhost:3000/api/member/portfolio-cover/generations', { method: 'POST', headers: { host: 'localhost:3000', cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}` }, body: form })
    const path = ['portfolio-cover', 'generations']
    const created = await handleDemoMemberRequest(request, path, store, 'development')
    const createdData = await created.json()
    expect(created.status).toBe(200)
    expect(createdData.coverUrl).toMatch(/^data:image\/png;base64,/)
    expect(store.profile.portfolioCoverUrl).toBe(createdData.coverUrl)
    expect(store.profile.avatarInitials).toBe('AO')
  }, 30_000)

  it('downloads the saved demo cover as an attachment', async () => {
    store.profile.portfolioCoverUrl = `data:image/png;base64,${Buffer.from('cover-image').toString('base64')}`
    const request = new NextRequest('http://localhost:3000/api/member/portfolio-cover/download', {
      headers: { host: 'localhost:3000', cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}` },
    })

    const response = await handleDemoMemberRequest(request, ['portfolio-cover', 'download'], store, 'development')

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Disposition')).toContain('attachment')
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('cover-image')
  })

  it('renders valid demo portraits through the shared cover renderer', async () => {
    const portrait = await sharp({ create: { width: 320, height: 480, channels: 3, background: '#c9a56a' } }).jpeg().toBuffer()
    const form = new FormData()
    form.set('portrait', new File([portrait], 'portrait.jpg', { type: 'image/jpeg' }))
    form.set('consent', 'true')
    form.set('fields', JSON.stringify({ name: 'Demo Leader', school: 'University of Lagos' }))
    const request = new NextRequest('http://localhost:3000/api/member/portfolio-cover/generations', { method: 'POST', headers: { host: 'localhost:3000', cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}` }, body: form })
    const response = await handleDemoMemberRequest(request, ['portfolio-cover', 'generations'], store, 'development')
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.coverUrl).toMatch(/^data:image\/png;base64,/)
  }, 30_000)

  it('makes unsupported demo operations visible', async () => {
    const { response, data } = await call(store, 'GET', 'does-not-exist')
    expect(response.status).toBe(501)
    expect(data.message).toContain('not implemented')
  })
})
