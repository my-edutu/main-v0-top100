import { describe, expect, it, vi } from 'vitest'
import { nigeriaStates } from '@/lib/awards/locations'
import { nipostEstimate } from '@/lib/courier/nipost'
import { memberAssistanceAction } from '@/lib/awards/delivery/assistance'

vi.mock('server-only', () => ({}))
import { nipostAwardParcel } from '@/lib/courier/nipost-parcel.server'

const parcel = { origin: 'Lagos', weightKg: 1 }
const recipient = {
  carrier: 'nipost', countryCode: 'NG', state: 'FCT', city: 'Abuja', address: 'Test postal address',
  recipientName: 'Example Recipient', phone: '+2348031234567', preference: 'service_centre',
}

describe('NIPOST award postage', () => {
  it('withholds a postage estimate when the packed weight has not been configured', () => {
    vi.stubEnv('GIG_SENDER_CITY', 'Lagos')
    vi.stubEnv('GIG_ITEM_WEIGHT_KG', '')
    vi.stubEnv('NIPOST_PARCEL_WEIGHT_KG', '')
    try {
      expect(nipostAwardParcel()).toBeNull()
      vi.stubEnv('NIPOST_PARCEL_WEIGHT_KG', '2.4')
      expect(nipostAwardParcel()).toEqual({ origin: 'Lagos', weightKg: 2.4 })
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it('prices all 36 Nigerian states and FCT using the Lagos row in kobo', () => {
    expect(nigeriaStates).toHaveLength(37)
    for (const state of nigeriaStates) expect(nipostEstimate(parcel, 'NG', state.name)?.postageMinor).toBeGreaterThan(0)
    expect(nipostEstimate(parcel, 'NG', 'Lagos')).toMatchObject({ postageMinor: 205000, destination: 'Lagos' })
    expect(nipostEstimate(parcel, 'NG', 'Federal Capital Territory')).toMatchObject({ postageMinor: 660000, destination: 'Abuja' })
    expect(nipostEstimate(parcel, 'NG', 'Rivers')).toMatchObject({ postageMinor: 590000, destination: 'Port Harcourt' })
    expect(nipostEstimate(parcel, 'NG', 'invalid')).toBeNull()
  })
  it('uses the international first weight band and requests confirmation for ambiguous routes', () => {
    expect(nipostEstimate({ ...parcel, weightKg: 2 }, 'BJ', '')?.postageMinor).toBe(3590000)
    expect(nipostEstimate(parcel, 'CA', '')?.postageMinor).toBe(7380000)
    expect(nipostEstimate(parcel, 'BA', '')).toBeNull()
    for (const weightKg of [0, -1, 2.01, NaN]) expect(nipostEstimate({ ...parcel, weightKg }, 'NG', 'Ogun')).toBeNull()
    expect(nipostEstimate({ ...parcel, origin: 'Abuja' }, 'NG', 'Lagos')).toBeNull()
  })
  it('accepts postal destinations and rejects client-supplied prices', () => {
    const valid = (fields: object) => memberAssistanceAction.safeParse({ action: 'request', recipient: { ...recipient, ...fields } }).success
    expect(valid({})).toBe(true)
    expect(valid({ countryCode: 'GH', city: 'Tema', state: '' })).toBe(true)
    expect(valid({ state: '' })).toBe(false)
    expect(valid({ estimate: { postageMinor: 1 } })).toBe(false)
  })
})
