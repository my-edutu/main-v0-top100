import Link from 'next/link'
import { POSTAL_PILOT_PATH } from '@/lib/awards/delivery/assistance'
import { internationalDispatchCountry } from '@/lib/festival/international-dispatch'
import { dhlCheckoutAvailable } from '@/lib/awards/delivery/server'
import { FestivalResponseForm } from '../../festival-response-form'

export default async function InternationalDispatchPage({ searchParams }: { searchParams: Promise<{ country?: string | string[] }> }) {
  const { country } = await searchParams
  const initialCountry = typeof country === 'string' ? internationalDispatchCountry(country)?.name : undefined
  return <><Link className="inline-flex min-h-11 items-center text-sm underline" href={POSTAL_PILOT_PATH}>View NIPOST pilot request</Link><FestivalResponseForm mode="international" initialCountry={initialCountry} dhlOnline={dhlCheckoutAvailable()} /></>
}
