import { linkedProfileSlugs } from '@/lib/seo/profile-article-links'
import { createAdminClient } from '@/lib/supabase/server'
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock } from "lucide-react";

import BlogCover from "@/components/BlogCover";
import { getPostBySlug, getRelatedPosts } from "@/lib/posts/server";
import { ogMetadata } from "@/lib/og";
import { pageOg } from "@/lib/og-pages";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { SimpleBlogCard } from "../SimpleBlogCard";
import { talentDiscoveryEnabled } from "@/lib/talent/features";
import partnership from "@/app/components/PartnershipHeroSection.module.css";
import styles from "./paid-work.module.css";
import StructuredData from "@/components/StructuredData";

export const revalidate = 300;

// Seed posts carry a /placeholder.svg cover; a grey stock box is a poor
// share card, so fall back to the section hero instead.
const SECTION_HERO = pageOg("/blog").hero ?? "/og-home.png";

const shareImage = (coverImage: string | null): string =>
  coverImage && !coverImage.startsWith("/placeholder.svg") ? coverImage : SECTION_HERO;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return {
      title: "Story not found",
      description: "The requested story could not be located.",
      robots: { index: false },
    };
  }

  // Admins can set SEO overrides per post; fall back to the content itself.
  const title = post.metaTitle || post.title;
  const description = post.metaDescription || post.excerpt;
  const keywords = post.metaKeywords
    ? post.metaKeywords.split(",").map((keyword) => keyword.trim()).filter(Boolean)
    : [...post.tags, "Top100 Africa Future Leaders", "African youth leaders"];
  const canonical = `/blog/${post.slug}`;

  const card = {
    title: post.title,
    eyebrow: "Blog",
    subtitle: post.excerpt,
    hero: shareImage(post.coverImage),
  };
  return {
    title,
    description,
    keywords,
    authors: [{ name: post.author }],
    alternates: { canonical },
    ...ogMetadata(card, {
      url: canonical,
      type: "article",
      description,
      article: {
        publishedTime: post.createdAt,
        modifiedTime: post.updatedAt || post.createdAt,
        authors: [post.author],
        tags: post.tags,
      },
    }),
  };
}

async function getRelatedProfiles(authorId: string | null, slugs: string[]) {
  if (!authorId && !slugs.length) return []
  try {
    const db = createAdminClient()
    const publicProfiles = () => db.from('awardee_directory').select('slug, name').eq('is_public', true)
    const [author, linked] = await Promise.all([
      authorId ? publicProfiles().eq('profile_id', authorId) : null,
      slugs.length ? publicProfiles().in('slug', slugs) : null,
    ])
    return [...new Map([...(author?.data ?? []), ...(linked?.data ?? [])]
      .filter(person => person.slug)
      .map(person => [person.slug, person])).values()]
  } catch (error) {
    console.warn('[blog] Public profile links unavailable', error)
    return []
  }
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const paidWork = post.slug === "from-skills-to-paid-work";
  const [relatedPosts, relatedProfiles] = await Promise.all([
    getRelatedPosts(slug, 6),
    getRelatedProfiles(post.authorId, linkedProfileSlugs(post.contentHtml)),
  ])

  const plainText = post.contentHtml?.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() ?? "";
  const coverUrl = shareImage(post.coverImage);

  // BlogPosting Schema for SEO
  const blogPostingSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title,
    "image": coverUrl.startsWith("http") ? coverUrl : `${SITE_URL}${coverUrl}`,
    "datePublished": post.createdAt,
    "dateModified": post.updatedAt || post.createdAt,
    "description": post.metaDescription || post.excerpt,
    "keywords": post.tags.join(", "),
    "author": {
      "@type": "Organization",
      "name": post.author || SITE_NAME,
      "url": SITE_URL
    },
    "publisher": {
      "@type": "Organization",
      "name": SITE_NAME,
      "logo": {
        "@type": "ImageObject",
        "url": `${SITE_URL}/${encodeURIComponent("Top100 Africa Future leaders Logo .png")}`
      }
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `${SITE_URL}/blog/${post.slug}`
    },
    "wordCount": plainText ? plainText.split(" ").length : 0,
    "timeRequired": `PT${post.readTime}M`
  }

  return (
    <div className={paidWork ? "min-h-screen bg-white py-8 sm:py-14" : "min-h-screen bg-white py-16"}>
      <StructuredData data={blogPostingSchema} />
      <div className="container mx-auto max-w-5xl px-4">
        <Link
          href="/blog"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-zinc-500 transition-colors hover:text-orange-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to stories
        </Link>

        <article className={paidWork ? styles.article : "overflow-hidden rounded-3xl border border-zinc-200/80 bg-white"}>
          {/* Header section */}
          <div className={paidWork ? styles.intro : "p-8 md:p-10 pb-4"}>
            {paidWork && <p className={styles.label}>For employers and partners</p>}
            <h1 className="mb-3 text-balance text-3xl font-semibold tracking-tight text-zinc-950 md:text-4xl">
              {post.title}
            </h1>
            {paidWork && <p className={styles.deck}>A paid project, internship or first role can give an awardee the chance to put their skills to work. Here’s how your organisation can take part.</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-500">
              {post.createdAt && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  <time dateTime={post.createdAt}>
                    {new Date(post.createdAt).toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </time>
                </span>
              )}
              {post.readTime ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  {post.readTime} min read
                </span>
              ) : null}
            </div>
          </div>

          {/* Image section */}
          <div className={paidWork ? styles.cover : "relative h-80 w-full overflow-hidden md:h-96"}>
            <BlogCover
              imageUrl={post.coverImage}
              title={post.coverImageAlt ?? post.title}
              className="h-full w-full"
              priority
              variant="hero"
            />
          </div>

          {/* Content section */}
          <div className={paidWork ? styles.body : "space-y-6 p-8 md:p-10"}>
            <div
              className="prose prose-zinc max-w-none space-y-6 text-lg leading-relaxed text-zinc-700 prose-headings:tracking-tight prose-a:text-orange-700"
              dangerouslySetInnerHTML={{ __html: post.contentHtml }}
            />
          </div>
        </article>

        {paidWork && (
          <aside aria-labelledby="employer-invitation" className={`${partnership.card} mt-8`}>
            <div className={partnership.content}>
              <h2 id="employer-invitation" className={partnership.title}>Have a paid opportunity for an awardee?</h2>
              <p className={partnership.description}>Tell the Top100 team about the work, the skills you need and what it pays. We welcome paid internships, projects and graduate roles.</p>
              <div className={partnership.actions}>
                <a className={partnership.action} href={talentDiscoveryEnabled() ? "/for-organisations/request" : "mailto:partnership@top100afl.com?subject=Paid%20opportunity%20for%20a%20Top100%20awardee"}>
                  Share a paid opportunity <span><ArrowUpRight size={18} aria-hidden="true" /></span>
                </a>
              </div>
            </div>
          </aside>
        )}

        <nav aria-label="Explore Top100" className="mt-8 flex flex-wrap gap-4 text-sm font-medium text-orange-800">
          {relatedProfiles.map(person => (
            <Link key={person.slug} href={`/awardees/${encodeURIComponent(person.slug)}`} className="underline">
              {person.name}’s profile
            </Link>
          ))}
          <Link href="/awardees?year=all" className="underline">Awardee directory</Link>
          <Link href="/interviews" className="underline">Impact interviews</Link>
        </nav>

        {relatedPosts.length > 0 && (
          <section className="mt-10 space-y-3">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">Keep exploring</h2>
            <ul aria-label="Related stories" className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-2">
              {relatedPosts.map((related, index) => (
                <li key={related.id} className="w-[80%] max-w-80 shrink-0 snap-start">
                  <SimpleBlogCard post={related} index={index} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
