import { nigeriaStates } from '@/lib/awards/locations'
import { IMPACT_COUNTRIES } from '@/lib/project100/impact/types'

export const demoProject100Groups = [
  ...nigeriaStates.map(state => ({
    country: 'Nigeria',
    state: state.name === 'FCT' ? 'Federal Capital Territory' : state.name,
  })),
  ...IMPACT_COUNTRIES.map(country => ({ country, state: null })),
].map((location, index) => {
  const name = location.state ?? location.country
  return {
    ...location,
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    name: `${name} impact group`,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    active: true,
  }
})
