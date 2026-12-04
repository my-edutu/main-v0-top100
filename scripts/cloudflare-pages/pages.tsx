import React, { type ReactNode } from 'react'
import { fieldStories } from '../../app/initiatives/project100/field-stories'
import { applicationEntryCards } from '../../lib/applications'
import { faqGroups } from '../../lib/faq/directory'
import { magazineEditions } from '../../lib/magazines'
import type { SiteImage, SiteImages } from './images'

export const appOrigin = 'https://top100afl.com'
export const siteName = 'Top100 Africa Future Leaders'
const partnerEmail = 'mailto:partnership@top100afl.com'

export type PublicPage = {
  path: string
  title: string
  description: string
  content: (images: SiteImages) => ReactNode
  schemaType?: string
}

export function siteLink(href: string) {
  if (!href.startsWith('/')) return href
  const url = new URL(href, appOrigin)
  return publishedPaths.has(url.pathname) ? href : url.href
}

function Photo({ image, lead = false, cover = false }: { image: SiteImage; lead?: boolean; cover?: boolean }) {
  const sizes = lead ? '(max-width: 760px) 100vw, (max-width: 1200px) 52vw, 610px'
    : cover ? '(max-width: 540px) 38vw, 210px' : '(max-width: 680px) 94vw, (max-width: 1000px) 45vw, 390px'
  return <img src={image.src} srcSet={image.srcSet} sizes={sizes} alt={image.alt} width={image.width} height={image.height}
    loading={lead ? 'eager' : 'lazy'} fetchPriority={lead ? 'high' : undefined} decoding="async" />
}

export function Action({ href, children, plain = false }: { href: string; children: ReactNode; plain?: boolean }) {
  return <a className={plain ? 'text-action' : 'button'} href={siteLink(href)}>{children}<span aria-hidden="true">↗</span></a>
}

function Intro({ title, text, image, caption, children }: {
  title: string; text: string; image?: SiteImage; caption?: string; children?: ReactNode
}) {
  return <header className={image ? 'intro split' : 'intro compact'}>
    <div className="intro-copy"><h1>{title}</h1><p className="lead">{text}</p>{children}</div>
    {image && <figure className="lead-photo"><Photo image={image} lead />{caption && <figcaption>{caption}</figcaption>}</figure>}
  </header>
}

type Resource = { title: string; body: string; href: string; label: string }

function Resources({ title, items }: { title: string; items: Resource[] }) {
  return <section className="section"><h2>{title}</h2><div className="resources">{items.map(item =>
    <article key={item.href}><h3>{item.title}</h3><p>{item.body}</p><Action plain href={item.href}>{item.label}</Action></article>
  )}</div></section>
}

const programs: Resource[] = [
  { title: 'Project100 Scholarship', body: 'Local teams work with schools and families to cover fees, exercise books and supplies that help children return to class.', href: '/initiatives/project100', label: 'Explore Project100' },
  { title: 'Africa Future Leaders Summit', body: 'Students, graduates and practitioners meet to share how they built a career, organised a community project or found a fellowship.', href: '/initiatives/summit', label: 'Explore the summit' },
  { title: 'Opportunities Hub', body: 'Find scholarship, internship, grant and fellowship listings. Each opportunity links to its application details.', href: '/initiatives/opportunities', label: 'Browse opportunities' },
]

const reports: Resource[] = [
  { title: 'Back in Class', body: 'School visits in Bayelsa and Delta show what a term of fees or a set of exercise books can mean for a pupil.', href: '/reports/back-in-class', label: 'Read the field report' },
  { title: 'Beyond Recognition', body: 'Follow awardees into mentorship, education and work, including collaborations that began in the Top100 network.', href: '/reports/beyond-recognition', label: 'Read the impact report' },
  { title: 'Opportunity 2027', body: 'Explore the network’s priorities for connecting young African leaders with opportunities in the year ahead.', href: '/reports/opportunity-2027', label: 'Read the outlook' },
]

export const pages: PublicPage[] = [
  {
    path: '/', title: 'Top100 Africa Future Leaders | Awards, Programs and Stories',
    description: 'Meet young African leaders, explore the Project100 Scholarship and discover how to apply for recognition or claim an existing Top100 awardee profile.',
    content: images => <>
      <Intro title="Africa Future Leaders" text="Meet the students, graduates and young professionals bringing change to communities across Africa. Follow their work, and find your place in the network."
        image={images.award} caption="An Africa Future Leaders award presentation.">
        <div className="actions"><Action href="/awardees">Meet the awardees</Action><Action plain href="/get-started">Get involved</Action></div>
      </Intro>
      <section className="section"><div className="section-heading"><h2>From the network</h2><Action plain href="/what-we-do">Our work</Action></div>
        <div className="features">{[
          { href: '/initiatives/project100', image: images['19-delta'], title: 'Back to school with Project100', text: 'See how volunteers in Delta and Bayelsa help families pay for a school term and stock a classroom.' },
          { href: '/magazine', image: images.conversation, title: 'The Africa Future Leaders Magazine', text: 'Read the cohort editions and meet the people behind the awards.' },
          { href: '/signup', image: images.workshop, title: 'Claim your awardee profile', text: 'Already selected? Find your awardee record and connect it to your account.' },
        ].map(story => <article key={story.href}><a className="feature-link" href={story.href}><div className="feature-photo"><Photo image={story.image} /></div><h3>{story.title}<span aria-hidden="true">↗</span></h3></a><p>{story.text}</p></article>)}</div>
      </section>
    </>,
  },
  {
    path: '/signup', title: 'Awardee Signup and Profile Claim',
    description: 'Find your Top100 awardee record by name. Use your registered email or an active invite code to claim your Africa Future Leaders profile.',
    content: images => <>
      <Intro title="Claim your awardee profile" text="If you’ve been selected as an Africa Future Leader, start with the name on your awardee record."
        image={images.award} caption="Africa Future Leaders awardees can claim their existing records.">
        <form className="claim-form" action={appOrigin + '/signup'} method="get">
          <label htmlFor="awardee-name">Name on your awardee record</label>
          <input id="awardee-name" name="q" autoComplete="name" type="search" minLength={2} maxLength={80} required />
          <button type="submit" className="button">Find my record <span aria-hidden="true">→</span></button>
          <p className="field-help">You’ll confirm your email on top100afl.com.</p>
        </form>
        <p className="inline-links"><a href={appOrigin + '/login'}>Sign in to an existing account</a></p>
      </Intro>
      <section className="section"><h2>How to claim your profile</h2><ol className="steps">
        <li><h3>Choose your record</h3><p>Use your name and cohort details to identify the right entry in the directory.</p></li>
        <li><h3>Confirm your email</h3><p>Request a code at the address on your record or use an active invite from the Top100 team.</p></li>
        <li><h3>Submit for review</h3><p>Complete the account setup and send your claim to the team for review.</p></li>
      </ol><p className="note">Looking to join a future cohort? <a href="/get-started">Explore the application routes.</a></p></section>
    </>,
  },
  {
    path: '/what-we-do', title: 'Our Work in Youth Leadership and Education', schemaType: 'AboutPage',
    description: 'See how Top100 recognises emerging leaders, convenes summits and works with local schools through Project100.',
    content: images => <>
      <Intro title="What we do" text="Top100 recognises young Africans for work they are already doing. Awardees meet peers across borders and bring what they learn back to their communities." image={images.conversation} caption="A conversation at an Africa Future Leaders gathering." />
      <Resources title="Our work in practice" items={[
        { title: 'Recognition', body: 'The public directory brings together awardee biographies, their work and the communities they serve.', href: '/awardees', label: 'Meet the awardees' },
        { title: 'Learning together', body: 'Hear awardees speak about scholarships, career decisions and the work behind their achievements.', href: '/interviews', label: 'Watch Impact Interviews' },
        programs[0],
      ]} /><p className="note"><a href="/impacts">Read the impact reports</a> or <a href="/partnership">work with the network</a>.</p>
    </>,
  },
  {
    path: '/initiatives', title: 'Youth Leadership Programs and Scholarships', schemaType: 'CollectionPage',
    description: 'Explore Project100, the Africa Future Leaders Summit, Talk100 Live and the Opportunities Hub for young African leaders.',
    content: () => <><Intro title="Our programs" text="Explore the network’s education, leadership and opportunity programs. Each one offers a different way to take part." />
      <Resources title="Programs and opportunities" items={[...programs, { title: 'Talk100 Live', body: 'Follow the interview series and find updates about upcoming conversations with Africa Future Leaders.', href: '/initiatives/talk100-live', label: 'Visit Talk100 Live' }]} /></>,
  },
  {
    path: '/initiatives/project100', title: 'Project100 Scholarship and School Outreach',
    description: 'Read field stories from Project100 school visits in Nigeria and find a community working to cover school fees, books and writing materials.',
    content: images => <><Intro title="Project100 Scholarship" text="Local groups work with schools to help children return to class. Support covers needs identified by each community, from a term of fees to pens for exam day."
      image={images['08-bayelsa']} caption="A Project100 school visit in Bayelsa State."><div className="actions"><Action href="/project100/join">Join a community</Action></div></Intro>
      <section id="reports" className="section"><div className="section-heading"><h2>Stories from the field</h2><Action href="/reports/back-in-class" plain>Read Back in Class</Action></div>
        <div className="features field-stories">{fieldStories.map(story => <article key={story.photo}><div className="feature-photo"><Photo image={images[story.photo]} /></div><p className="caption">{story.place}</p><h3>{story.title}</h3><p>{story.body}</p></article>)}</div>
        <p className="note"><a href={appOrigin + '/initiatives/project100#reports'}>View the latest community reports and school goals</a></p>
      </section></>,
  },
  {
    path: '/impacts', title: 'Africa Future Leaders Impact Reports', schemaType: 'CollectionPage',
    description: 'Read Top100’s reports on school outreach, awardee opportunities and the next steps for the Africa Future Leaders network.',
    content: images => <><Intro title="Impact beyond recognition" text="Follow the work after an award. Our reports bring together observations from school visits, awardee interviews and community programs." image={images['19-delta']} caption="School supplies reach a pupil in Ugborikoko, Delta State." /><Resources title="Read the reports" items={reports} /></>,
  },
  {
    path: '/get-started', title: 'Apply to Join Africa Future Leaders',
    description: 'Explore the Top100 awardee, campus ambassador, volunteer and partnership application routes and find the correct form.',
    content: () => <><Intro title="Get involved" text="Choose the route that fits the work you want to do. Each program explains who can apply and what to prepare." />
      <Resources title="Application routes" items={applicationEntryCards.map(program => ({
        title: program.badge, body: program.summary, href: program.externalFormUrl || program.href, label: program.type === 'partnership' ? 'Explore partnerships' : 'Open the application',
      }))} /><p className="note">Already selected? <a href="/signup">Claim your awardee profile.</a></p></>,
  },
  {
    path: '/magazine', title: 'Africa Future Leaders Magazine Archive', schemaType: 'CollectionPage',
    description: 'Read the 2024 and 2025 Africa Future Leaders magazine editions, featuring Top100 awardee profiles, achievements and projects.',
    content: images => <><Intro title="The magazine" text="Meet the people behind the recognition. Each edition documents an Africa Future Leaders cohort and the work its members are doing." />
      <section className="section"><h2>Cohort editions</h2><div className="editions">{magazineEditions.map(edition =>
        <article key={edition.year} id={'edition-' + edition.year}><Photo image={images['magazine-' + edition.year]} cover />
          <div><h3>{edition.title}</h3><p>{edition.description}</p><Action href={edition.downloadLink} plain>Read the {edition.year} edition</Action></div></article>
      )}</div></section></>,
  },
  {
    path: '/partnership', title: 'Partner with Africa Future Leaders',
    description: 'Connect your organisation with Top100 to collaborate on youth leadership, education and community programs across Africa.',
    content: images => <><Intro title="Partner with Top100" text="Work with awardees and local teams on education, mentorship and youth leadership. Tell us what your organisation does and which community or program you have in mind."
      image={images.workshop} caption="Participants at a Top100 gathering."><div className="actions"><Action href={partnerEmail}>Email the partnerships team</Action></div></Intro>
      <Resources title="Explore a collaboration" items={[programs[0], { title: 'Events and conversations', body: 'Speakers and mentors share their experience with students and early-career professionals.', href: '/events', label: 'Explore events' }, reports[1]]} /></>,
  },
  {
    path: '/faq', title: 'Top100 Applications, Awards and Programs FAQ', schemaType: 'FAQPage',
    description: 'Find answers about awardee recognition, applications, Project100, events, talent introductions and ways to contact Top100.',
    content: () => <><Intro title="Frequently asked questions" text="Find answers from the Top100 team about applications, awardee profiles and programs." />
      <div className="faq-layout"><nav className="topics" aria-label="FAQ topics">{faqGroups.map(group => <a key={group.id} href={'#' + group.id}>{group.title}</a>)}</nav>
        <div>{faqGroups.map(group => <section className="faq-group" key={group.id}><h2 id={group.id}>{group.title}</h2>{group.items.map(item =>
          <details key={item.id} id={item.id}><summary>{item.question}</summary><p>{item.answer}</p>{item.links?.map(link => <a key={link.href} href={siteLink(link.href)}>{link.label}</a>)}</details>
        )}</section>)}</div></div></>,
  },
]

export const publishedPaths = new Set(pages.map(page => page.path))
