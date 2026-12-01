import { z } from 'zod'
import { deliveryCountry } from '@/lib/awards/delivery-preview'
import { festivalDispatchSchema } from './interest'

export const INTERNATIONAL_DISPATCH_PATH = '/dashboard/festival/dispatch/international'

export function internationalDispatchCountry(value?: string | null) {
  const country = value ? deliveryCountry(value) : undefined
  return country && country.code !== 'NG' ? country : undefined
}

export const internationalDispatchSchema = festivalDispatchSchema.transform((details, context) => {
  const country = internationalDispatchCountry(details.country)
  if (!country) {
    context.addIssue({ code: 'custom', path: ['country'], message: 'Choose a delivery destination outside Nigeria.' })
    return z.NEVER
  }
  return { ...details, country: country.name }
})
