'use client'

import { useRouter } from 'next/navigation'
import { DeliveryAssistance } from '../../../../_components/delivery-assistance'

export default function PostalAwardDeliveryPage() {
  const router = useRouter()
  return <DeliveryAssistance nipost pilotOnly onBack={() => router.push('/dashboard/me/award/delivery')} draft={{
    country: '', countryCode: '', city: '', state: '', addressLine1: '', addressLine2: '',
    postalCode: '', provinceCode: '', deliveryMode: 'home',
  }} />
}
