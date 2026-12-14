export type DeliveryPin = { latitude: number; longitude: number }

export const deliveryPinBounds = {
  minLatitude: 4, maxLatitude: 14, minLongitude: 2.5, maxLongitude: 15,
} as const

export function isWithinDeliveryPinBounds({ latitude, longitude }: DeliveryPin) {
  const bounds = deliveryPinBounds
  return latitude >= bounds.minLatitude && latitude <= bounds.maxLatitude
    && longitude >= bounds.minLongitude && longitude <= bounds.maxLongitude
}

export function parseDeliveryPin(value: string): DeliveryPin | null {
  let coordinates = value.trim()
  if (coordinates.startsWith('https://')) {
    try {
      const url = new URL(coordinates)
      if (!['google.com', 'www.google.com', 'maps.google.com'].includes(url.hostname)) return null
      // Explicit pin coordinates only. A Maps @latitude,longitude can be the map's viewport centre.
      coordinates = url.searchParams.get('query') ?? url.searchParams.get('q') ?? ''
    } catch {
      return null
    }
  }
  const match = coordinates.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
  if (!match) return null
  const [, lat, lon] = match
  const point = { latitude: Number(lat), longitude: Number(lon) }
  return Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180 ? point : null
}
