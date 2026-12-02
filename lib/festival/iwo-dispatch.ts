import { z } from 'zod'
import { festivalDispatchSchema, type FestivalDispatch } from './interest'

export const IWO_DISPATCH_PATH = '/dashboard/festival/dispatch/iwo'
export const IWO_DISPATCH_TYPE = 'iwo-doorstep' satisfies NonNullable<FestivalDispatch['requestType']>
export const IWO_DISPATCH_DESTINATION = { city: 'Iwo', region: 'Osun', country: 'Nigeria' } as const
export const IWO_DISPATCH_ADDRESS_LIMIT = 402
export const IWO_DISPATCH_POSTAL_CODE_LIMIT = 32

export const iwoDispatchSchema = festivalDispatchSchema.extend({
  city: z.literal(IWO_DISPATCH_DESTINATION.city),
  region: z.literal(IWO_DISPATCH_DESTINATION.region),
  country: z.literal(IWO_DISPATCH_DESTINATION.country),
  address: z.string().trim().min(4, 'Enter the street address.').max(IWO_DISPATCH_ADDRESS_LIMIT),
  postalCode: z.string().trim().max(IWO_DISPATCH_POSTAL_CODE_LIMIT),
})

export function isIwoDelivery(countryCode: string, state: string, city: string) {
  return countryCode === 'NG' && state.trim().toLowerCase() === 'osun' && city.trim().toLowerCase() === 'iwo'
}
