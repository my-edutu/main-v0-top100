import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TalentOpportunities } from '@/components/talent/opportunities'
import { talentDiscoveryEnabled } from '@/lib/talent/features'

const FORMS_ORIGIN = 'https://forms.top100afl.com'
const PROJECT100_INFO_URL = 'https://top100afl.com/initiatives/project100'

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

export async function generateMetadata({ params }: FormsPageProps): Promise<Metadata> {
  const { slug = [] } = await params
  if (slug.length === 0) {
    return {
      title: 'Open Opportunities',
      description: 'Explore open opportunities shared with the Top100 network.',
      alternates: { canonical: FORMS_ORIGIN },
    }
  }

  if (slug.length === 1 && slug[0] === 'project100') {
    return {
      title: 'Project100 Application',
      description: 'Apply to Project100 through Top100 Africa Future Leaders.',
      alternates: { canonical: `${FORMS_ORIGIN}/project100` },
      robots: { index: false, follow: false },
    }
  }

  return { title: 'Form not found', robots: { index: false, follow: false } }
}

export default async function FormsPortalPage({ params }: FormsPageProps) {
  const { slug = [] } = await params

  if (slug.length === 0) {
    const project100Url = project100EmbedUrl()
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
        {project100Url ? <article className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">Programme application</p>
          <h3 className="mt-3 text-xl font-semibold text-stone-950">Project100 application</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">Apply to the Project100 programme through Top100 Africa Future Leaders.</p>
          <Link href="/project100" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-stone-950 px-4 text-sm font-medium text-white hover:bg-stone-800">Open application</Link>
        </article> : <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-sm leading-6 text-stone-600">There are no application forms open right now. Published forms will appear here.</p>}
      </section>

      {talentDiscoveryEnabled() && <section aria-labelledby="opportunities-heading" className="space-y-4">
        <h2 id="opportunities-heading" className="text-2xl font-semibold text-stone-950">Open opportunities</h2>
        <TalentOpportunities />
      </section>}
    </main>
  }

  if (slug.length !== 1 || slug[0] !== 'project100') notFound()

  const embedUrl = project100EmbedUrl()

  return (
    <div className="mx-auto min-h-[70vh] max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 sm:mb-8">
        <Link href="/" className="text-sm font-medium text-orange-800 underline-offset-4 hover:underline">
          All opportunities
        </Link>
        <p className="mt-6 text-xs font-semibold uppercase tracking-[.16em] text-orange-800">Top100 Africa Future Leaders</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl">Project100 application</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-stone-600">
          Complete the application below. Your responses are submitted to the configured Project100 form provider.
        </p>
      </div>

      {embedUrl ? (
        <iframe
          title="Project100 application form"
          src={embedUrl}
          className="min-h-[780px] w-full rounded-2xl border border-stone-200 bg-white sm:min-h-[900px]"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-7" aria-labelledby="form-unavailable-title">
          <h2 id="form-unavailable-title" className="text-lg font-semibold text-stone-950">The application form is being prepared</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-700">
            The Project100 application form is not available here yet. You can read about the programme while it is being set up.
          </p>
          <a
            href={PROJECT100_INFO_URL}
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-stone-950 px-4 text-sm font-medium text-white hover:bg-stone-800"
          >
            Read about Project100
          </a>
        </section>
      )}
    </div>
  )
}
