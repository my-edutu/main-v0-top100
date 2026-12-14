import type { RequestedRate } from '../delivery-preview'

export type PickupCentre = { id: number; name: string; address: string }
export type ComparisonChoice = {
  provider: 'gig' | 'shipbubble' | 'nipost' | 'dhl'
  courier: string
  destination: string
  amountMinor: number
  centreId?: number
  rate?: RequestedRate
  eta?: string | null
}
export type DeliveryComparison = { choices: ComparisonChoice[]; centres: PickupCentre[] }
