import { describe, expect, it } from 'vitest'

import {
  advanceDeliveryTrackingState,
  deliveryTrackingPresentation,
  normalizeDeliveryTrackingState,
  deliveryPickupReminder,
} from '@/lib/awards/delivery/tracking'
import { trackingView } from '@/lib/awards/tracking-view'

describe('carrier-neutral award delivery tracking', () => {
  it.each([
    ['accepted', 'booked'],
    ['dispatched', 'booked'],
    ['awaiting pickup', 'booked'],
    ['picked-up', 'collected'],
    ['in transit', 'in_transit'],
    ['shipment received by customer', 'delivered'],
  ] as const)('normalizes %s as %s', (raw, expected) => {
    expect(normalizeDeliveryTrackingState(raw)).toBe(expected)
  })

  it('never lets a stale carrier poll move a parcel backwards', () => {
    expect(advanceDeliveryTrackingState('in_transit', 'booked')).toBe('in_transit')
    expect(advanceDeliveryTrackingState('delivered', 'in transit')).toBe('delivered')
    expect(advanceDeliveryTrackingState('unknown', 'collected')).toBe('collected')
  })

  it('keeps a service-centre booking waiting for the courier, not the recipient', () => {
    const presentation = deliveryTrackingPresentation({ status: 'dispatched', deliveryMode: 'service_centre' })
    expect(presentation).toMatchObject({ state: 'booked', label: 'Awaiting courier pickup' })
    expect(presentation.description).not.toMatch(/ready for collection|ready for pickup/i)
    expect(deliveryTrackingPresentation({ status: 'dispatched', deliveryMode: 'home' })).toMatchObject({ state: 'booked', label: 'Awaiting courier pickup' })
    expect(deliveryTrackingPresentation({ status: 'dispatched', deliveryMode: 'home', trackingStatus: 'collected' })).toMatchObject({ state: 'collected', label: 'Collected' })
    expect(deliveryTrackingPresentation({ status: 'dispatched', deliveryMode: 'home', trackingStatus: 'in_transit' })).toMatchObject({ state: 'in_transit', label: 'In transit' })
  })

  it('keeps the legacy four-step index while correcting dispatched copy', () => {
    expect(trackingView('dispatched')).toMatchObject({ index: 1, title: 'Awaiting courier pickup' })
    expect(trackingView('dispatched', { trackingStatus: 'collected' })).toMatchObject({ title: 'Collected' })
    expect(trackingView('delivered')).toMatchObject({ index: 3, title: 'Delivered' })
  })

  it('flags a GIG booking for staff follow-up after one day without pickup evidence', () => {
    const now = new Date('2026-12-02T10:00:00+01:00')
    expect(deliveryPickupReminder({ status: 'dispatched', trackingStatus: null, bookingStartedAt: '2026-12-01T09:00:00+01:00', now }))
      .toMatchObject({ kind: 'overdue', label: 'Pickup follow-up due' })
    expect(deliveryPickupReminder({ status: 'dispatched', pickupDate: '2026-12-02', pickupEtaTime: '2026-12-02 09:00:00', now }))
      .toMatchObject({ kind: 'overdue', label: 'Courier pickup overdue', dueAt: '2026-12-02T08:00:00.000Z' })
  })

  it('flags a missed physical courier pickup window without treating recipient pickup as complete', () => {
    expect(deliveryPickupReminder({
      status: 'dispatched', trackingStatus: 'booked', pickupDate: '2026-12-01',
      now: new Date('2026-12-02T09:00:00+01:00'),
    })).toMatchObject({ kind: 'overdue', label: 'Courier pickup overdue' })
    expect(deliveryPickupReminder({
      status: 'dispatched', trackingStatus: 'collected', pickupDate: '2026-12-01',
      now: new Date('2026-12-02T09:00:00+01:00'),
    }).kind).toBe('none')
  })
})
