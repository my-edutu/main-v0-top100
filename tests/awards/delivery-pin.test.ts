import { describe, expect, it } from 'vitest'
import { isWithinDeliveryPinBounds, parseDeliveryPin } from '@/lib/awards/delivery-pin'

describe('delivery pin coordinates', () => {
  const point = { latitude: 6.521234, longitude: 3.351234 }

  it.each([
    ' 6.521234, 3.351234 ',
    'https://www.google.com/maps/search/?api=1&query=6.521234%2C3.351234',
    'https://maps.google.com/?q=6.521234,3.351234',
  ])('reads explicit coordinates from %s', value => {
    expect(parseDeliveryPin(value)).toEqual(point)
    expect(isWithinDeliveryPinBounds(point)).toBe(true)
  })

  it.each([
    'https://www.google.com/maps/@6.521234,3.351234,18z',
    'https://maps.app.goo.gl/short-link',
    'https://www.google.com.example/maps?q=6.521234,3.351234',
    '96, 3.351234',
    '6.521234, 3.351234, 18',
  ])('rejects a value without usable explicit coordinates %s', value => {
    expect(parseDeliveryPin(value)).toBeNull()
  })

  it('separates valid coordinates from the supported delivery area', () => {
    const point = parseDeliveryPin('51.5, -0.12')
    expect(point).toEqual({ latitude: 51.5, longitude: -0.12 })
    expect(isWithinDeliveryPinBounds(point!)).toBe(false)
  })
})
