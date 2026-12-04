import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { DeferredDashboardSection } from '@/app/dashboard/_components/deferred-dashboard-section'

const dashboardHomeSource = readFileSync(join(process.cwd(), 'app/dashboard/_components/dashboard-home.tsx'), 'utf8')

describe('dashboard home deferred sections', () => {
  it('keeps deferred content out of the initial server shell', () => {
    const markup = renderToStaticMarkup(
      <DeferredDashboardSection fallback={<p>Preparing this section…</p>}>
        <p>Expensive home section</p>
      </DeferredDashboardSection>,
    )

    expect(markup).toContain('Preparing this section…')
    expect(markup).not.toContain('Expensive home section')
  })

  it('does not reserve a placeholder when a deferred section has no fallback', () => {
    const markup = renderToStaticMarkup(
      <DeferredDashboardSection>
        <p>Optional home section</p>
      </DeferredDashboardSection>,
    )

    expect(markup).toBe('<div class="min-w-0"></div>')
    expect(markup).not.toContain('Optional home section')
  })

  it('keeps the above-the-fold dashboard links eager', () => {
    expect(dashboardHomeSource).toContain('<Project100LaunchCard />')
    expect(dashboardHomeSource).toContain('<AwardHomeCards />')
    expect(dashboardHomeSource).toContain('{futureProgrammes}')
    expect(dashboardHomeSource).not.toContain("import { Project100LaunchCard } from './deferred-dashboard-section'")
    expect(dashboardHomeSource).not.toContain("from './awardee-onboarding-journey'")
    expect(dashboardHomeSource).not.toContain("from './dashboard-featured-promotions'")
    expect(dashboardHomeSource).not.toContain("from './home-opportunities'")
  })
})
