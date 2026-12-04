'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from '@/components/safe-image'
import Link from 'next/link'
import AwardeePortraitTile from '@/app/components/AwardeePortraitTile'
import partnershipStyles from '@/app/components/PartnershipHeroSection.module.css'
import { usePathname, useSearchParams } from 'next/navigation'
import { ArrowRight, Search, ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'

import type { Awardee } from '@/lib/awardees-shared'
import { normalizeAwardeeEntry } from '@/lib/awardees-shared'
import { countryKey, getDiscoverySummary } from '@/lib/awardee-discovery'
import { resolveSupabasePortrait } from '@/lib/media/remote-image-source'
import { DirectorySearch } from '@/components/directory-search'
import { readAwardeeFilters } from '@/lib/talent/directory-state'
import { supabase } from '@/lib/supabase/client'
import type { AwardeeDirectoryEntry } from '@/types/profile'

const itemsPerPage = 18
const hasProfilePhoto = (person: Awardee) => Boolean(resolveSupabasePortrait(person.avatar_url))
const hasLiveSupabaseKey =
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.startsWith('eyJ'))

type AwardeesPageProps = {
  embedded?: boolean
  initialPeople: Awardee[]
  initialSearchParams?: {
    page?: string
    search?: string
    year?: string
    country?: string
  }
}

const parseYearParam = (year?: string | null): number | 'all' => {
  if (year === 'all') return 'all'
  if (!year) return 2025
  const parsed = Number.parseInt(year, 10)
  return [2024, 2025, 2026].includes(parsed) ? parsed : 2025
}

function replaceFilters(params: URLSearchParams) {
  const url = new URL(window.location.href)
  url.search = params.toString()
  window.history.replaceState(null, '', url)
}

function searchableText(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export default function AwardeesPageClient({ initialPeople, initialSearchParams, embedded = false }: AwardeesPageProps) {
  const [people, setPeople] = useState<Awardee[]>(() =>
    [...initialPeople],
  )
  const [searchTerm, setSearchTerm] = useState(initialSearchParams?.search ?? '')

  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set())

  const pathname = usePathname()
  const searchParams = useSearchParams()

  const currentPageFromUrl = Number(searchParams.get('page')) || 1

  const searchValue = searchParams.get('search') || ''
  const awardeeFilters = readAwardeeFilters(searchParams)
  const yearKey = embedded ? 'awardeeYear' : 'year'
  const countryParam = embedded ? 'awardeeCountry' : 'country'
  const selectedYear = parseYearParam(embedded ? awardeeFilters.year : searchParams.get('year'))
  const selectedCountry = countryKey(embedded ? awardeeFilters.country : searchParams.get('country'))

  useEffect(() => {
    setSearchTerm(searchValue)
  }, [searchValue])

  const pageHref = useCallback(
    (newPage: number) => {
      const params = new URLSearchParams(Array.from(searchParams.entries()))
      if (newPage <= 1) {
        params.delete('page')
      } else {
        params.set('page', newPage.toString())
      }
      const query = params.toString()
      return `${pathname}${query ? `?${query}` : ''}${embedded ? '#leader-directory' : ''}`
    },
    [embedded, pathname, searchParams],
  )

  const updateYear = useCallback(
    (year: number | 'all') => {
      const params = new URLSearchParams(window.location.search)
      params.delete('page')
      params.delete(countryParam)
      if (embedded && params.get('view') !== 'talent') {
        params.delete('year')
        params.delete('country')
      }

      if (year === 'all') {
        params.set(yearKey, 'all')
      } else {
        params.set(yearKey, year.toString())
      }

      replaceFilters(params)
    },
    [countryParam, embedded, yearKey],
  )

  const updateSearch = (value: string) => {
    setSearchTerm(value)
    const params = new URLSearchParams(window.location.search)
    params.delete('page')
    if (value) params.set('search', value)
    else params.delete('search')
    replaceFilters(params)
  }

  const cohortPeople = useMemo(() => selectedYear === 'all'
    ? people
    : people.filter(person => Number(person.year) === selectedYear), [people, selectedYear])
  const summary = useMemo(() => getDiscoverySummary(cohortPeople), [cohortPeople])
  const impactSummary = useMemo(() => getDiscoverySummary(people), [people])

  const updateCountry = (country: string) => {
    const params = new URLSearchParams(window.location.search)
    params.delete('page')
    if (embedded && params.get('view') !== 'talent') params.delete('country')
    if (country) params.set(countryParam, country)
    else params.delete(countryParam)
    replaceFilters(params)
  }
  const resetFilters = () => {
    setSearchTerm('')
    const params = new URLSearchParams(window.location.search)
    params.delete('search')
    params.delete(countryParam)
    params.delete(yearKey)
    if (embedded && params.get('view') !== 'talent') {
      params.delete('country')
      params.delete('year')
    }
    params.delete('page')
    replaceFilters(params)
  }

  const searchIndex = useMemo(() => cohortPeople.map(person => ({
    person,
    country: countryKey(person.country),
    hasPhoto: hasProfilePhoto(person),
    search: searchableText([
      person.name, person.country, person.course, person.headline, person.tagline, person.bio,
      person.cohort, person.current_school, person.field_of_study, ...(person.interests ?? []),
    ].join(' ')),
  })).sort((a, b) => Number(b.hasPhoto) - Number(a.hasPhoto) ||
    a.person.name.localeCompare(b.person.name, 'en') || a.person.slug.localeCompare(b.person.slug, 'en')),
  [cohortPeople])

  const filteredPeople = useMemo(() => {
    const term = searchableText(searchTerm.trim())
    return searchIndex.filter(row => (!selectedCountry || row.country === selectedCountry) &&
      (!term || row.search.includes(term))).map(row => row.person)
  }, [searchIndex, searchTerm, selectedCountry])

  const totalItems = filteredPeople.length
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage))
  const currentPage = Math.max(1, Math.min(Math.floor(currentPageFromUrl), totalPages))
  const startIndex = (currentPage - 1) * itemsPerPage
  const currentPeople = filteredPeople.slice(startIndex, startIndex + itemsPerPage)

  const upsertAwardee = useCallback((entry: Awardee) => {
    setPeople((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.slug === entry.slug || item.awardee_id === entry.awardee_id,
      )

      if (!entry.is_public) {
        if (existingIndex === -1) return prev
        const clone = [...prev]
        clone.splice(existingIndex, 1)
        return clone
      }

      if (existingIndex >= 0) {
        const clone = [...prev]
        clone[existingIndex] = { ...clone[existingIndex], ...entry }
        return clone
      }

      const clone = [...prev]
      clone.splice(Math.floor(Math.random() * (clone.length + 1)), 0, entry)
      return clone
    })
  }, [])

  const removeAwardeeBySlug = useCallback((slug?: string | null, awardeeId?: string | null) => {
    if (!slug && !awardeeId) return
    setPeople((prev) =>
      prev.filter((item) => {
        if (slug && item.slug === slug) return false
        if (awardeeId && item.awardee_id === awardeeId) return false
        return true
      }),
    )
  }, [])

  const fetchLatestEntry = useCallback(async (filters: {
    slug?: string | null
    profileId?: string | null
    awardeeId?: string | null
  }) => {
    let query = supabase.from('awardee_directory')
      .select('awardee_id,profile_id,name,slug,is_public,country,year,avatar_url,headline,tagline,bio,cohort,current_school,field_of_study,interests')
      .eq('is_public', true).limit(1)
    if (filters.slug) {
      query = query.eq('slug', filters.slug)
    } else if (filters.profileId) {
      query = query.eq('profile_id', filters.profileId)
    } else if (filters.awardeeId) {
      query = query.eq('awardee_id', filters.awardeeId)
    }

    const { data, error } = await query.maybeSingle()
    if (error) {
      console.error('Realtime awardee refresh failed', error)
      return null
    }
    if (!data) return null
    return normalizeAwardeeEntry(data as AwardeeDirectoryEntry)
  }, [])

  useEffect(() => {
    if (!hasLiveSupabaseKey) {
      return
    }

    const channel = supabase
      .channel('awardee-directory-stream')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        async (payload) => {
          if (payload.eventType === 'DELETE') {
            removeAwardeeBySlug((payload.old as any)?.slug ?? null, null)
            return
          }
          const entry = await fetchLatestEntry({
            slug: (payload.new as any)?.slug ?? (payload.old as any)?.slug,
            profileId: (payload.new as any)?.id ?? (payload.old as any)?.id,
          })
          if (entry) {
            upsertAwardee(entry)
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'awardees' },
        async (payload) => {
          if (payload.eventType === 'DELETE') {
            removeAwardeeBySlug((payload.old as any)?.slug ?? null, (payload.old as any)?.id ?? null)
            return
          }
          const entry = await fetchLatestEntry({
            slug: (payload.new as any)?.slug ?? (payload.old as any)?.slug,
            awardeeId: (payload.new as any)?.id ?? (payload.old as any)?.id,
          })
          if (entry) {
            upsertAwardee(entry)
          }
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchLatestEntry, removeAwardeeBySlug, upsertAwardee, hasLiveSupabaseKey])

  return (
    <div className={embedded ? undefined : "leaders-discovery"}>
      <div className={embedded ? undefined : "leaders-container"}>
        {!embedded && (
          <header className="impact-hero" aria-labelledby="awardees-impact-title">
            <h1 id="awardees-impact-title">Our awardees</h1>
            <p className="impact-hero-deck">
              {impactSummary.leaders.toLocaleString('en-GB')} {impactSummary.leaders === 1 ? 'leader' : 'leaders'}
              {impactSummary.countries.length > 0 && ` across ${impactSummary.countries.length} ${impactSummary.countries.length === 1 ? 'country' : 'countries'}`}
            </p>
          </header>
        )}

        <section id="leader-directory" className={cn("leader-directory", embedded && "border-t border-stone-200")} aria-labelledby="directory-heading">
          <div className="directory-title-row">
            <h2 id="directory-heading">{embedded ? "Awardees" : "Explore the directory"}</h2>
            {!embedded && <p>Find awardees by name, country, field, or cohort.</p>}
          </div>
          <div className="directory-toolbar">
            <DirectorySearch
              id="awardee-search"
              label="Search leaders by name, country, or field"
              placeholder="Find a name, country, or field…"
              value={searchTerm}
              onChange={updateSearch}
              filterLabel="Filter leaders"
              hasFilters={selectedYear !== 2025 || Boolean(selectedCountry)}
            >
              <div className="directory-select"><label htmlFor="cohort-filter">Cohort</label><select id="cohort-filter" value={selectedYear} onChange={event => updateYear(event.target.value === 'all' ? 'all' : Number(event.target.value))}><option value="all">All years</option><option value="2026">2026</option><option value="2025">2025</option><option value="2024">2024</option></select></div>
              <div className="directory-select"><label htmlFor="country-filter">Country</label><select id="country-filter" value={selectedCountry} onChange={event => updateCountry(event.target.value)}><option value="">All countries</option>{summary.countries.map(country => <option value={country.key} key={country.key}>{country.name} ({country.count})</option>)}</select></div>
              <div className="directory-country-shortcuts" aria-label="Browse popular countries">
                <span>Popular countries</span><div className="country-chips">
                  {summary.countries.slice(0, 5).map(country => <button key={country.key} onClick={() => updateCountry(selectedCountry === country.key ? '' : country.key)} aria-pressed={selectedCountry === country.key} className={cn(selectedCountry === country.key && 'is-selected')}>{country.name}<span>{country.count}</span></button>)}
                </div>
              </div>
              {(searchTerm || selectedCountry || selectedYear !== 2025) && <button className="directory-clear-filters" onClick={resetFilters}>Clear filters</button>}
            </DirectorySearch>
          </div>

          <p role="status" className="sr-only">{totalItems} matching {totalItems === 1 ? 'leader' : 'leaders'}</p>
          {filteredPeople.length === 0 ? (
            <div className="directory-empty"><Search size={28} /><h3>No leaders found</h3><p>Try another name, country, field, or cohort.</p>{(searchTerm || selectedCountry || selectedYear !== 2025) && <button onClick={resetFilters}>Clear filters <ArrowRight size={16} /></button>}</div>
          ) : (
            <div className="leaders-grid">
              {currentPeople.map(person => {
                const portrait = failedPhotos.has(person.slug) ? null : resolveSupabasePortrait(person.avatar_url)
                return (
                  <Link
                    key={person.slug}
                    href={`/awardees/${encodeURIComponent(person.slug)}`}
                    className="block min-w-0 focus-visible:outline focus-visible:outline-orange-700 hover:underline"
                  >
                    <AwardeePortraitTile name={person.name} compact>
                      {portrait ? (
                        <Image
                          src={portrait}
                          alt=""
                          fill
                          sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, (max-width: 1320px) 25vw, 303px"
                          className="object-contain"
                          onError={() => setFailedPhotos(previous => new Set(previous).add(person.slug))}
                        />
                      ) : (
                        <span aria-hidden="true" className="grid h-full place-items-center text-3xl font-medium text-stone-500">
                          {person.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
                        </span>
                      )}
                    </AwardeePortraitTile>
                  </Link>
                )
              })}
            </div>
          )}
          {totalPages > 1 && (
            <nav className="directory-pagination" aria-label="Directory pagination">
              {currentPage > 1 && <Link prefetch={false} href={pageHref(currentPage - 1)}>Previous</Link>}
              <span>Page {currentPage} of {totalPages}</span>
              {currentPage < totalPages && <Link prefetch={false} href={pageHref(currentPage + 1)}>Next</Link>}
            </nav>
          )}
          {embedded && (
            <nav className="directory-pagination" aria-label="Explore Top100">
              <Link href="/awardees?year=all#leader-directory">All awardee profiles</Link>
              <Link href="/awardees?year=2024#leader-directory">2024 cohort</Link>
              <Link href="/awardees#leader-directory">2025 cohort</Link>
              <Link href="/awardees?year=2026#leader-directory">2026 cohort</Link>
              <Link href="/interviews">Impact interviews</Link>
              <Link href="/blog">Articles and stories</Link>
            </nav>
          )}
        </section>
        {!embedded && (
          <section className={cn(partnershipStyles.card, "mt-10 sm:mt-16")} aria-labelledby="awardees-partnership-title">
            <div className={partnershipStyles.content}>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest">Create impact together</p>
              <h2 id="awardees-partnership-title" className={partnershipStyles.title}>Invest in Africa’s next generation of leaders.</h2>
              <p className={partnershipStyles.description}>Help a young leader take their next step. Fund a scholarship, offer mentorship, or host a workshop with Top100.</p>
              <div className={partnershipStyles.actions}>
                <Link href="/partnership" className={partnershipStyles.action}>
                  Partner with Top100 <span><ArrowUpRight size={16} aria-hidden="true" /></span>
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
