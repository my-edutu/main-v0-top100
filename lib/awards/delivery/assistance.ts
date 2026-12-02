import { z } from 'zod'
import { nigeriaState } from '@/lib/awards/locations'
import { deliveryContactSchema } from './schema'

export const assistedAddress = deliveryContactSchema.extend({
  state: z.string().trim().max(100).refine(value => !!nigeriaState(value)).transform(value => nigeriaState(value)!.name),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().min(4).max(402),
  postalCode: z.string().trim().max(32).default(''),
  preference: z.enum(['home', 'service_centre']),
}).strict()

const identity = { id: z.guid(), updated_at: z.string().datetime({ offset: true }) }
export const memberAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request'), recipient: assistedAddress }).strict(),
  z.object({ action: z.literal('accept'), ...identity }).strict(),
  z.object({ action: z.literal('withdraw'), ...identity }).strict(),
])
export const staffAssistanceAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('offer'), ...identity, route_description: z.string().trim().min(5).max(600), amount_minor: z.number().int().min(1).max(100_000_000) }).strict(),
  z.object({ action: z.literal('close'), ...identity }).strict(),
])
export type Assistance = {
  id: string
  recipient: z.infer<typeof assistedAddress>
  status: 'requested' | 'offered' | 'accepted' | 'closed'
  updated_at: string
  route_description: string | null
  amount_minor: number | null
}
export const assistanceFields = 'id,recipient,status,updated_at,route_description,amount_minor'
