import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { persistDeliveryTracking, persistLegacyTracking, readActiveRows, trackActiveAwardDeliveries, type LegacyTrackingRow } from '@/lib/awards/delivery/tracking-worker'

function database(data: unknown = { id: 'saved' }) {
  const chain: Record<string, any> = {
    update: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    is: vi.fn(() => chain),
    select: vi.fn(() => chain),
    maybeSingle: vi.fn(async () => ({ data, error: null })),
  }
  return { from: vi.fn(() => chain), chain }
}

function readDatabase(deliveries: unknown[] = [], legacy: unknown[] = []) {
  const selects: Array<{ table: string; fields: string }> = []
  const from = vi.fn((table: string) => {
    const rows = table === 'award_delivery_orders' ? deliveries : legacy
    const chain: Record<string, any> = {
      select: vi.fn((fields: string) => { selects.push({ table, fields }); return chain }),
      eq: vi.fn(() => chain),
      in: vi.fn(() => chain),
      not: vi.fn(() => chain),
      or: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve, reject),
    }
    return chain
  })
  return { from, selects }
}

function compareAndSetDatabase() {
  let trackingStatus: string | null = null
  const from = vi.fn(() => {
    const conditions: Record<string, unknown> = {}
    let pendingUpdate: Record<string, unknown> | null = null
    const chain: Record<string, any> = {
      update: vi.fn((values: Record<string, unknown>) => { pendingUpdate = values; return chain }),
      eq: vi.fn((field: string, value: unknown) => { conditions[field] = value; return chain }),
      is: vi.fn((field: string, value: unknown) => { conditions[field] = value; return chain }),
      select: vi.fn(() => chain),
      maybeSingle: vi.fn(async () => {
        const matches = conditions.tracking_status === null ? trackingStatus === null : conditions.tracking_status === trackingStatus
        if (!matches) return { data: null, error: null }
        trackingStatus = String(pendingUpdate?.tracking_status ?? trackingStatus)
        return { data: { id: 'delivery-1' }, error: null }
      }),
    }
    return chain
  })
  return { from, getTrackingStatus: () => trackingStatus }
}

describe('award delivery tracking worker writes', () => {
  it('stores a separate delivery observation without changing dispatched lifecycle', async () => {
    const db = database({ id: 'delivery-1' })
    const result = await persistDeliveryTracking({
      id: 'delivery-1', status: 'dispatched', waybill: 'WB-1', tracking_status: null,
      tracking_description: null, tracking_checked_at: null, tracking_event_at: null,
      resolved_delivery: { mode: 'home', stationId: 1, latitude: 6.5, longitude: 3.3, formattedAddress: 'Lagos' },
    }, { status: 'in_transit', description: 'Moving through Lagos', raw: { updatedAt: '2026-12-02T08:00:00Z' } }, db, new Date('2026-12-02T09:00:00Z'))
    expect(result.state).toBe('in_transit')
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ tracking_status: 'in_transit', tracking_description: 'Moving through Lagos', tracking_checked_at: '2026-12-02T09:00:00.000Z', tracking_event_at: '2026-12-02T08:00:00.000Z' }))
    expect(db.chain.eq).toHaveBeenCalledWith('status', 'dispatched')
    expect(db.chain.is).toHaveBeenCalledWith('tracking_status', null)
  })

  it('uses an affirmative raw pickup event to mark a parcel collected', async () => {
    const db = database({ id: 'delivery-1' })
    const result = await persistDeliveryTracking({
      id: 'delivery-1', status: 'dispatched', waybill: 'WB-1', tracking_status: null,
      tracking_description: null, tracking_checked_at: null, tracking_event_at: null,
      resolved_delivery: { mode: 'home', stationId: 1, latitude: 6.5, longitude: 3.3, formattedAddress: 'Lagos' },
    }, { status: 'dispatched', carrierStatus: 'picked_up', description: 'Picked up by courier', raw: null }, db, new Date('2026-12-02T09:00:00Z'))
    expect(result.state).toBe('collected')
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ tracking_status: 'collected' }))
  })

  it('advances the historical order lifecycle only for legal forward states', async () => {
    const db = database({ id: 'order-1', status: 'in_transit' })
    const row: LegacyTrackingRow = { id: 'order-1', status: 'dispatched', gig_waybill: 'WB-1', gig_last_status: null, gig_tracking_status: null }
    const result = await persistLegacyTracking(row, { status: 'in_transit', description: 'Collected by courier', raw: null }, db, new Date('2026-12-02T09:00:00Z'))
    expect(result.state).toBe('in_transit')
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'in_transit', gig_tracking_status: 'in_transit', gig_last_status: 'Collected by courier' }))
  })

  it('retains the delivered state when a stale poll reports dispatched', async () => {
    const db = database({ id: 'order-1', status: 'delivered' })
    const row: LegacyTrackingRow = { id: 'order-1', status: 'delivered', gig_waybill: 'WB-1', gig_tracking_status: 'delivered' }
    const result = await persistLegacyTracking(row, { status: 'dispatched', description: 'Old carrier event', raw: null }, db, new Date('2026-12-02T09:00:00Z'))
    expect(result.state).toBe('delivered')
    expect(db.chain.update).toHaveBeenCalledWith(expect.objectContaining({ gig_tracking_status: 'delivered' }))
    expect(db.chain.update.mock.calls[0][0].status).toBeUndefined()
  })

  it('reads only columns that exist in the two delivery ledgers', async () => {
    const db = readDatabase()
    await readActiveRows(db, 3)
    expect(db.selects).toHaveLength(2)
    expect(db.selects.map(item => item.fields).join(',')).not.toContain('carrier')
  })

  it('stops stalled carrier calls at the worker time budget', async () => {
    const db = readDatabase([
      { id: 'delivery-1', status: 'dispatched', waybill: 'WB-1', tracking_status: null, resolved_delivery: { provider: 'gig' } },
      { id: 'delivery-2', status: 'dispatched', waybill: 'WB-2', tracking_status: null, resolved_delivery: { provider: 'gig' } },
    ])
    const startedAt = Date.now()
    const result = await trackActiveAwardDeliveries(db, {
      maxDurationMs: 35,
      trackTimeoutMs: 10,
      concurrency: 2,
      courierFactory: () => ({ name: 'test', track: async () => new Promise<never>(() => {}) }),
    })
    expect(Date.now() - startedAt).toBeLessThan(500)
    expect(result).toMatchObject({ checked: 2, errors: 2, skipped: 0 })
  })

  it('prevents a stale concurrent observation from replacing the newer state', async () => {
    const db = compareAndSetDatabase()
    const row = {
      id: 'delivery-1', status: 'dispatched' as const, waybill: 'WB-1', tracking_status: null,
      tracking_description: null, tracking_checked_at: null, tracking_event_at: null,
      resolved_delivery: { mode: 'home' as const, stationId: 1, latitude: 6.5, longitude: 3.3, formattedAddress: 'Lagos' },
    }
    await Promise.all([
      persistDeliveryTracking(row, { status: 'in_transit', description: 'Moving', raw: null }, db),
      persistDeliveryTracking(row, { status: 'dispatched', description: 'Booking', raw: null }, db),
    ])
    expect(db.getTrackingStatus()).toBe('in_transit')
  })
})
