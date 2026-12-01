import { internationalDispatchCountry } from '@/lib/festival/international-dispatch'
import { FestivalResponseForm } from '../../festival-response-form'

export default async function InternationalDispatchPage({ searchParams }: { searchParams: Promise<{ country?: string | string[] }> }) {
  const { country } = await searchParams
  const initialCountry = typeof country === 'string' ? internationalDispatchCountry(country)?.name : undefined
  return <FestivalResponseForm mode="international" initialCountry={initialCountry} />
}
