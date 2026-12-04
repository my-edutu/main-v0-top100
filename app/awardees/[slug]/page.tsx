import { Suspense } from 'react'
import { createAdminClient } from '@/lib/supabase/server'
import { validateSocialLinks, type SocialLink } from '@/lib/profile-contact'
import { readProfileCareer } from '@/lib/profile-career'
import Image from '@/components/safe-image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ExternalLink, Globe, Instagram, Linkedin, Mail, PenSquare, Twitter, Users2, Youtube } from 'lucide-react'
import type { Metadata } from 'next'

import { getPublishedInterviews } from '@/lib/interviews/queries'
import { getPublishedPosts } from '@/lib/posts/server'
import { articleLinksToProfile } from '@/lib/seo/profile-article-links'
import { getAwardees } from '@/lib/awardees'
import { normalizeAwardeeEntry } from '@/lib/awardees-shared'
import { fetchAwardeeBySlug } from '@/lib/dashboard/profile-service'
import { clampText, isAllowedHero, ogMetadata } from '@/lib/og'
import { resolveRemoteImageSource } from '@/lib/media/remote-image-source'
import { SITE_URL } from '@/lib/site'
import { buildProfileContent } from '@/lib/seo/profile-content'
import ProfileBiography from './ProfileBiography'
import { profileDescription, profileStructuredData } from '@/lib/seo/profile'
import type { Achievement, GalleryItem, SocialLinks } from '@/types/profile'
import LinkedInPostCard from './LinkedInPostCard'
import AwardeePostsList from './AwardeePostsList'
import StructuredData from '@/components/StructuredData'
import { TalentPortfolio } from '@/components/talent/portfolio'
import { getPublishedTalentProfile } from '@/lib/talent/public-query'
import AwardeePortrait from './AwardeePortrait'
import AwardeeMediaCarousel from './AwardeeMediaCarousel'
import BackToLeaders from './BackToLeaders'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const raw = await fetchAwardeeBySlug(slug)

  if (!raw || raw.is_public === false) {
    return {
      title: 'Awardee Not Found',
      description: 'This awardee profile is not available.',
      robots: { index: false, follow: false },
    }
  }

  const awardee = normalizeAwardeeEntry(raw)
  const content = buildProfileContent(awardee)
  const talent = await getPublishedTalentProfile(awardee.slug)
  const hero = [awardee.avatar_url, awardee.cover_image_url, raw.portfolio_cover_url]
    .flatMap(source => typeof source === 'string' ? [resolveRemoteImageSource(source.trim())] : [])
    .find(source => source && isAllowedHero(source))
  const excerpt = content.sections.find(section => section.heading === 'Leadership journey')?.paragraphs[0]
    || content.sections.find(section => !section.heading)?.paragraphs[0]
    || content.introduction
  const cohortLabel = content.recognition
  const title = talent?.headline ? `${awardee.name} | ${clampText(talent.headline, 65)}` : content.title
  const description = profileDescription(talent?.details.summary || content.description, content.introduction)

  const keywords = [
    awardee.name,
    ...(awardee.country ? [awardee.country, `${awardee.country} youth leader`] : []),
    ...(awardee.interests || []),
    'Top100 Africa Future Leaders',
    'African youth leader',
    'African innovation',
    cohortLabel
  ]

  // The portrait leads the card rather than sitting behind the text: a
  // headshot cropped to 1.91:1 loses the face, which is the whole subject.
  const card = {
    title: awardee.name,
    eyebrow: content.year ? `Top100 AFL ${content.year}` : 'Top100 AFL',
    subtitle: clampText(talent?.headline || excerpt, 140) || awardee.headline || awardee.tagline || cohortLabel,
    meta: [awardee.country, cohortLabel].filter(Boolean).join(' · '),
    hero,
    variant: 'profile' as const,
  }

  return {
    title,
    description,
    keywords,
    alternates: { canonical: `${SITE_URL}/awardees/${encodeURIComponent(awardee.slug)}` },
    ...ogMetadata(card, {
      url: `/awardees/${encodeURIComponent(awardee.slug)}`,
      type: 'profile',
      description: description.substring(0, 200),
    }),
  }
}

const socialIconMap: Partial<Record<keyof SocialLinks, React.ComponentType<{ className?: string }>>> = {
  website: Globe,
  linkedin: Linkedin,
  twitter: Twitter,
  instagram: Instagram,
  facebook: Globe,
  youtube: Youtube,
  medium: PenSquare,
  threads: Users2,
}

const fallbackSocialLabel: Record<string, string> = {
  website: 'Website',
  linkedin: 'LinkedIn',
  twitter: 'Twitter',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  medium: 'Medium',
  threads: 'Threads',
}

const hasGallery = (items?: GalleryItem[] | null) => Boolean(items && items.length > 0)
const hasAchievements = (items?: Achievement[] | null) => Boolean(items && items.length > 0)

function relatedLeaderScore(currentSlug: string, candidateSlug: string): number {
  let score = 0
  for (const character of `${currentSlug}:${candidateSlug}`) score = (score * 31 + character.charCodeAt(0)) >>> 0
  return score
}

async function ProfileStories({ awardee }: { awardee: ReturnType<typeof normalizeAwardeeEntry> }) {
  const [interviews, articles] = await Promise.all([
    getPublishedInterviews(awardee.awardee_id),
    getPublishedPosts(),
  ])
  const stories = [
    ...interviews.map(interview => ({ href: `/interviews/${encodeURIComponent(interview.slug)}`, title: interview.title, label: 'Interview' })),
    ...articles.filter(post => articleLinksToProfile(post, awardee))
      .map(post => ({ href: `/blog/${encodeURIComponent(post.slug)}`, title: post.title, label: 'Article' })),
  ]
  if (!stories.length) return null
  return (
    <section className="border-t border-stone-200 py-8" aria-labelledby="profile-stories">
      <h2 id="profile-stories" className="text-xl font-semibold">Interviews and articles</h2>
      <ul className="mt-4 space-y-3">
        {stories.map(story => (
          <li key={story.href}>
            <span className="mr-3 text-sm text-stone-600">{story.label}</span>
            <Link href={story.href} className="font-medium text-orange-800 underline">{story.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

async function RelatedLeaders({ slug }: { slug: string }) {
  const relatedAwardees = (await getAwardees())
    .filter((entry) => entry.slug !== slug && entry.is_public === true)
    .sort((a, b) => relatedLeaderScore(slug, a.slug) - relatedLeaderScore(slug, b.slug) || a.slug.localeCompare(b.slug))
    .slice(0, 4)
  if (!relatedAwardees.length) return null
  return (
    <section className="border-t border-stone-200 py-8">
      <h2 className="mb-5 text-xl font-semibold tracking-tight text-[#171412]">More future leaders</h2>
      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0">
        {relatedAwardees.map((other) => (
          <Link
            key={other.slug}
            href={`/awardees/${other.slug}`}
            className="group w-28 flex-shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A94412] sm:w-auto"
          >
            <div className="relative mb-2 aspect-square overflow-hidden rounded-lg bg-stone-100">
              <AwardeePortrait name={other.name} sources={[other.avatar_url, other.cover_image_url]} size={60} priority={false} />
            </div>
            <h3 className="line-clamp-2 text-xs font-medium leading-4 text-[#25211D] transition-colors group-hover:text-[#A94412] sm:text-sm">
              {other.name}
            </h3>
          </Link>
        ))}
      </div>
    </section>
  )
}

export default async function AwardeeDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const raw = await fetchAwardeeBySlug(slug)

  if (!raw || raw.is_public === false) {
    notFound()
  }

  const awardee = normalizeAwardeeEntry(raw)
  const content = buildProfileContent(awardee)
  const portfolioCoverUrl = typeof raw.portfolio_cover_url === 'string' ? raw.portfolio_cover_url : null
  // The first background detail may come from a legacy course field.
  const firstDetail = content.details[0]
  const background = firstDetail?.source === 'field_of_study' || firstDetail?.source === 'current_school' ? firstDetail : null
  const profileFacts = background ? content.details.slice(1) : content.details

  if (!awardee.slug) {
    notFound()
  }

  const contactDb = createAdminClient()
  const [{ data: linkedAwardee, error: linkedAwardeeError }, talent] = await Promise.all([
    contactDb.from('awardees').select('profile_id').eq('slug', slug).maybeSingle(),
    getPublishedTalentProfile(awardee.slug),
  ])
  if (linkedAwardeeError) throw new Error('Could not verify profile contact consent', { cause: linkedAwardeeError })
  const [contactResult, careerResult] = linkedAwardee?.profile_id
    ? await Promise.all([
      contactDb.from('profiles').select('email,notification_prefs').eq('id', linkedAwardee.profile_id).maybeSingle(),
      contactDb.from('member_profile_careers').select('details').eq('profile_id', linkedAwardee.profile_id).maybeSingle(),
    ])
    : [{ data: null, error: null }, { data: null, error: null }]
  const { data: contactProfile, error: contactProfileError } = contactResult
  if (contactProfileError) throw new Error('Could not verify profile contact consent', { cause: contactProfileError })
  const contactPrefs = contactProfile?.notification_prefs ?? {}
  const career = readProfileCareer(careerResult.data?.details)
  const memberLinks = contactPrefs.socialLinksConsent === true && !validateSocialLinks(contactPrefs.socialLinks)
    ? Object.fromEntries((contactPrefs.socialLinks as SocialLink[]).map(link => [link.platform, link.url])) : {}
  const contactEmail = contactPrefs.emailVisible === true && contactPrefs.contactEmailConsent === true ? contactProfile?.email : null
  const socialEntries = Object.entries(linkedAwardee?.profile_id ? memberLinks : (awardee.social_links ?? {}))
    .filter(([, value]) => Boolean(value)) as Array<[keyof SocialLinks, string]>

  const achievements = (awardee.achievements ?? []) as Achievement[]
  const gallery = (awardee.gallery ?? []) as GalleryItem[]
  const spotlightLabel = content.recognition
  const heroSubtitle = talent?.details.headline || content.headline || awardee.tagline?.trim() || null

  const personSchema = profileStructuredData(awardee, socialEntries.map(([, url]) => url), talent?.details)

  return (
    <div className="min-h-screen bg-white">
      <StructuredData data={personSchema} />

      <article className="mx-auto max-w-5xl px-5 sm:px-8 lg:px-10">
        <nav className="py-4 sm:py-6">
          <BackToLeaders year={content.year ? Number(content.year) : undefined} />
          {talent && <a href="#talent-portfolio" className="ml-4 inline-flex min-h-11 items-center text-sm font-semibold text-orange-800 underline underline-offset-4">View skills and selected work</a>}
        </nav>

        <header className="border-b border-stone-200 pb-8 pt-2 sm:pb-10 sm:pt-4">
          <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] sm:gap-8 lg:gap-10">
            <AwardeeMediaCarousel name={awardee.name} portraitSources={[awardee.avatar_url, awardee.cover_image_url]} coverUrl={portfolioCoverUrl} />

            <div className="min-w-0 text-center sm:text-left">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A94412]">{spotlightLabel}</p>
              <h1 className="mt-2 break-words text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-[#171412]">
                {awardee.name}
              </h1>
              {heroSubtitle && (
                <p className="mx-auto mt-3 max-w-xl text-base leading-6 text-stone-600 sm:mx-0 sm:text-lg sm:leading-7">
                  {heroSubtitle}
                </p>
              )}
              {career?.isPublic && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 text-sm text-stone-700 sm:justify-start">
                  <p className="min-w-0 break-words">
                    {career.role ? `${career.role} at ` : career.type === 'startup' ? 'Building ' : 'Working at '}
                    <span className="font-medium text-stone-900">{career.name}</span>
                  </p>
                  {career.linkedinUrl && (
                    <a href={career.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={`${career.name} on LinkedIn`} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-stone-200 text-[#0a66c2] hover:border-[#0a66c2] focus-visible:outline focus-visible:outline-2">
                      <Linkedin className="size-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-stone-600 sm:justify-start">
                {awardee.country ? <span>{awardee.country}</span> : null}
                {awardee.country && content.year ? <span aria-hidden="true" className="text-stone-400">·</span> : null}
                {content.year ? <span>Class of {content.year}</span> : null}
              </div>
            </div>
          </div>
          {(contactEmail || socialEntries.length > 0) && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:ml-[208px] sm:justify-start lg:ml-[248px]">
              {contactEmail ? <a href={`mailto:${contactEmail}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#C62828] bg-[#C62828] px-4 text-sm font-medium text-[#fff] transition-colors hover:bg-[#A91F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A94412]"><Mail className="h-4 w-4" aria-hidden="true" />Email me</a> : null}
              {socialEntries.map(([key, value]) => {
                const Icon = socialIconMap[key] ?? Globe
                const label = fallbackSocialLabel[key] ?? key
                const color = key === 'linkedin'
                  ? 'border-[#0A66C2] bg-[#0A66C2] text-[#fff] hover:bg-[#084F96]'
                  : key === 'instagram'
                    ? 'border-[#B33383] text-[#fff] hover:brightness-110'
                    : 'border-stone-300 bg-white text-stone-600 hover:border-[#E9A879] hover:bg-[#FFF7EF] hover:text-[#A94412]'
                return <Link key={key} href={value} target="_blank" rel="noopener noreferrer" aria-label={`${awardee.name} on ${label}`} title={label} style={key === 'instagram' ? { backgroundImage: 'linear-gradient(135deg, #833AB4, #C13584 55%, #E1306C)' } : undefined} className={`inline-flex size-11 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A94412] ${color}`}><Icon className="h-5 w-5" aria-hidden="true" /></Link>
              })}
            </div>
          )}
        </header>

        {talent && <TalentPortfolio profile={talent} />}

        {content.details.length > 0 && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-stone-200 bg-stone-50 sm:mt-8" aria-labelledby="profile-background">
            <h2 id="profile-background" className="px-4 pb-3 pt-4 text-lg font-semibold tracking-tight text-[#171412] sm:px-6 sm:pt-5">Profile details</h2>
            {background && (
              <dl className="border-y border-amber-100 bg-[#fff5e3] px-4 py-3.5 sm:px-6 sm:py-4">
                <dt className="text-sm font-semibold text-orange-900">{background.source === 'field_of_study' ? 'Field of study' : 'Background'}</dt>
                <dd className="mt-1 break-words text-base font-medium leading-snug text-[#25211D] sm:text-lg">{background.value}</dd>
              </dl>
            )}
            {profileFacts.length > 0 && (
              <dl className="grid grid-cols-1 gap-x-4 gap-y-3.5 px-4 py-4 min-[360px]:grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] sm:gap-x-6 sm:px-6">
                {profileFacts.map(detail => (
                  <div key={detail.source} className="min-w-0">
                    <dt className="text-sm font-medium text-stone-600">{detail.label}</dt>
                    <dd className="mt-0.5 break-words text-base font-semibold leading-snug text-[#25211D]">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        <div className="max-w-3xl py-8 empty:py-3 sm:py-12 sm:empty:py-4">
          {(content.sections.length > 0 || content.details.length === 0) && <ProfileBiography name={awardee.name} content={content} />}

          {/* Featured LinkedIn Post */}
          {awardee.linkedin_post_url && (
            <LinkedInPostCard
              postUrl={awardee.linkedin_post_url}
              name={awardee.name}
            />
          )}

          {awardee.interests && awardee.interests.length > 0 && (
            <section className="mb-10 border-t border-stone-200 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-[#171412]">Areas of focus</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {awardee.interests.map((interest) => (
                  <span
                    key={interest}
                    className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm text-stone-700"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </section>
          )}

          {hasAchievements(achievements) && (
            <section className="mb-10 border-t border-stone-200 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-[#171412]">Recognition and achievements</h2>
              <div className="mt-5 space-y-6">
                {achievements.map((achievement, index) => (
                  <div
                    key={achievement.id ?? `${achievement.title}-${index}`}
                    className="border-l-2 border-[#E9A879] pl-4"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-[#25211D]">
                        {achievement.title}
                      </h3>
                      {achievement.organization && (
                        <p className="mt-1 text-sm text-stone-600">{achievement.organization}</p>
                      )}
                      {achievement.description && (
                        <p className="mt-2 text-sm leading-6 text-stone-700">{achievement.description}</p>
                      )}
                      {achievement.link && (
                        <Link
                          href={achievement.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[#A94412] hover:underline"
                        >
                          Learn more
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                      {achievement.recognition_date && <p className="mt-2 text-xs text-stone-500">{achievement.recognition_date}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {hasGallery(gallery) && (
            <section className="mb-10 border-t border-stone-200 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-[#171412]">Photos</h2>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {gallery.map((item, index) => (
                  <figure
                    key={item.id ?? `${item.url}-${index}`}
                    className="overflow-hidden rounded-xl bg-stone-100"
                  >
                    <div className="relative aspect-square overflow-hidden">
                      <Image
                        src={item.url}
                        alt={item.caption ?? awardee.name}
                        fill
                        sizes="(max-width: 768px) 50vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                    {item.caption && (
                      <figcaption className="px-3 py-2 text-xs text-stone-600">
                        {item.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}

          {awardee.youtube_video_url && (
            <section className="mb-10 border-t border-stone-200 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-[#171412]">Featured video</h2>
              <div className="mt-5 aspect-video overflow-hidden rounded-xl bg-stone-900">
                <iframe
                  src={`https://www.youtube.com/embed/${awardee.youtube_video_url}`}
                  title="Featured Interview"
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                ></iframe>
              </div>
            </section>
          )}

          {awardee.mentor && (
            <section className="border-t border-stone-200 pt-8">
              <h2 className="text-xl font-semibold tracking-tight text-[#171412]">Mentor</h2>
              <p className="mt-3 text-base text-stone-700">{awardee.mentor}</p>
            </section>
          )}
        </div>

        <Suspense fallback={null}><ProfileStories awardee={awardee} /></Suspense>

        <nav aria-label="Explore Top100" className="flex flex-wrap gap-4 border-t border-stone-200 py-6 text-sm font-medium text-orange-800">
          <Link href="/awardees?year=all" className="underline">Awardee directory</Link>
          <Link href="/interviews" className="underline">Impact interviews</Link>
          <Link href="/blog" className="underline">Articles and stories</Link>
        </nav>

        {/* Posts written by this awardee. Renders nothing when they have none. */}
        <Suspense fallback={null}><AwardeePostsList slug={slug} /></Suspense>

        <Suspense fallback={null}><RelatedLeaders slug={slug} /></Suspense>
      </article>
    </div>
  )
}
