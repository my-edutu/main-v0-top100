import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import AwardeesPageClient from '@/app/awardees/AwardeesPageClient'
import type { Awardee } from '@/lib/awardees-shared'

const { query } = vi.hoisted(() => ({ query: { value: '' } }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/awardees',
  useSearchParams: () => new URLSearchParams(query.value),
  useRouter: () => ({}),
}))
vi.mock('@/lib/supabase/client', () => ({ supabase: null }))

it('frames the standalone directory with network-wide impact and a partnership invitation', () => {
  query.value = 'year=2026'
  const people: Awardee[] = [
    { awardee_id: 'a', slug: 'ada', name: 'Ada', profile_id: null, is_public: true, country: 'Nigeria', year: 2026 },
    { awardee_id: 'b', slug: 'jo', name: 'Jo', profile_id: null, is_public: true, country: 'Ghana', year: 2025 },
  ]
  const page = renderToStaticMarkup(<AwardeesPageClient initialPeople={people} />)
  expect(page).toContain('Leadership that moves Africa forward.')
  expect(page).toContain('<dt>Recognised leaders</dt><dd>2</dd>')
  expect(page).toContain('<dt>Countries represented</dt><dd>2</dd>')
  expect(page).toContain('href="/partnership"')
  expect(page).not.toContain('Leaders to discover')
  const empty = renderToStaticMarkup(<AwardeesPageClient initialPeople={[]} />)
  expect(empty).toContain('<dt>Recognised leaders</dt><dd>0</dd>')
  const embedded = renderToStaticMarkup(<AwardeesPageClient initialPeople={people} embedded />)
  expect(embedded).toContain('id="leader-directory"')
  expect(embedded).not.toContain('awardees-impact-title')
  expect(embedded).not.toContain('href="/partnership"')
})

it('renders distinct directory pages and crawlable pagination before hydration', () => {
  const profiles: Awardee[] = Array.from({ length: 20 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0')
    return { awardee_id: number, profile_id: null, name: `Leader ${number}`, slug: `leader-${number}`, is_public: true, year: 2026 }
  }).reverse()
  query.value = 'year=all'
  const first = renderToStaticMarkup(<AwardeesPageClient initialPeople={profiles} />)
  expect(first).toContain('href="/awardees?year=all&amp;page=2"')
  expect(first).toContain('href="/awardees/leader-01"')
  expect(first).not.toContain('href="/awardees/leader-19"')

  query.value = 'year=all&page=2'
  const second = renderToStaticMarkup(<AwardeesPageClient initialPeople={profiles} />)
  expect(second).toContain('href="/awardees?year=all"')
  expect(second).toContain('href="/awardees/leader-19"')
  expect(second).not.toContain('href="/awardees/leader-01"')
})
