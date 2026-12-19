import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TalentOpportunities } from '@/components/talent/opportunities'
import { talentDiscoveryEnabled } from '@/lib/talent/features'

const FORMS_ORIGIN = 'https://forms.top100afl.com'
const PROJECT100_INFO_URL = 'https://top100afl.com/initiatives/project100'

type FormbricksSurvey = {
  id: string
  name: string
  status: 'inProgress'
  type: 'link'
}

// Keep the current Project100 Manager application listed and routable even
// when the read-only Formbricks Management API key is not configured.
const PROJECT100_MANAGER_SURVEY: FormbricksSurvey = {
  id: 'cmxsyznb4000gno014e5n7hii',
  name: 'Project100Manager',
  status: 'inProgress',
  type: 'link',
}

type FormsPageProps = {
  params: Promise<{ slug?: string[] }>
}

export const dynamic = 'force-dynamic'

function project100EmbedUrl(): string | null {
  const value = process.env.FORMBRICKS_PROJECT100_EMBED_URL?.trim()
  if (!value) return null

  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}

function surveySlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function surveyEmbedUrl(id: string): string | null {
  const value = (process.env.FORMBRICKS_BASE_URL || 'https://forms-engine.top100afl.com').trim()
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return new URL(`/s/${encodeURIComponent(id)}`, url).toString()
  } catch {
    return null
  }
}

function isPublicSurvey(value: unknown): value is FormbricksSurvey {
  if (!value || typeof value !== 'object') return false
  const survey = value as Record<string, unknown>
  return typeof survey.id === 'string' && survey.id.length > 0 &&
    typeof survey.name === 'string' && survey.name.trim().length > 0 &&
    survey.status === 'inProgress' && survey.type === 'link'
}

async function publishedSurveys(): Promise<FormbricksSurvey[]> {
  const apiKey = process.env.FORMBRICKS_API_KEY?.trim()
  if (!apiKey) return []

  const baseUrl = (process.env.FORMBRICKS_BASE_URL || 'https://forms-engine.top100afl.com').trim()
  let endpoint: URL
  try {
    endpoint = new URL('/api/v1/management/surveys', baseUrl)
    if (endpoint.protocol !== 'https:') return []
  } catch {
    return []
  }

  try {
    const response = await fetch(endpoint, {
      headers: { 'x-api-key': apiKey, accept: 'application/json' },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return []

    const payload: unknown = await response.json()
    const rows = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
        ? (payload as { data: unknown[] }).data
        : []

    const seenSlugs = new Set<string>()
    return rows.filter(isPublicSurvey).filter((survey) => {
      const slug = surveySlug(survey.name)
      if (!slug || seenSlugs.has(slug)) return false
      seenSlugs.add(slug)
      return true
    })
  } catch {
    return []
  }
}

async function availableSurveys(): Promise<FormbricksSurvey[]> {
  const surveys = await publishedSurveys()
  if (surveys.some((survey) => survey.id === PROJECT100_MANAGER_SURVEY.id || surveySlug(survey.name) === 'project100manager')) {
    return surveys
  }
  return [...surveys, PROJECT100_MANAGER_SURVEY]
}

function applicationCard(survey: FormbricksSurvey, href: string) {
  return <article key={survey.id} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
    <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">Programme application</p>
    <h3 className="mt-3 text-xl font-semibold text-stone-950">{survey.name}</h3>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">Applications are open. Submit your details through the secure application form.</p>
    <Link href={href} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-stone-950 px-4 text-sm font-medium text-white hover:bg-stone-800">Open application</Link>
  </article>
}

export async function generateMetadata({ params }: FormsPageProps): Promise<Metadata> {
  const { slug = [] } = await params
  if (slug.length === 0) {
    return {
      title: 'Open Opportunities',
      description: 'Explore open opportunities and application forms shared with the Top100 network.',
      alternates: { canonical: FORMS_ORIGIN },
    }
  }

  if (slug.length === 1) {
    const surveys = await availableSurveys()
    const survey = surveys.find((item) => surveySlug(item.name) === slug[0])
    if (survey || (slug[0] === 'project100' && project100EmbedUrl())) {
      const title = survey?.name || 'Project100 Application'
      return {
        title,
        description: `Apply to ${title} through Top100 Africa Future Leaders.`,
        alternates: { canonical: `${FORMS_ORIGIN}/${slug[0]}` },
        robots: { index: false, follow: false },
      }
    }
  }

  return { title: 'Form not found', robots: { index: false, follow: false } }
}

export default async function FormsPortalPage({ params }: FormsPageProps) {
  const { slug = [] } = await params
  const surveys = await availableSurveys()

  if (slug.length === 0) {
    const legacyProject100Url = project100EmbedUrl()
    const cards = surveys.map((survey) => ({ survey, href: `/${surveySlug(survey.name)}` }))
    if (legacyProject100Url && !cards.some(({ href }) => href === '/project100')) {
      cards.push({
        survey: { id: 'project100-configured', name: 'Project100 application', status: 'inProgress', type: 'link' },
        href: '/project100',
      })
    }

    return <main className="mx-auto max-w-7xl space-y-10 px-5 py-8 sm:px-8 sm:py-10">
      <header className="rounded-[28px] border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-amber-50 p-6 sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-800">Top100 Africa Future Leaders</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl">Open opportunities and applications</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-stone-600">Browse current opportunities and apply to programmes accepting applications.</p>
      </header>

      <section aria-labelledby="published-forms-heading" className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-orange-800">Apply now</p>
          <h2 id="published-forms-heading" className="mt-2 text-2xl font-semibold text-stone-950">Published application forms</h2>
        </div>
        {cards.length ? <div className="grid gap-4 md:grid-cols-2">{cards.map(({ survey, href }) => applicationCard(survey, href))}</div>
          : <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm leading-6 text-stone-600">There are no application forms open right now. Published forms will appear here.</p>}
      </section>

      {talentDiscoveryEnabled() && <section aria-labelledby="opportunities-heading" className="space-y-4">
        <h2 id="opportunities-heading" className="text-2xl font-semibold text-stone-950">Open opportunities</h2>
        <TalentOpportunities />
      </section>}
    </main>
  }

  if (slug.length !== 1) notFound()

  const survey = surveys.find((item) => surveySlug(item.name) === slug[0])
  const legacyProject100Url = slug[0] === 'project100' ? project100EmbedUrl() : null
  if (!survey && !legacyProject100Url) notFound()

  const formName = survey?.name || 'Project100 application'
  const embedUrl = survey ? surveyEmbedUrl(survey.id) : legacyProject100Url
  if (!embedUrl) notFound()

  return (
    <div className="mx-auto min-h-[70vh] max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 sm:mb-8">
        <Link href="/" className="text-sm font-medium text-orange-800 underline-offset-4 hover:underline">
          All opportunities
        </Link>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[.16em] text-orange-800">Top100 Africa Future Leaders</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl">{formName}</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-stone-600">
          Complete the application below. Your responses are submitted securely to the programme team.
        </p>
      </div>

      <iframe
        title={formName}
        src={embedUrl}
        className="min-h-[780px] w-full rounded-2xl border border-stone-200 bg-white sm:min-h-[900px]"
        referrerPolicy="strict-origin-when-cross-origin"
        loading="lazy"
      />
    </div>
  )
}
