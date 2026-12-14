'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { CheckCircle2, Crosshair, LoaderCircle, MapPin } from 'lucide-react'
import { isWithinDeliveryPinBounds, parseDeliveryPin, type DeliveryPin } from '@/lib/awards/delivery-pin'

const LOCATION_WINDOW_MS = 18_000
const HOME_ACCURACY_METRES = 200
const CENTRE_ACCURACY_METRES = 1_000

type Candidate = { point: DeliveryPin; accuracy?: number }

const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2'
const primary = `${action} bg-orange-900 text-white hover:bg-orange-800`
const secondary = `${action} border border-stone-300 bg-white text-stone-900 hover:bg-stone-50`
const link = `${action} text-orange-900 underline underline-offset-4`

export function distanceKm(origin: DeliveryPin, latitude?: number, longitude?: number) {
  if (latitude === undefined || longitude === undefined || !isWithinDeliveryPinBounds({ latitude, longitude })) return Infinity
  const rad = Math.PI / 180
  const a = Math.sin((latitude - origin.latitude) * rad / 2) ** 2
    + Math.cos(origin.latitude * rad) * Math.cos(latitude * rad) * Math.sin((longitude - origin.longitude) * rad / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
}

function mapHref({ latitude, longitude }: DeliveryPin) {
  return 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: `${latitude},${longitude}` })
}

export function DeliveryPinPicker({ home, pin, state, onChange }: {
  home: boolean; pin: DeliveryPin | null; state: string; onChange: (pin: DeliveryPin | null) => void
}) {
  const helpId = useId()
  const inputId = useId()
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [manual, setManual] = useState(false)
  const [coordinates, setCoordinates] = useState('')
  const stopSearch = useRef<(() => void) | null>(null)

  useEffect(() => () => stopSearch.current?.(), [])

  function locate() {
    if (stopSearch.current) return
    setCandidate(null)
    setManual(false)
    setMessage('')
    const gps = navigator.geolocation
    if (!window.isSecureContext || !gps) {
      setMessage('Device location is unavailable in this browser.')
      return
    }

    setSearching(true)
    let bestAccuracy = Infinity
    let outsideNigeria = false
    const limit = home ? HOME_ACCURACY_METRES : CENTRE_ACCURACY_METRES
    const timer = window.setTimeout(() => {
      finish(outsideNigeria
        ? 'Your device is outside the supported area for Nigerian delivery. Paste the recipient’s coordinates instead.'
        : Number.isFinite(bestAccuracy)
          ? `Your location was only accurate to about ${Math.ceil(bestAccuracy)} m. Try again outdoors or paste coordinates from Maps.`
          : 'Location took too long. Check that location services are on and try again, or paste coordinates from Maps.')
    }, LOCATION_WINDOW_MS)

    function stop() {
      window.clearTimeout(timer)
      gps.clearWatch(watch)
      stopSearch.current = null
    }

    function finish(message: string, result: Candidate | null = null) {
      if (stopSearch.current !== stop) return
      stop()
      setSearching(false)
      setCandidate(result)
      setMessage(message)
    }

    stopSearch.current = stop
    const watch = gps.watchPosition(({ coords }) => {
      if (stopSearch.current !== stop) return
      const { accuracy, latitude, longitude } = coords
      if (!Number.isFinite(accuracy) || accuracy <= 0) return
      const point = { latitude, longitude }
      if (!isWithinDeliveryPinBounds(point)) {
        if (accuracy <= limit) {
          outsideNigeria = true
          if (accuracy <= 50) finish('Your device is outside the supported area for Nigerian delivery. Paste the recipient’s coordinates instead.')
        }
        return
      }
      if (accuracy <= limit) {
        finish('', { point, accuracy })
      } else if (accuracy < bestAccuracy) {
        bestAccuracy = accuracy
        setMessage(`Current accuracy is about ${Math.ceil(accuracy)} m. Looking for a more precise position…`)
      }
    }, error => {
      if (error.code === 1) finish('Location access is blocked. Allow it in your browser or device settings and try again, or paste coordinates from Maps.')
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: LOCATION_WINDOW_MS })
  }

  function previewCoordinates() {
    const point = parseDeliveryPin(coordinates)
    if (!point) {
      setMessage('Copy the latitude and longitude of the dropped pin from Maps and paste them separated by a comma.')
      return
    }
    if (!isWithinDeliveryPinBounds(point)) {
      setMessage('Those coordinates are outside the supported area for Nigerian delivery. Check the dropped pin and try again.')
      return
    }
    setManual(false)
    setMessage('')
    setCandidate({ point })
  }

  function confirm() {
    if (!candidate) return
    onChange(candidate.point)
    setCandidate(null)
    setCoordinates('')
    setMessage(home ? 'Delivery pin added.' : 'Centres sorted by distance from your pin.')
  }

  return (
    <div className="space-y-3 rounded-2xl bg-stone-50 p-4 text-sm">
      <div className="flex items-start gap-2.5">
        <MapPin className="mt-0.5 size-5 shrink-0 text-orange-900" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold text-stone-900">{home ? 'Delivery pin' : 'Sort nearby centres'}</p>
          <p id={helpId} className="mt-1 leading-5 text-stone-600">
            {home ? 'Optional. Use your location if you’re at the delivery address, or paste coordinates for another address.' : `Use a pin to sort the available GIG centres in ${state} by distance.`}
          </p>
        </div>
      </div>
      {candidate ? (
        <div className="space-y-2 rounded-xl bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p role="status" className="font-medium text-stone-900">
              {candidate.accuracy === undefined ? 'Pin ready for review' : `Location found · about ${Math.ceil(candidate.accuracy)} m accuracy`}
            </p>
            <a className={link} href={mapHref(candidate.point)} target="_blank" rel="noreferrer">View on map</a>
          </div>
          <p className="leading-5 text-stone-600">{home ? `Make sure the pin marks your delivery address in ${state}.` : 'Confirm the point you want to sort from.'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={confirm}>{home ? 'Confirm delivery pin' : 'Sort from this pin'}</button>
            <button type="button" className={link} onClick={() => setCandidate(null)}>Discard preview</button>
          </div>
        </div>
      ) : manual ? (
        <div className="space-y-2">
          <label htmlFor={inputId} className="block font-medium text-stone-900">Coordinates from Google Maps</label>
          <input id={inputId} type="text" autoCapitalize="off" spellCheck={false} maxLength={2048} value={coordinates}
            onChange={event => { setCoordinates(event.target.value); setMessage('') }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); previewCoordinates() } }}
            placeholder="6.521234, 3.351234" aria-describedby={helpId}
            className="min-h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600" />
          <p className="leading-5 text-stone-600">Drop a pin in Maps and copy its coordinates. You can also paste a full Google Maps link containing those coordinates.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={previewCoordinates}>Review pin</button>
            <button type="button" className={link} onClick={() => { setManual(false); setMessage('') }}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {pin && <div className="flex flex-wrap items-center gap-x-2">
            <CheckCircle2 className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="font-medium text-emerald-900">{home ? 'Delivery pin confirmed' : 'Sorted by distance'}</span>
            <a className={link} href={mapHref(pin)} target="_blank" rel="noreferrer">View on map</a>
            <button type="button" className={link} onClick={() => { onChange(null); setMessage(home ? 'Delivery pin removed.' : 'Distance sorting cleared.') }}>{home ? 'Remove pin' : 'Clear sorting'}</button>
          </div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={searching} onClick={locate} aria-describedby={helpId}>
              {searching ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Crosshair className="size-4" aria-hidden="true" />}
              {searching ? 'Finding your location…' : pin ? 'Refresh device location' : 'Use my location'}
            </button>
            {searching ? <button type="button" className={link} onClick={() => { stopSearch.current?.(); setSearching(false); setMessage('Location search cancelled.') }}>Cancel search</button> :
              <button type="button" className={link} onClick={() => { setManual(true); setMessage('') }}>Paste coordinates</button>}
          </div>
        </div>
      )}
      <p role="status" className={message ? 'leading-5 text-stone-700' : 'sr-only'}>{message}</p>
    </div>
  )
}
