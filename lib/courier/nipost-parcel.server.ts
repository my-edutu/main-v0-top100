import 'server-only'
import type { PostalParcel } from './nipost'

export function nipostAwardParcel(): PostalParcel | null {
  const origin = process.env.GIG_SENDER_CITY?.trim()
  const itemWeight = Number(process.env.GIG_ITEM_WEIGHT_KG?.trim() || 1)
  const quantity = Number(process.env.GIG_ITEM_QUANTITY?.trim() || 1)
  const weightKg = itemWeight * quantity
  if (!origin || itemWeight <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isFinite(weightKg)) return null
  return { origin, weightKg }
}
