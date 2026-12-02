import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { currencySchema } from '@/lib/project100/impact/validation'
import { project100Languages } from '@/lib/project100/locale'
import type { DemoDashboardStore } from './store'

const previewStateSchema = z.object({
  membership: z.object({
    group_id: z.guid(),
    residence_country: z.string(),
    residence_state: z.string().nullable(),
  }).optional(),
  bio: z.string().optional(),
  profileKey: z.guid().nullable().optional(),
  language: z.enum(project100Languages).nullish(),
  payments: z.array(z.object({
    key: z.guid(),
    signature: z.string(),
    contribution: z.object({
      id: z.guid(),
      group_id: z.guid(),
      amount_minor: z.number().int().positive(),
      currency: currencySchema,
      status: z.literal('paid'),
      display_name: z.string(),
      created_at: z.iso.datetime(),
      paid_at: z.iso.datetime(),
    }),
  })).optional(),
})

export type Project100PreviewState = z.infer<typeof previewStateSchema>
export const project100PreviewSaveError = 'Could not save the local Project100 preview. Try again.'

function currentState(store: DemoDashboardStore): Project100PreviewState {
  return {
    bio: store.project100ImpactBio,
    profileKey: store.project100ProfileKey,
    membership: store.project100Membership,
    payments: store.project100Payments,
    language: store.profile.project100Language,
  }
}

export function restoreProject100Preview(
  store: DemoDashboardStore,
  file = join(process.cwd(), '.project100-preview', 'state.json'),
) {
  if (process.env.NODE_ENV === 'production' || store.writeProject100Preview) return
  let state: Project100PreviewState | undefined
  try {
    state = previewStateSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const write = (next: Project100PreviewState) => {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const temporary = `${file}.${randomUUID()}.tmp`
    try {
      writeFileSync(temporary, JSON.stringify(next), { flag: 'wx', mode: 0o600 })
      renameSync(temporary, file)
    } finally {
      rmSync(temporary, { force: true })
    }
  }

  if (state) {
    store.project100ProfileKey = state.profileKey ?? undefined
    store.project100ImpactBio = state.bio
    store.project100Membership = state.membership
    store.project100Payments = state.payments
    store.profile.project100Language = state.language
  } else if (store.project100Membership || store.project100Payments?.length || store.profile.project100Language) {
    write(currentState(store))
  }
  store.writeProject100Preview = write
}

export function saveProject100Preview(store: DemoDashboardStore, changes: Partial<Project100PreviewState>) {
  const next = { ...currentState(store), ...changes }
  try {
    store.writeProject100Preview?.(next)
  } catch {
    console.warn('[project100-preview] Could not save local state')
    return false
  }
  store.project100ProfileKey = next.profileKey ?? undefined
  store.project100ImpactBio = next.bio
  store.project100Membership = next.membership
  store.project100Payments = next.payments
  store.profile.project100Language = next.language
  return true
}
