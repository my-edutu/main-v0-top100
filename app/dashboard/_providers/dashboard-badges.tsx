'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'

import { fetchAwardPayment, type AwardPaymentView } from '@/lib/awards/payment'
import { initializeAwardFunnel, trackConfirmedAwardPayment } from '@/lib/awards/funnel'
import { useDashboardMember } from './dashboard-member'

type DashboardBadgeContextValue = {
  unreadUpdates: number
  awardNeedsAttention: boolean
  awardPayment: AwardPaymentView | null
  setUnreadUpdates: Dispatch<SetStateAction<number>>
  setAwardNeedsAttention: Dispatch<SetStateAction<boolean>>
  refreshBadges: () => Promise<void>
}

const DashboardBadgeContext = createContext<DashboardBadgeContextValue | null>(null)

export function DashboardBadgeProvider({ children }: { children: ReactNode }) {
  const { member, notifications } = useDashboardMember()
  const [unreadUpdates, setUnreadUpdates] = useState(0)
  const [awardNeedsAttention, setAwardNeedsAttention] = useState(false)
  const [awardPayment, setAwardPayment] = useState<AwardPaymentView | null>(null)

  useEffect(() => {
    if (!member.project100Guest) initializeAwardFunnel()
  }, [member.project100Guest])

  const refreshBadges = useCallback(async () => {
    if (member.project100Guest) return
    try {
      const award = await fetchAwardPayment()
      setAwardPayment(award)
      setAwardNeedsAttention(award.needsPayment)
      trackConfirmedAwardPayment(member.id, award)
    } catch {
      // Keep the last known badge state when a transient request fails.
    }
  }, [member.id, member.project100Guest])

  useEffect(() => {
    setUnreadUpdates(notifications.filter(
      notification => notification.status === 'sent' &&
        (notification.audience === 'all' || member.status === 'approved') &&
        !notification.readBy.includes(member.id),
    ).length)
  }, [member.id, member.status, notifications])

  useEffect(() => {
    if (member.project100Guest) return
    void refreshBadges()
    let timeout = 0
    const scheduleRefresh = () => {
      timeout = window.setTimeout(() => {
        if (!document.hidden) void refreshBadges()
        scheduleRefresh()
      }, 240_000 + Math.floor(Math.random() * 120_000))
    }
    scheduleRefresh()
    return () => {
      window.clearTimeout(timeout)
    }
  }, [refreshBadges, member.project100Guest])

  useEffect(() => {
    if (member.project100Guest) return
    const badge = navigator as Navigator & { setAppBadge?: (count: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    const pending = unreadUpdates > 0 ? badge.setAppBadge?.(unreadUpdates) : badge.clearAppBadge?.()
    void pending?.catch(() => {})
  }, [unreadUpdates, member.project100Guest])

  useEffect(() => {
    if (member.project100Guest) return
    let stopped = false
    const controller = new AbortController()
    const check = async () => {
      if (document.hidden) return
      try {
        const response = await fetch('/api/member/notifications', { cache: 'no-store', signal: controller.signal })
        if (!response.ok) return
        const data = await response.json()
        if (!stopped && Number.isInteger(data.unreadCount) && data.unreadCount >= 0) setUnreadUpdates(data.unreadCount)
      } catch { /* Preserve the last known count while offline. */ }
    }
    const interval = window.setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    void check()
    return () => {
      stopped = true
      controller.abort()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
      const badge = navigator as Navigator & { clearAppBadge?: () => Promise<void> }
      void badge.clearAppBadge?.().catch(() => {})
    }
  }, [member.id, member.project100Guest])

  const value = useMemo(
    () => ({
      unreadUpdates,
      awardNeedsAttention,
      awardPayment,
      setUnreadUpdates,
      setAwardNeedsAttention,
      refreshBadges,
    }),
    [awardNeedsAttention, awardPayment, refreshBadges, unreadUpdates],
  )

  return (
    <DashboardBadgeContext.Provider value={value}>
      {children}
    </DashboardBadgeContext.Provider>
  )
}

export function useDashboardBadges() {
  const context = useContext(DashboardBadgeContext)

  if (!context) {
    throw new Error('useDashboardBadges must be used within DashboardBadgeProvider')
  }

  return context
}
