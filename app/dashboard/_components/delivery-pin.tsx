'use client'

import { useState } from 'react'

export type DeliveryPin = { latitude: number; longitude: number }

export function distanceKm(origin: DeliveryPin, latitude?: number, longitude?: number) {
  if (latitude === undefined || longitude === undefined) return Infinity
  const rad = Math.PI / 180
  const a = Math.sin((latitude - origin.latitude) * rad / 2) ** 2
    + Math.cos(origin.latitude * rad) * Math.cos(latitude * rad) * Math.sin((longitude - origin.longitude) * rad / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
}

export function DeliveryPinPicker({ home, pin, onChange }: {
  home: boolean; pin: DeliveryPin | null; onChange: (pin: DeliveryPin | null) => void
}) {
  const [message, setMessage] = useState('')
  const [candidate, setCandidate] = useState<DeliveryPin | null>(null)
  function locate() {
    if (!navigator.geolocation) { setMessage('Location is unavailable in this browser. You can still use the address.'); return }
    setMessage('Finding your location…')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (home && (coords.accuracy > 200 || coords.latitude < 4 || coords.latitude > 14 || coords.longitude < 2.5 || coords.longitude > 15)) {
        setMessage('Your device could not pinpoint a Nigerian delivery address. You can still use the street address.')
        return
      }
      const point = { latitude: coords.latitude, longitude: coords.longitude }
      setMessage('')
      setCandidate(point)
    }, () => setMessage('Your location could not be read. You can continue without it.'), { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 })
  }
  const action = 'min-h-11 text-sm font-medium text-orange-800 underline underline-offset-4'
  return <div className="space-y-1 text-sm">
    {pin ? <button type="button" className={action} onClick={() => { onChange(null); setCandidate(null) }}>{home ? 'Remove delivery pin' : 'Clear distance sorting'}</button>
      : candidate ? <div className="flex flex-wrap gap-x-4">
        <a className={action} href={'https://www.google.com/maps/search/?api=1&query=' + candidate.latitude + ',' + candidate.longitude} target="_blank" rel="noreferrer">View pin on map</a>
        <button type="button" className={action} onClick={() => onChange(candidate)}>{home ? 'Confirm this is the delivery address' : 'Sort centres from this pin'}</button>
        <button type="button" className={action} onClick={() => setCandidate(null)}>Discard pin</button>
      </div> : <button type="button" className={action} onClick={locate}>{home ? 'Add my current location as a delivery pin' : 'Find centres nearest to me'}</button>}
    {message && <p role="status">{message}</p>}
  </div>
}
