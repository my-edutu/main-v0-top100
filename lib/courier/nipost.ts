import { nigeriaState } from '@/lib/awards/locations'
import internationalRates from './nipost-international-rates.json'

export const nipostDomesticTariff = 'https://nipost.gov.ng/wp-content/uploads/2026/02/CONVENTIONAL-PARCEL-RATES-UP-TO-2KG.pdf'
export const nipostInternationalTariff = 'https://nipost.gov.ng/wp-content/uploads/2026/02/INTL-PARCEL-RATES.pdf'

// NIPOST's Lagos row, in naira, for a conventional parcel up to 2 kg.
// The listed destination is the postal hub. A local handoff is priced by staff.
const lagosRates: Readonly<Record<string, number>> = {
  Abia: 5900, Adamawa: 12200, 'Akwa Ibom': 5900, Anambra: 5900,
  Bauchi: 9400, Bayelsa: 5200, Benue: 8700, Borno: 12550,
  'Cross River': 7300, Delta: 5200, Ebonyi: 5900, Edo: 3800,
  Ekiti: 3800, Enugu: 5900, FCT: 6600, Gombe: 10450, Imo: 5900,
  Jigawa: 10450, Kaduna: 8000, Kano: 9750, Katsina: 10100, Kebbi: 11150,
  Kogi: 5200, Kwara: 3100, Lagos: 2050, Nasarawa: 8000, Niger: 8000,
  Ogun: 2400, Ondo: 3800, Osun: 3100, Oyo: 2400, Plateau: 8700,
  Rivers: 5900, Sokoto: 11150, Taraba: 11150, Yobe: 11500, Zamfara: 8000,
}
// International parcel tariff, first weight column. Operator-specific destinations
// with multiple possible rates require a counter quote.
const overseasRates: Readonly<Record<string, number>> = internationalRates

export type PostalParcel = { origin: string; weightKg: number }
export type PostalEstimate = { postageMinor: number; destination: string; weightKg: number; tariffUrl: string }

export function nipostEstimate(parcel: PostalParcel | null, countryCode: string, region: string): PostalEstimate | null {
  if (!parcel || parcel.origin.trim().toLowerCase() !== 'lagos' ||
    !Number.isFinite(parcel.weightKg) || parcel.weightKg <= 0 || parcel.weightKg > 2) return null
  const code = countryCode.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(code)) return null
  const state = code === 'NG' ? nigeriaState(region) : undefined
  const naira = code === 'NG' ? state && lagosRates[state.name] : overseasRates[code]
  if (!naira) return null
  const destination = state ? (state.name === 'Lagos' ? 'Lagos' : state.capital)
    : new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code
  return { postageMinor: naira * 100, destination, weightKg: parcel.weightKg,
    tariffUrl: state ? nipostDomesticTariff : nipostInternationalTariff }
}
