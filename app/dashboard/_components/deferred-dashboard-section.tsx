'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

type DeferredDashboardSectionProps = {
  children: ReactNode
  /**
   * Keep this optional so sections that may resolve to no content do not add
   * a fake block to the initial layout (and then shift the page when it is
   * removed). The home dashboard uses a real fallback only for rails with a
   * stable, always-present height.
   */
  fallback?: ReactNode
  /** Start loading before the section reaches the viewport. */
  rootMargin?: string
  className?: string
}

/**
 * Keep below-the-fold dashboard sections out of the initial client tree until
 * a member is likely to read them. A fallback may reserve space in the server
 * shell for a stable rail; omit it when the deferred section can be empty.
 */
export function DeferredDashboardSection({
  children,
  fallback = null,
  rootMargin = '600px 0px',
  className = 'min-w-0',
}: DeferredDashboardSectionProps) {
  const [ready, setReady] = useState(false)
  const sectionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (ready) return

    const section = sectionRef.current
    if (!section) return

    if (typeof IntersectionObserver === 'undefined') {
      const timeout = window.setTimeout(() => setReady(true), 1200)
      return () => window.clearTimeout(timeout)
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      setReady(true)
    }, { rootMargin })

    observer.observe(section)
    return () => observer.disconnect()
  }, [ready, rootMargin])

  return <div ref={sectionRef} className={className}>{ready ? children : fallback}</div>
}
