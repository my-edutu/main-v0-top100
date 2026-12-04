'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlatformInsights } from '@/lib/admin/platform-insights'
import { fetchWithTimeout } from '@/lib/http/fetch-with-timeout'

export function usePlatformInsights() {
  const [data, setData] = useState<PlatformInsights | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const active = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    try {
      const response = await fetchWithTimeout('/api/admin/insights', {
        cache: 'no-store', signal: controller.signal,
      }, 30_000)
      if (!controller.signal.aborted && (response.status === 401 || response.status === 403)) setData(null)
      if (!response.ok) throw new Error('Insights unavailable')
      const result: PlatformInsights = await response.json()
      if (!controller.signal.aborted) {
        setData(result)
        setError(false)
      }
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      if (active.current === controller) {
        active.current = null
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh() }, 0)
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 60_000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
      active.current?.abort()
      active.current = null
    }
  }, [refresh])

  return { data, loading, error, refresh }
}
