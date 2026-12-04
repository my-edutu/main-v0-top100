import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import AwardeesCarousel from '@/app/apply/_components/awardees-carousel'

const { loadAwardees } = vi.hoisted(() => ({ loadAwardees: vi.fn() }))
vi.mock('@/lib/awardees', () => ({ getAwardees: loadAwardees }))

it('shows at most 24 public records with working profile slugs', async () => {
  const publicRows = Array.from({ length: 30 }, (_, i) => ({
    name: 'Leader ' + i, slug: 'leader-' + i, is_public: true,
  }))
  loadAwardees.mockResolvedValue([
    { name: 'Hidden record', slug: 'private-record', is_public: false },
    { name: 'Unlinked record', slug: '', awardee_id: 'missing-slug', is_public: true },
    ...publicRows,
  ])
  const html = renderToStaticMarkup(await AwardeesCarousel())
  const hrefs = new Set(Array.from(html.matchAll(/href="(\/awardees\/[^"]+)"/g), match => match[1]))
  expect([...hrefs]).toEqual(publicRows.slice(0, 24).map(row => '/awardees/' + row.slug))
  expect(html).not.toContain('Hidden record')
  expect(html).not.toContain('Unlinked record')
})
