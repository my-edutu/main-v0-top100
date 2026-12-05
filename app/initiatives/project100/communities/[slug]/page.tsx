import type { Metadata } from "next"
import { cache } from "react"
import Link from "next/link"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react"
import { initials } from "@/lib/avatars"
import Image from "@/components/safe-image"
import { project100CommunityName } from "@/lib/project100/impact/community-brand"
import { project100Path } from "@/lib/project100/impact/navigation"
import { project100CheckoutEnabled } from "@/lib/project100/impact/checkout-config"
import { isAndroidPlaySession } from "@/lib/play-distribution"
import { impactMoney } from "@/lib/project100/impact/types"
import { project100OutreachSource } from "@/lib/project100/outreach-photos"
import { memberPageSize, readPublicCommunity, readPublicMembers, readPublicUpdates, storyPageSize } from "@/lib/project100/impact/public-reports.server"
import { regionPhoto } from "../../region-photos"
import { ogMetadata } from "@/lib/og"
import { pageOg } from "@/lib/og-pages"
import briefs from "../../community-briefs.json"
import { fieldStories } from "../../field-stories"
import s from "./community.module.css"

const getCommunity = cache(readPublicCommunity)
const directory = "/initiatives/project100"
const dates = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Lagos" })
type Params = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const group = await getCommunity((await params).slug)
  if (!group) return { title: "Community unavailable", robots: { index: false } }
  const title = project100CommunityName(group) + " community | Project100 Scholarship"
  const card = pageOg(directory)
  return {
    title,
    ...ogMetadata({ ...card, title, hero: regionPhoto(group)?.src ?? card.hero }, {
      url: directory + "/communities/" + encodeURIComponent(group.slug),
    }),
  }
}

function pageNumber(value?: string | string[]) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 && number < 100000 ? number : 1
}

function Pagination({ section, current, pages, other }: { section: "members" | "stories"; current: number; pages: number; other: number }) {
  if (current === 1 && pages <= 1) return null
  function url(page: number) {
    const params = new URLSearchParams()
    if (page > 1) params.set(section, String(page))
    if (other > 1) params.set(section === "members" ? "stories" : "members", String(other))
    return "?" + params.toString() + "#" + section
  }
  return <nav aria-label={section + " pages"} className={s.pagination}>
    {current > 1 && <Link href={url(current > pages ? 1 : current - 1)}>Previous {section}</Link>}
    {current < pages && <Link href={url(current + 1)}>More {section} <ArrowRight size={16} /></Link>}
  </nav>
}

export default async function CommunityPage({ params, searchParams }: Params & {
  searchParams: Promise<{ members?: string | string[]; stories?: string | string[] }>
}) {
  const group = await getCommunity((await params).slug)
  if (!group) notFound()
  const name = project100CommunityName(group)
  const photo = regionPhoto(group)
  const search = await searchParams
  const peoplePage = pageNumber(search.members)
  const storiesPage = pageNumber(search.stories)
  const [people, stories, jar] = await Promise.all([
    readPublicMembers(group.id, peoplePage).catch(() => null),
    readPublicUpdates(group.id, storiesPage).catch(() => null),
    cookies(),
  ])
  const base = project100Path + "/groups/" + group.id
  const checkout = project100CheckoutEnabled() && !isAndroidPlaySession(jar)
  const location = group.state ?? group.country
  const brief = Object.hasOwn(briefs, location) ? briefs[location as keyof typeof briefs] : undefined
  const field = fieldStories.find(story => story.state === group.state)
  const memberCount = group.members[0]?.count ?? 0
  const count = group.stories[0]?.count ?? 0
  const showStats = memberCount > 0 || count > 0 || Boolean(group.goal)
  const showMembers = people === null || people.total > 0 || people.profiles.length > 0
  const showStories = Boolean(field || count > 0 || stories === null || stories.length > 0)
  const reportPath = directory + "/communities/" + encodeURIComponent(group.slug)
  const back = directory + (group.state ? "?region=states" : "") + "#reports"
  return <article className={s.page} id="overview">
    <div className={s.wrap}><Link className={s.back} href={back}><ArrowLeft size={16} /> All community reports</Link></div>
    <header className={s.hero}>
      <div className={s.wrap + " " + s.heroGrid}>
        <div><p className={s.kicker}>Project100 Scholarship · {group.state ? "Nigeria" : "Country community"}</p>
          <h1>{name}</h1>
          <p className={s.lead}>Follow the people and school outreach behind Project100 in {name}.</p>
          <nav className={s.jump} aria-label="On this page">
            {brief && <a href="#impact-plan">Proposed impact plan</a>}
            {showMembers && <a href="#members">Members</a>}
            {showStories && <a href="#stories">Impact stories</a>}
            <a href="#support">Support</a>
          </nav>
        </div>
        {photo && <figure className={s.heroPhoto}>
          <div><Image src={photo.src} alt={photo.caption} fill sizes="(max-width: 720px) 90vw, 48vw" preload /></div>
          <figcaption>{photo.caption}{photo.credit && <> · <a href={photo.credit.source}>{photo.credit.author}</a> · <a href={photo.credit.licenseUrl}>{photo.credit.license}</a> (cropped)</>}</figcaption>
        </figure>}
      </div>
    </header>
    <div className={s.wrap}>
      {brief && <section id="impact-plan" className={s.brief} aria-label="Proposed impact plan">
        <p>{brief.summary}</p>
      </section>}
      {showStats && <section className={s.block} aria-labelledby="figures"><h2 id="figures">Community in numbers</h2>
        <dl className={s.stats}>
          <div><dt>Community members</dt><dd>{memberCount}</dd></div>
          <div><dt>Published member updates</dt><dd>{count}</dd></div>
          {group.goal && <><div><dt>Children the community aims to support</dt><dd>{group.goal.children}</dd></div>
            <div><dt>Funding goal</dt><dd>{impactMoney(group.goal.target_minor, group.goal.currency)}</dd></div></>}
        </dl>
      </section>}
      {showMembers && <section className={s.block} id="members" aria-labelledby="people"><h2 id="people">Meet the members</h2>
        {people === null ? <p role="status">Member profiles couldn’t load. <a href={reportPath + "#members"}>Reload this report</a></p>
          : people.profiles.length ? <ul className={s.people}>{people.profiles.map((person, index) =>
            <li key={person.awardeeSlug ?? index}>
              <div className={s.portrait}>
                <span aria-hidden="true">{initials(person.full_name)}</span>
                {person.avatar_url && <Image src={person.avatar_url} alt="" fill sizes="(max-width: 650px) 44vw, (max-width: 1152px) 22vw, 260px" />}
                <h3>{person.full_name}</h3>
              </div>
              {person.headline && <p className={s.memberHeadline}>{person.headline}</p>}
              {(person.bio || person.awardeeSlug) && <div className={s.memberActions}>
                {person.bio && <details>
                  <summary>Read bio<span className="sr-only"> for {person.full_name}</span><ChevronDown size={15} aria-hidden="true" /></summary>
                  <p>{person.bio}</p>
                </details>}
                {person.awardeeSlug && <Link href={"/awardees/" + encodeURIComponent(person.awardeeSlug)}>
                  View profile<span className="sr-only"> of {person.full_name}</span><ArrowRight size={15} aria-hidden="true" />
                </Link>}
              </div>}
            </li>)}</ul> : <p>No profiles on this page.</p>}
        {people && <Pagination section="members" current={peoplePage} pages={Math.ceil(people.total / memberPageSize)} other={storiesPage} />}
      </section>}
      {showStories && <section className={s.block} id="stories" aria-labelledby="story-title"><h2 id="story-title">Impact stories</h2>
        {field && storiesPage === 1 && <article className={s.field}>
          <Image src={"/project100/outreach/" + field.photo + ".webp"} alt={field.alt} width={650} height={440} sizes="(max-width: 720px) 90vw, 38vw" />
          <div><p className={s.kicker}>{field.place}</p><h3>{field.title}</h3><p>{field.body}</p><a href={project100OutreachSource}>Project100 field reports <ArrowRight size={16} /></a></div>
        </article>}
        {stories === null ? <p role="status">Member updates couldn’t load. <a href={reportPath + "#stories"}>Reload this report</a></p>
          : stories.length ? <ol className={s.stories}>{stories.map(story => <li key={story.id}>
            {story.author && <strong>{story.author} · </strong>}<time dateTime={story.created_at}>{dates.format(new Date(story.created_at))}</time><p>{story.caption}</p>
            {story.image && <Image unoptimized src={story.image} alt="Photo shared with this community update" width={720} height={480} />}
          </li>)}</ol> : storiesPage > 1 && <p>No updates on this page.</p>}
        <Pagination section="stories" current={storiesPage} pages={Math.ceil(count / storyPageSize)} other={peoplePage} />
      </section>}
      <section id="support" className={s.support} aria-labelledby="support-title">
        <div className={s.supportCopy}>
          <h2 id="support-title">Support Project100 in {name}</h2>
          <p>Help the local team cover school fees, books, and uniforms.</p>
          <Link className={s.funding} href={base + (checkout ? "/give" : "/support")}>
            {checkout ? "Contribute with Bachs" : "View community funding"} <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <div className={s.memberLinks}>
            <Link href={base + "/forms"}>Post an update</Link>
            <Link href={base + "/plans"}>Member report</Link>
          </div>
        </div>
        <figure className={s.supportPhoto}>
          <Image src="/project100/outreach/17-delta.webp" alt="Pupils and volunteers gathered outside a school" fill sizes="(max-width: 720px) 90vw, 500px" />
          <figcaption>Project100 school visit · Delta, Nigeria</figcaption>
        </figure>
      </section>
    </div>
  </article>
}
