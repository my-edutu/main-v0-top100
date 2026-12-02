import {
  deliveryTrackingPresentation,
  normalizeDeliveryTrackingState,
  type DeliveryTrackingState,
} from './delivery/tracking'

/**
 * Legacy award-order tracking view. Keep its four-step index stable for old
 * clients, while replacing the ambiguous "Dispatched" copy with the truthful
 * "Awaiting courier pickup" label. New separate delivery rows use
 * `deliveryTrackingPresentation` directly because they also need
 * service-centre pickup and collected states.
 */
export function trackingView(
  status: string,
  options: { deliveryMode?: 'home' | 'service_centre'; trackingStatus?: unknown } = {},
) {
  const stages = ['paid', 'dispatched', 'in_transit', 'delivered']
  const index = stages.indexOf(status)
  const trackingState = normalizeDeliveryTrackingState(options.trackingStatus ?? status)
  const presentation = status === 'dispatched'
    ? deliveryTrackingPresentation({ status, deliveryMode: options.deliveryMode, trackingStatus: options.trackingStatus })
    : null
  const titles = ['Payment confirmed', presentation?.label ?? 'Awaiting courier pickup', 'In transit', 'Delivered']
  const descriptions = [
    'Your award is being prepared for dispatch.',
    presentation?.description ?? 'Your courier booking is confirmed. We will show an update when the parcel is collected.',
    'Your parcel is moving through the courier network.',
    'Your award has been delivered.',
  ]

  if (trackingState === 'collected' && status === 'dispatched') {
    return { index, title: 'Collected', description: 'The courier has collected your parcel and it is entering the delivery network.' }
  }
  return {
    index,
    title: index >= 0 ? titles[index] : status === 'cancelled' ? 'Order cancelled' : 'Order needs attention',
    description: index >= 0 ? descriptions[index] : 'Contact the team for an update on this order.',
  }
}

export type { DeliveryTrackingState }
