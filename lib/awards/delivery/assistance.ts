import { z } from 'zod'
import { nigeriaState } from '@/lib/awards/locations'
import { deliveryCountry } from '@/lib/awards/delivery-preview'
import { nipostEstimate, type PostalParcel, type PostalEstimate } from '@/lib/courier/nipost'
import { deliveryContactSchema } from './schema'

export const assistedAddress = deliveryContactSchema.extend({
  state: z.string().trim().max(100).refine(value => !!nigeriaState(value)).transform(value => nigeriaState(value)!.name),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(4).max(402),
  postalCode: z.string().trim().max(32).default(''),
  preference: z.enum(['home', 'service_centre']),
}).strict()

const postalAddress = assistedAddress.extend({
  carrier: z.literal('nipost'),
  countryCode: z.string().trim().toUpperCase().length(2).refine(code => !!deliveryCountry(code)),
  state: z.string().trim().max(100),
}).superRefine((address, ctx) => {
  if (address.countryCode === 'NG' && !nigeriaState(address.state))
    ctx.addIssue({ code: 'custom', path: ['state'], message: 'Select a Nigerian state or FCT.' })
}).transform(address => ({ ...address, state: address.countryCode === 'NG' ? nigeriaState(address.state)!.name : address.state }))

export function assistanceRecipient(input: z.infer<typeof assistedAddress> | z.infer<typeof postalAddress>, parcel: PostalParcel | null) {
  if (!('carrier' in input)) return input
  return { ...input, country: deliveryCountry(input.countryCode)!.name,
    estimate: nipostEstimate(parcel, input.countryCode, input.state) }
}

export const POSTAL_PILOT_PATH = '/dashboard/me/award/delivery/postal'

export type PostalPilot = { service: string; baseMinor: number; vatMinor: number; estimatedTotalMinor: number; addressNote?: string }

const identity = { id: z.guid(), updated_at: z.string().datetime({ offset: true }) }
export const memberAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request'), recipient: z.union([assistedAddress, postalAddress]) }).strict(),
  z.object({ action: z.literal('postal_quote'), ...identity }).strict(),
  z.object({ action: z.literal('accept'), ...identity }).strict(),
  z.object({ action: z.literal('withdraw'), ...identity }).strict(),
])
export const staffAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('offer'), ...identity, postalConfirmed: z.literal(true).optional(), postalAddress: z.object({
    city: z.string().trim().min(2).max(100),
    address: z.string().trim().min(4).max(402),
    postalCode: z.string().trim().max(32),
    preference: z.enum(['home','service_centre']),
  }).strict().optional(), route_description: z.string().trim().min(5).max(600), amount_minor: z.number().int().min(1).max(100_000_000) }).strict(),
  z.object({ action: z.literal('close'), ...identity }).strict(),
])
export type Assistance = {
  id: string
  recipient: z.infer<typeof assistedAddress> & { carrier?: 'nipost'; countryCode?: string; country?: string; estimate?: PostalEstimate | null; postalPilot?: PostalPilot }
  status: 'requested' | 'offered' | 'accepted' | 'closed'
  updated_at: string
  route_description: string | null
  amount_minor: number | null
}
export const assistanceFields = 'id,recipient,status,updated_at,route_description,amount_minor'
