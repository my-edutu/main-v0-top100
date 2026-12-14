'use client'

import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { z } from 'zod'

import { useDashboardMember } from '../_providers/dashboard-member'
import { requestedRateSchema } from '@/lib/awards/delivery-preview'
import type { DeliveryQuoteDraft } from './delivery-cost-checker'

const DELIVERY_DRAFT_STORAGE_PREFIX = 'afl:award-delivery-draft:'
const DELIVERY_DRAFT_VERSION = 1
const DELIVERY_DRAFT_TTL_MS = 30 * 60 * 1000

type StoredDeliveryDraft = {
  version: typeof DELIVERY_DRAFT_VERSION
  memberId: string
  savedAt: number
  draft: DeliveryQuoteDraft
}

function storageKey(memberId: string) {
  return `${DELIVERY_DRAFT_STORAGE_PREFIX}${encodeURIComponent(memberId)}`
}

function sanitisedString(maxLength: number) {
  return z.preprocess(
    value => typeof value === 'string'
      ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, maxLength)
      : value,
    z.string().max(maxLength),
  )
}

function optionalSanitisedString(maxLength: number) {
  return z.preprocess(
    value => value == null
      ? undefined
      : typeof value === 'string'
        ? value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, maxLength)
        : value,
    z.string().max(maxLength).optional(),
  )
}

const finiteLatitude = z.number().finite().min(-90).max(90)
const finiteLongitude = z.number().finite().min(-180).max(180)
const deliveryPinSchema = z.object({
  latitude: finiteLatitude,
  longitude: finiteLongitude,
}).strip()

const serviceCentreSchema = z.object({
  id: z.number().finite().int().positive(),
  name: sanitisedString(240),
  address: sanitisedString(500),
  latitude: finiteLatitude.optional(),
  longitude: finiteLongitude.optional(),
}).strip().refine(value => Boolean(value.name || value.address), {
  message: 'A service centre needs a name or address.',
})

const deliveryDraftSchema = z.object({
  deliveryMode: z.enum(['home', 'service_centre']),
  country: sanitisedString(100),
  countryCode: z.preprocess(
    value => typeof value === 'string' ? value.trim().toUpperCase() : value,
    z.literal('NG'),
  ),
  provinceCode: sanitisedString(20),
  addressLine1: sanitisedString(200),
  addressLine2: sanitisedString(200),
  city: sanitisedString(120),
  state: sanitisedString(120),
  postalCode: sanitisedString(32),
  serviceCentreId: z.number().finite().int().positive().optional(),
  serviceCentre: serviceCentreSchema.optional(),
  provider: z.literal('shipbubble').optional(),
  requestedRate: requestedRateSchema.optional(),
  pin: deliveryPinSchema.optional(),
  recipientName: optionalSanitisedString(150),
  phone: optionalSanitisedString(40),
}).strip().superRefine((value, context) => {
  if (value.deliveryMode === 'service_centre' && !value.serviceCentreId) {
    context.addIssue({ code: 'custom', path: ['serviceCentreId'], message: 'A service centre is required.' })
  }
})

const storedDeliveryDraftSchema = z.object({
  version: z.literal(DELIVERY_DRAFT_VERSION),
  memberId: z.string().min(1),
  savedAt: z.number().finite(),
  draft: deliveryDraftSchema,
}).strip()

function cleanDraft(value: unknown): DeliveryQuoteDraft | null {
  const result = deliveryDraftSchema.safeParse(value)
  return result.success ? result.data as DeliveryQuoteDraft : null
}

/**
 * Read the handoff created by the preview checker. The value is deliberately
 * member-scoped and expires quickly; it is only a convenience for the next
 * delivery page, not a source of truth for a quote or payment.
 */
export function readAwardDeliveryDraft(memberId: string): DeliveryQuoteDraft | null {
  if (typeof window === 'undefined' || !memberId) return null
  try {
    const raw = window.sessionStorage.getItem(storageKey(memberId))
    if (!raw) return null
    const result = storedDeliveryDraftSchema.safeParse(JSON.parse(raw))
    if (!result.success) {
      window.sessionStorage.removeItem(storageKey(memberId))
      return null
    }
    const stored: StoredDeliveryDraft = result.data as StoredDeliveryDraft
    const now = Date.now()
    if (stored.memberId !== memberId || stored.savedAt <= now - DELIVERY_DRAFT_TTL_MS || stored.savedAt > now + 60_000) {
      window.sessionStorage.removeItem(storageKey(memberId))
      return null
    }
    return cleanDraft(stored.draft)
  } catch {
    // Private browsing and storage quota policies can deny sessionStorage.
    // The caller can still navigate and the member can enter the address again.
    return null
  }
}

export function clearAwardDeliveryDraft(memberId: string) {
  if (typeof window === 'undefined' || !memberId) return
  try {
    window.sessionStorage.removeItem(storageKey(memberId))
  } catch {
    // Storage is an optional handoff, never a reason to block the route.
  }
}

function saveAwardDeliveryDraft(memberId: string, draft: DeliveryQuoteDraft) {
  if (typeof window === 'undefined' || !memberId) return
  try {
    const safeDraft = cleanDraft(draft)
    if (!safeDraft) return
    const stored: StoredDeliveryDraft = {
      version: DELIVERY_DRAFT_VERSION,
      memberId,
      savedAt: Date.now(),
      draft: safeDraft,
    }
    window.sessionStorage.setItem(storageKey(memberId), JSON.stringify(stored))
  } catch {
    // The link remains a normal navigation when storage is unavailable.
  }
}

export function ContinueToAwardDelivery({ draft }: { draft: DeliveryQuoteDraft }) {
  const { member } = useDashboardMember()
  return (
    <Link
      href="/dashboard/me/award/delivery"
      onClick={() => saveAwardDeliveryDraft(member.id, draft)}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ffdf45] px-5 text-sm font-semibold text-[#171412] transition hover:bg-[#ffd62b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 sm:w-auto"
    >
      Continue to award delivery
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  )
}
