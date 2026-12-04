import type { MetadataRoute } from 'next'
import { unstable_cache } from 'next/cache'
import { connection } from 'next/server'
import { createClient } from '@supabase/supabase-js'

import { getPublishedPosts } from '@/lib/posts/server'
import { getPublishedSlugs } from '@/lib/interviews/queries'
import { SITE_URL } from '@/lib/site'
import { talentDiscoveryEnabled } from '@/lib/talent/features'
import { publicProfileSitemap } from '@/lib/seo/profile-sitemap'

const getSitemap = unstable_cache(async (): Promise<MetadataRoute.Sitemap> => {
  const baseUrl = SITE_URL

  // The sitemap reads public data without a visitor session.
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  // Static routes with priority
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/awardees`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/interviews`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/reports/back-in-class`,
      lastModified: new Date('2026-11-26'),
      changeFrequency: 'yearly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/reports/beyond-recognition`,
      lastModified: new Date('2026-11-25'),
      changeFrequency: 'yearly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/reports/opportunity-2027`,
      lastModified: new Date('2026-11-25'),
      changeFrequency: 'yearly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/blog`,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/events`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/faq`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/careers`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/what-we-do`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/initiatives`,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/initiatives/project100`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/initiatives/talk100-live`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/initiatives/summit`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/initiatives/opportunities`,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/get-started`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    { url: `${baseUrl}/signup` },
    { url: `${baseUrl}/apply` },
    { url: `${baseUrl}/impacts` },
    { url: `${baseUrl}/impacts/empowher` },
    { url: `${baseUrl}/hall-of-fame` },
    { url: `${baseUrl}/initiatives/project100/scholarship` },
    { url: `${baseUrl}/magazine/afl2024` },
    // /apply/awardee is intentionally absent: it now redirects to the awardee
    // Google Form, and search engines drop redirecting URLs listed in a sitemap.
    // /get-started and /apply are the indexable awardee entry points.
    {
      url: `${baseUrl}/apply/ambassador`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/partnership`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/waitlist`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/apply/volunteer`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/magazine`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/magazine/afl2025`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/join`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/legal`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/terms`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/privacy`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/legal/cookies`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  if (talentDiscoveryEnabled()) {
    staticRoutes.push(
      { url: `${baseUrl}/for-organisations` },
      { url: `${baseUrl}/for-organisations/request` },
    )
  }

  // Use stable pages to avoid PostgREST's per-response row limit.
  const awardeeRoutes = await publicProfileSitemap((from, to) => supabase
    .from('awardee_directory')
    .select('slug, updated_at')
    .eq('is_public', true)
    .order('slug', { ascending: true })
    .order('awardee_id', { ascending: true })
    .range(from, to))

  // getPublishedPosts merges Supabase posts with the static seed posts in
  // content/data — querying Supabase directly here used to leave the static
  // posts out of the sitemap entirely.
  const posts = await getPublishedPosts()

  const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.updatedAt || post.createdAt),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  const interviewSlugs = await getPublishedSlugs()

  const interviewRoutes: MetadataRoute.Sitemap = interviewSlugs.map((interview) => ({
    url: `${baseUrl}/interviews/${interview.slug}`,
    lastModified: interview.published_at ? new Date(interview.published_at) : undefined,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  return [...staticRoutes, ...awardeeRoutes, ...blogRoutes, ...interviewRoutes]
}, ['public-sitemap'], { revalidate: 3600 })

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // CI can compile the route without production database credentials.
  await connection()
  return getSitemap()
}
