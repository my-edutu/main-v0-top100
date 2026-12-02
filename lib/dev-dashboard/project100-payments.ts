import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { ImpactContribution, ImpactTotals } from '@/lib/project100/impact/types'
import { contributionSchema } from '@/lib/project100/impact/validation'
import { project100PreviewSaveError, saveProject100Preview } from './project100-preview'
import type { DemoDashboardStore } from './store'

export type DemoImpactPayment = {
  key: string
  signature: string
  contribution: ImpactContribution & { status: 'paid'; paid_at: string }
}

export function simulateProject100Checkout(store: DemoDashboardStore, input: unknown) {
  const parsed = contributionSchema.safeParse(input)
  if (!parsed.success) return Response.json({ message: parsed.error.issues[0].message }, { status: 400 })
  const { idempotencyKey, groupId, amountMinor, currency, attribution, anonymous, organisation } = parsed.data
  if (store.project100Membership?.group_id !== groupId) {
    return Response.json({ message: 'Contribute to the group you joined.' }, { status: 403 })
  }

  const payments = store.project100Payments ?? []
  const signature = JSON.stringify([groupId, amountMinor, currency, attribution, anonymous, organisation])
  const existing = payments.find(payment => payment.key === idempotencyKey)
  if (existing) {
    if (existing.signature !== signature) {
      return Response.json({ message: 'Start a new contribution for these details.' }, { status: 409 })
    }
    return Response.json({ contributionId: existing.contribution.id, status: 'paid' })
  }

  const id = randomUUID()
  const now = new Date().toISOString()
  const creditedTo = attribution === 'organisation' ? organisation ?? store.profile.name : store.profile.name
  const displayName = anonymous ? 'Anonymous supporter' : creditedTo
  const payment: DemoImpactPayment = { key: idempotencyKey, signature, contribution: {
    id, group_id: groupId, amount_minor: amountMinor, currency,
    status: 'paid', display_name: displayName, created_at: now, paid_at: now,
  } }
  if (!saveProject100Preview(store, { payments: [payment, ...payments] })) {
    return Response.json({ message: project100PreviewSaveError }, { status: 503 })
  }
  return Response.json({ contributionId: id, status: 'paid' })
}

const confirmationSchema = z.strictObject({ contributionId: z.guid() })

export function reconcileDemoProject100Checkout(store: DemoDashboardStore, input: unknown) {
  const parsed = confirmationSchema.safeParse(input)
  if (!parsed.success) return Response.json({ message: 'Choose a contribution to check.' }, { status: 400 })
  const payment = store.project100Payments?.find(payment => payment.contribution.id === parsed.data.contributionId)
  return payment
    ? Response.json({ status: 'paid', groupId: payment.contribution.group_id })
    : Response.json({ message: 'Contribution not found.' }, { status: 404 })
}

export function demoProject100Funding(store: DemoDashboardStore, groupId: string | null) {
  const contributions = (store.project100Payments ?? []).map(payment => payment.contribution)
  const totals: ImpactTotals = { NGN: 0, USD: 0 }
  const raisedByGroup = new Map<string, ImpactTotals>()
  for (const contribution of contributions) {
    const { group_id, currency, amount_minor } = contribution
    totals[currency] += amount_minor
    const raised = raisedByGroup.get(group_id) ?? { NGN: 0, USD: 0 }
    raised[currency] += amount_minor
    raisedByGroup.set(group_id, raised)
  }
  const supporters = contributions.filter(entry => entry.group_id === groupId).slice(0, 100)
    .map(({ id, group_id, display_name, amount_minor, currency, paid_at }) => ({ id, group_id, display_name, amount_minor, currency, paid_at }))
  return { totals, raisedByGroup, contributions: contributions.slice(0, 100), supporters }
}
