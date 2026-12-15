export type InternationalCounterCarrier = 'gig_counter' | 'fedex_counter'

const rates: Record<string, Partial<Record<InternationalCounterCarrier, number>>> = {
  // Two Ghana FedEx locations have different quoted prices, so staff enter the
  // matching address-specific amount instead of receiving a misleading default.
  ghana: { gig_counter: 52350 },
  benin: { gig_counter: 118321.91, fedex_counter: 230127 },
  'côte d’ivoire': { gig_counter: 118321.91, fedex_counter: 280127 },
  "côte d'ivoire": { gig_counter: 118321.91, fedex_counter: 280127 },
  cameroon: { gig_counter: 118321.91, fedex_counter: 280127 },
  'south africa': { gig_counter: 155601.63, fedex_counter: 213467 },
  liberia: { gig_counter: 118321.91, fedex_counter: 230127 },
  qatar: { gig_counter: 166474.90, fedex_counter: 209851 },
  canada: { gig_counter: 136961.80 },
  zimbabwe: { gig_counter: 155601.63, fedex_counter: 213467 },
  uganda: { gig_counter: 155601.63, fedex_counter: 213467 },
  'congo - kinshasa': { fedex_counter: 280127 },
  'congo-kinshasa': { fedex_counter: 280127 },
  switzerland: { gig_counter: 152495.07, fedex_counter: 153091 },
  'united arab emirates': { fedex_counter: 201987 },
}

export function suggestedInternationalCarrierCost(country: string, carrier: InternationalCounterCarrier) {
  const key = country.trim().toLocaleLowerCase()
  const base = rates[key]?.[carrier]
  return base == null ? null : Math.round(base * 100)
}

export const INTERNATIONAL_DELIVERY_SERVICE_CHARGE_MINOR = 2_000_000

export function internationalDeliveryPayableAmount(carrierCostMinor: number) {
  return carrierCostMinor + INTERNATIONAL_DELIVERY_SERVICE_CHARGE_MINOR
}
