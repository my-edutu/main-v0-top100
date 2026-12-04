import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import { impactSeriesRecordings } from '@/lib/interviews/impact-series'
import VideoFacade from './_components/VideoFacade'

import { getPublishedInterviews } from '@/lib/interviews/queries'
import { pickFeatured, toCardView } from '@/lib/interviews/mappers'
import { SITE_URL } from '@/lib/site'

import EligibilityBands from './_components/EligibilityBands'
import FeaturedInterview from './_components/FeaturedInterview'
import InterviewCard from './_components/InterviewCard'
import InterviewGrid from './_components/InterviewGrid'
import InterviewsFaq from './_components/InterviewsFaq'
import InterviewsHero from './_components/InterviewsHero'

export const revalidate = 300

import { ogMetadata } from '@/lib/og'
import { pageOg } from '@/lib/og-pages'

export const metadata: Metadata = {
  title: 'Impact Interviews | Top100 Africa Future Leaders',
  description:
    'Top100 awardees on the work they are doing, the setbacks that shaped it, and the Africa they are building. Watch the series and apply to be interviewed.',
  alternates: { canonical: `${SITE_URL}/interviews` },
  ...ogMetadata(pageOg('/interviews'), { url: '/interviews' }),
}

export default async function InterviewsPage() {
  // Prefill deliberately does NOT happen here. Reading auth cookies in this
  // server component opts the whole route out of static generation, and most
  // visitors to a public page are anonymous. ApplyForm fetches it client-side.
  const rows = await getPublishedInterviews()

  const featuredRow = pickFeatured(rows)
  const featured = featuredRow ? toCardView(featuredRow) : null
  const cards = rows.map(toCardView)
  const upNext = cards.filter((card) => card.id !== featured?.id).slice(0, 3)

  const publishedVideoIds = new Set(cards.map(card => card.videoId))
  const recordings = impactSeriesRecordings.filter(recording => !publishedVideoIds.has(recording.id))
  const firstVideo = cards.find(card => card.format === 'video' && card.videoId)
  const watchHref = featured?.videoId ? '#watch' : recordings.length ? '#recordings' : firstVideo ? `/interviews/${firstVideo.slug}` : null

  return (
    <main className="bg-white">
      <div className="container space-y-20 py-10 sm:py-14">
        <InterviewsHero watchHref={watchHref} />

        {featured ? (
          <div className="space-y-12">
            <FeaturedInterview interview={featured} />

            {upNext.length > 0 ? (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                  Up next
                </h2>
                <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {upNext.map((interview) => (
                    <InterviewCard key={interview.id} interview={interview} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {recordings.length > 0 && (
          <section id="recordings" aria-labelledby="recordings-title" className="scroll-mt-24">
            <h2 id="recordings-title" className="text-3xl font-semibold tracking-tight text-slate-900">Recorded interviews</h2>
            <div className="mt-6 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
              {recordings.map(recording => (
                <article key={recording.id}>
                  <VideoFacade videoId={recording.id} title={recording.title} thumbnailUrl={recording.image} />
                  <p className="mt-4 text-sm font-semibold text-orange-800">{recording.author}</p>
                  <h3 className="mt-1 text-xl font-semibold leading-tight text-slate-900">{recording.title}</h3>
                  <a className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
                    href={recording.href} aria-label={`Watch ${recording.title} on YouTube`}>
                    Watch on YouTube <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}

        {cards.length > 0 && (
          <section>
            <h2 className="mb-8 text-2xl font-bold text-slate-900">Published interviews</h2>
            <InterviewGrid interviews={cards} />
          </section>
        )}

        <nav aria-label="Explore Top100" className="flex flex-wrap gap-4 text-sm font-medium text-orange-800">
          <Link href="/awardees?year=all" className="underline">Awardee directory</Link>
          <Link href="/blog" className="underline">Articles and stories</Link>
        </nav>

        <EligibilityBands />

        <div className="mx-auto max-w-3xl">
          <InterviewsFaq />
        </div>
      </div>
    </main>
  )
}
