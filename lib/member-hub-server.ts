// lib/member-hub-server.ts
// Server-only helpers that map DB rows onto the member-hub client types
// (lib/member-hub.ts). Never import into client components.
import type {
  MemberProfile,
  MemberNotification,
  MemberFeatureSubmission,
  MemberStatus,
} from '@/lib/member-hub'
import { readAwardCouponOffer } from '@/lib/awards/popup'
import { readProfileCareer } from '@/lib/profile-career'
import { isProject100Language } from '@/lib/project100/locale'

const PREF_DEFAULTS = {
  recruiterVisible: true,
  emailVisible: false,
  showInDirectory: true,
  allowDirectMessages: true,
  opportunityAlerts: true,
  magazineAlerts: true,
  messageAlerts: true,
  eventReminders: true,
  hideEmailFromRecruiters: false,
  requireProfileApproval: true,
  securityEmails: true,
}

export type ProfilePrefs = typeof PREF_DEFAULTS

/** Preference keys stored inside profiles.notification_prefs (jsonb). */
export const PREF_KEYS = Object.keys(PREF_DEFAULTS) as (keyof ProfilePrefs)[]

function initials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'AF'
  )
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Map a `profiles` row (+ optional linked awardee id) to a MemberProfile. */
export function mapProfileToMember(
  row: any,
  awardeeId?: string | null,
  legacyAwardee?: LegacyAwardeeRow | null,
): MemberProfile {
  return mapProfileToMemberWithLegacy(row, awardeeId, legacyAwardee)
}

type LegacyAwardeeRow = {
  name?: string | null
  email?: string | null
  slug?: string | null
  headline?: string | null
  tagline?: string | null
  bio?: string | null
  country?: string | null
  course?: string | null
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value
  }
  return ''
}

export function mapProfileToMemberWithLegacy(
  row: any,
  awardeeId?: string | null,
  legacyAwardee?: LegacyAwardeeRow | null,
): MemberProfile {
  const prefs = (row?.notification_prefs ?? {}) as Record<string, unknown>
  const name = firstText(row?.full_name, legacyAwardee?.name, row?.email, legacyAwardee?.email) || 'Awardee'
  const status = (row?.membership_status ?? 'pending') as MemberStatus

  return {
    id: row.id,
    name,
    email: firstText(row?.email, legacyAwardee?.email),
    inviteCode: row?.access_code ?? '',
    awardeeId: awardeeId ?? undefined,
    publicSlug: firstText(row?.slug, legacyAwardee?.slug) || undefined,
    status,
    profileStatus: status === 'approved' ? 'approved' : 'submitted',
    headline: firstText(row?.headline, legacyAwardee?.headline),
    bio: firstText(row?.bio, legacyAwardee?.bio),
    location: firstText(row?.location, legacyAwardee?.country),
    organization: firstText(row?.organization, row?.tagline, legacyAwardee?.tagline),
    ...(row?.career !== undefined ? { career: readProfileCareer(row.career) } : {}),
    field: firstText(row?.field, row?.field_of_study, legacyAwardee?.course),
    avatarInitials: initials(name),
    avatarUrl: row?.avatar_url ?? null,
    portfolioCoverUrl: row?.portfolio_cover_url ?? null,
    onboardingCompletedAt: typeof prefs.onboardingCompletedAt === 'string' ? prefs.onboardingCompletedAt : null,
    onboardingStep: typeof prefs.onboardingStep === 'number' ? prefs.onboardingStep : 0,
    onboardingWelcomeSeenAt: typeof prefs.onboardingWelcomeSeenAt === 'string' ? prefs.onboardingWelcomeSeenAt : null,
    dashboardLoginCount: typeof prefs.dashboardLoginCount === 'number' ? prefs.dashboardLoginCount : 0,
    project100Language: isProject100Language(prefs.project100Language) ? prefs.project100Language : null,
    recruiterVisible: bool(prefs.recruiterVisible, PREF_DEFAULTS.recruiterVisible),
    socialLinks: Array.isArray(prefs.socialLinks) ? prefs.socialLinks : [],
    socialLinksConsent: prefs.socialLinksConsent === true,
    contactEmailConsent: prefs.contactEmailConsent === true,
    emailVisible: bool(prefs.emailVisible, PREF_DEFAULTS.emailVisible),
    showInDirectory: bool(prefs.showInDirectory, PREF_DEFAULTS.showInDirectory),
    allowDirectMessages: bool(prefs.allowDirectMessages, PREF_DEFAULTS.allowDirectMessages),
    opportunityAlerts: bool(prefs.opportunityAlerts, PREF_DEFAULTS.opportunityAlerts),
    magazineAlerts: bool(prefs.magazineAlerts, PREF_DEFAULTS.magazineAlerts),
    messageAlerts: bool(prefs.messageAlerts, PREF_DEFAULTS.messageAlerts),
    eventReminders: bool(prefs.eventReminders, PREF_DEFAULTS.eventReminders),
    hideEmailFromRecruiters: bool(prefs.hideEmailFromRecruiters, PREF_DEFAULTS.hideEmailFromRecruiters),
    requireProfileApproval: bool(prefs.requireProfileApproval, PREF_DEFAULTS.requireProfileApproval),
    securityEmails: bool(prefs.securityEmails, PREF_DEFAULTS.securityEmails),
    bioUpdateCount: Number.isFinite(row?.bio_update_count) ? row.bio_update_count : 0,
    bioUpdateLimit: Number.isFinite(row?.bio_update_limit) ? row.bio_update_limit : 2,
    createdAt: row?.created_at ?? new Date(0).toISOString(),
  }
}

/** Map a `user_notifications` row to a MemberNotification. */
export function mapNotification(row: any): MemberNotification {
  const metadata = (row?.metadata ?? {}) as Record<string, unknown>
  const offer = row?.category === 'admin' ? readAwardCouponOffer(metadata.award_coupon_offer) : null
  return {
    id: row.id,
    title: row?.title ?? '',
    message: row?.body ?? '',
    audience: metadata.audience === 'approved_2026' ? 'approved_2026' : metadata.audience === 'approved' ? 'approved' : 'all',
    status: 'sent',
    createdAt: row?.delivered_at ?? row?.created_at ?? new Date(0).toISOString(),
    readBy: row?.read_at ? [row.user_id] : [],
    category: row?.category ?? 'general',
    ctaLabel: row?.cta_label ?? null,
    ctaUrl: row?.cta_url ?? null,
    campaignId: row?.campaign_id ?? null,
    ...(offer ? { awardCouponOffer: offer } : {}),
  }
}

/** Map a `member_features` row to a MemberFeatureSubmission. */
export function mapFeature(row: any): MemberFeatureSubmission {
  return {
    id: row.id,
    memberId: row.member_id ?? null,
    memberName: row?.member_name ?? '',
    title: row?.title ?? '',
    category: (row?.category ?? 'bio') as MemberFeatureSubmission['category'],
    summary: row?.summary ?? '',
    contactEmail: row?.contact_email ?? '',
    status: (row?.status ?? 'pending') as MemberFeatureSubmission['status'],
    createdAt: row?.created_at ?? new Date(0).toISOString(),
  }
}

/**
 * Given a patch of MemberProfile-shaped fields, split into direct profile
 * columns and merged notification_prefs. Returns the DB update payload.
 */
export function buildProfileUpdate(patch: Record<string, unknown>, existingPrefs: Record<string, unknown>) {
  const columns: Record<string, unknown> = {}
  if (typeof patch.headline === 'string') columns.headline = patch.headline
  if (typeof patch.bio === 'string') columns.bio = patch.bio
  if (typeof patch.location === 'string') columns.location = patch.location
  if (typeof patch.organization === 'string') columns.organization = patch.organization
  if (typeof patch.organization === 'string') columns.tagline = patch.organization
  if (typeof patch.field === 'string') {
    columns.field = patch.field
    columns.field_of_study = patch.field
  }

  const prefs = { ...existingPrefs }
  const preferencePatch: Record<string, unknown> = {}
  if (isProject100Language(patch.project100Language)) {
    prefs.project100Language = patch.project100Language
    preferencePatch.project100Language = patch.project100Language
  }
  for (const key of ['socialLinks', 'socialLinksConsent', 'contactEmailConsent']) {
    if (key in patch) { prefs[key] = patch[key]; preferencePatch[key] = patch[key] }
  }
  for (const key of PREF_KEYS) {
    if (typeof patch[key] === 'boolean') {
      prefs[key] = patch[key]
      preferencePatch[key] = patch[key] as boolean
    }
  }

  return { columns, prefs, preferencePatch }
}

/** Whether a patch changes a BIO/profile field that counts toward the update limit. */
export function patchTouchesBio(patch: Record<string, unknown>): boolean {
  return ['headline', 'bio', 'location', 'organization', 'field'].some(
    (key) => typeof patch[key] === 'string',
  )
}
