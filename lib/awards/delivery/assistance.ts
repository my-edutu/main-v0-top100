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

const guoAddress = assistedAddress.extend({ carrier: z.enum(['guo','gig_counter','fedex_counter','dhl_counter']) })
const internationalCounterAddress = deliveryContactSchema.extend({
  carrier: z.enum(['gig_counter','fedex_counter']),
  countryCode: z.string().trim().toUpperCase().length(2).refine(code => !!deliveryCountry(code) && code !== 'NG'),
  state: z.string().trim().max(100).default(''),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(4).max(402),
  postalCode: z.string().trim().max(32).default(''),
  preference: z.literal('home'),
}).transform(address => ({ ...address, country: deliveryCountry(address.countryCode)!.name }))

export const assistanceCarrier = z.enum(['local', 'nipost', 'guo', 'gig_counter', 'fedex_counter', 'dhl_counter'])
export type AssistanceCarrier = z.infer<typeof assistanceCarrier>

export const assistanceNames = { local: 'Local courier', nipost: 'NIPOST', guo: 'GUO Logistics', gig_counter: 'GIG Logistics', fedex_counter: 'FedEx', dhl_counter: 'DHL Express' } as const

export function assistanceRecipient(input: z.infer<typeof assistedAddress> | z.infer<typeof postalAddress> | z.infer<typeof guoAddress> | z.infer<typeof internationalCounterAddress>, parcel: PostalParcel | null) {
  if (!('carrier' in input)) return input
  if (input.carrier === 'gig_counter' || input.carrier === 'fedex_counter') return 'countryCode' in input ? input : { ...input, country: 'Nigeria', countryCode: 'NG' }
  if (input.carrier !== 'nipost') return { ...input, country: 'Nigeria', countryCode: 'NG' }
  return { ...input, country: deliveryCountry(input.countryCode)!.name,
    estimate: nipostEstimate(parcel, input.countryCode, input.state) }
}

export const POSTAL_PILOT_PATH = '/dashboard/me/award/delivery/postal'

export type PostalPilot = { service: string; baseMinor: number; vatMinor: number; estimatedTotalMinor: number; addressNote?: string }

const nipostQuoteRecipient = assistedAddress.extend({
  carrier: z.literal('nipost'),
  countryCode: z.literal('NG'),
  preference: z.literal('home'),
  postalCode: z.string().trim().regex(/^\d{6}$/),
}).strict()

export type NipostQuoteRecipient = z.infer<typeof nipostQuoteRecipient>

const identity = { id: z.guid(), updated_at: z.string().datetime({ offset: true }) }
export const memberAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request'), recipient: z.union([assistedAddress, postalAddress, guoAddress, internationalCounterAddress]) }).strict(),
  z.object({ action: z.literal('postal_quote'), ...identity }).strict(),
  z.object({ action: z.literal('counter_quote'), carrier: z.enum(['gig_counter', 'fedex_counter', 'dhl_counter']), ...identity }).strict(),
  z.object({ action: z.literal('guo_quote'), ...identity }).strict(),
  z.object({ action: z.literal('nipost_api_quote'), recipient: nipostQuoteRecipient, expectedAmountMinor: z.number().int().positive().optional() }).strict(),
  z.object({ action: z.literal('accept'), ...identity }).strict(),
  z.object({ action: z.literal('withdraw'), ...identity }).strict(),
])
export const staffAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('offer'), ...identity, carrier_cost_minor: z.number().int().min(1).max(98_000_000).optional(), postalConfirmed: z.literal(true).optional(), postalAddress: z.object({
    city: z.string().trim().min(2).max(100),
    address: z.string().trim().min(4).max(402),
    postalCode: z.string().trim().max(32),
    preference: z.enum(['home','service_centre']),
  }).strict().optional(), route_description: z.string().trim().min(5).max(600), amount_minor: z.number().int().min(1).max(100_000_000) }).strict(),
  z.object({ action: z.literal('close'), ...identity }).strict(),
])
export type Assistance = {
  id: string
  recipient: z.infer<typeof assistedAddress> & { carrier?: Exclude<AssistanceCarrier, 'local'>; countryCode?: string; country?: string; estimate?: PostalEstimate | null; postalPilot?: PostalPilot }
  status: 'requested' | 'offered' | 'accepted' | 'closed'
  updated_at: string
  route_description: string | null
  amount_minor: number | null
}
export type AssistanceOffer = Pick<Assistance, 'status' | 'amount_minor' | 'route_description'> & { preference: 'home' | 'service_centre'; city: string; state: string; address: string } & { carrier: Exclude<AssistanceCarrier, 'local'> }
export const assistanceFields = 'id,recipient,status,updated_at,route_description,amount_minor'
