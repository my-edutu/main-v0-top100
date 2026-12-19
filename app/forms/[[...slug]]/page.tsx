import type { Metadata } from 'next'
import Link from 'next/link'
import Image from '@/components/safe-image'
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

function surveyImage(survey: FormbricksSurvey): string {
  return surveySlug(survey.name).includes('project100')
    ? '/project100-school-community.webp'
    : '/impact-hero-poster.webp'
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
  return <article key={survey.id} className="grid overflow-hidden rounded-2xl bg-[#e8f5f3] md:grid-cols-[1fr_0.94fr]">
    <div className="flex flex-col items-start justify-center p-6 sm:p-8 lg:p-10">
      <span className="mb-4 block h-1 w-24 rounded-full bg-orange-500" aria-hidden="true" />
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-orange-800">Programme application</p>
      <h3 className="mt-2 text-2xl font-semibold leading-tight tracking-tight text-stone-950 sm:text-3xl">{survey.name}</h3>
      <p className="mt-3 max-w-xl text-sm leading-6 text-stone-700">Applications are open. Submit your details through the secure application form.</p>
      <Link href={href} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-md bg-orange-500 px-5 text-sm font-semibold text-stone-950 transition-colors hover:bg-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-800">Open application</Link>
    </div>
    <div className="relative min-h-56 md:min-h-[19rem]">
      <Image src={surveyImage(survey)} alt="" fill sizes="(max-width: 768px) 100vw, 45vw" className="object-cover" />
    </div>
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

    return <main className="mx-auto max-w-7xl space-y-12 px-4 py-6 sm:px-8 sm:py-10">
      <header className="forms-portal-hero grid overflow-hidden rounded-[28px] bg-[#0d302e] text-white md:min-h-[27rem] md:grid-cols-[1fr_0.95fr]">
        <div className="flex flex-col items-start justify-center px-6 py-9 sm:px-10 sm:py-12 lg:px-14">
          <p className="text-xs font-semibold uppercase tracking-[.19em] text-orange-300">Top100 Africa Future Leaders</p>
          <span className="my-4 block h-1 w-24 rounded-full bg-orange-500" aria-hidden="true" />
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.04] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">Open opportunities.<br />Your next move starts here.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/80">Find scholarships, programmes and applications selected for Africa’s next generation of leaders.</p>
          <Link href="#applications" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-md bg-orange-500 px-5 text-sm font-semibold text-stone-950 transition-colors hover:bg-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Explore open applications</Link>
        </div>
        <div className="relative min-h-64 overflow-hidden sm:min-h-80 md:min-h-0">
          <Image src="/project100-school-community.webp" alt="" fill sizes="(max-width: 768px) 100vw, 45vw" className="object-cover object-center" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d302e]/35 via-transparent to-transparent md:bg-gradient-to-r md:from-[#0d302e]/30 md:via-transparent md:to-transparent" />
          <div className="absolute bottom-5 right-5 h-24 w-36 overflow-hidden rounded-md border-4 border-orange-400 shadow-xl sm:bottom-8 sm:right-8 sm:h-32 sm:w-48 md:bottom-10 md:right-10">
            <Image src="/project100/outreach/10-bayelsa.webp" alt="" fill sizes="192px" className="object-cover" />
          </div>
        </div>
      </header>

      <section id="applications" aria-labelledby="published-forms-heading" className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-orange-800">Apply now</p>
          <h2 id="published-forms-heading" className="mt-2 text-3xl font-semibold tracking-tight text-stone-950">Published application forms</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">Explore programmes currently accepting applications and open the form when you are ready.</p>
        </div>
        {cards.length ? <div className="grid max-w-5xl gap-5">{cards.map(({ survey, href }) => applicationCard(survey, href))}</div>
          : <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm leading-6 text-stone-600">There are no application forms open right now. Published forms will appear here.</p>}
      </section>

      {talentDiscoveryEnabled() && <section aria-labelledby="opportunities-heading" className="space-y-4">
        <h2 id="opportunities-heading" className="text-2xl font-semibold text-stone-950">Open opportunities</h2>
        <TalentOpportunities showHero={false} />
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
