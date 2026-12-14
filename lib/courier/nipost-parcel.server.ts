import 'server-only'
import type { PostalParcel } from './nipost'

export function nipostAwardParcel(): PostalParcel | null {
  const origin = process.env.GIG_SENDER_CITY?.trim()
  const packedWeight = process.env.NIPOST_PARCEL_WEIGHT_KG?.trim()
  if (packedWeight) {
    const weightKg = Number(packedWeight)
    return origin && Number.isFinite(weightKg) && weightKg > 0 ? { origin, weightKg } : null
  }
  const itemWeight = Number(process.env.GIG_ITEM_WEIGHT_KG?.trim())
  const quantity = Number(process.env.GIG_ITEM_QUANTITY?.trim() || 1)
  const weightKg = itemWeight * quantity
  if (!origin || itemWeight <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isFinite(weightKg)) return null
  return { origin, weightKg }
}
