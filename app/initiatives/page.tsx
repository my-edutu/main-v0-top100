import type { Metadata } from "next"
import Image from "@/components/safe-image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { ogMetadata } from "@/lib/og"
import { pageOg } from "@/lib/og-pages"
import styles from "./programs.module.css"

const introduction = "Top100 brings young African leaders together to learn from one another, share their work, and help children in their communities stay in school."

export const metadata: Metadata = {
  title: "Our Programs",
  description: introduction,
  ...ogMetadata(pageOg("/initiatives"), { url: "/initiatives" }),
}

const featured = [
  {
    title: "Project100 Scholarship",
    description: "Awardees work with local schools to find out what keeps children out of class. In Bayelsa, volunteers helped families pay school fees. In Lagos, they brought pens, pencils, and erasers to students on the morning their exams began.",
    href: "/initiatives/project100",
    action: "Find a Project100 community",
    image: "/project100/outreach/19-delta.webp",
    alt: "A volunteer hands school supplies to a pupil in Delta State.",
  },
  {
    title: "Africa Future Leaders Summit",
    description: "At the summit, students and graduates meet people whose work they can learn from. Past sessions have covered how to apply for fellowships, build a career, and organise peacebuilding work in a community.",
    href: "/initiatives/summit",
    action: "Explore the summit",
    image: "/impact-hero-poster.webp",
    alt: "Participants listen to a speaker at an Africa Future Leaders gathering.",
  },
  {
    title: "Top100 Impact Series",
    description: "Awardees talk through the decisions behind their work. Hear Success Ndubuisi Okafor on winning scholarships, Goodness Ajamu on self-leadership, and Lilian Onofiok on planning a career.",
    href: "/impactseries",
    action: "Watch the interviews",
    image: "/reports/beyond-recognition/success-impact-series.webp",
    alt: "Success Ndubuisi Okafor on the cover of his Impact Series scholarship interview.",
  },
]

const more = [
  { title: "Opportunities Hub", description: "Find scholarships, grants, and fellowships through our partnership with Edutu.", href: "/initiatives/opportunities" },
  { title: "Talk100 Live", description: "Follow our live conversations with awardees and young changemakers.", href: "/initiatives/talk100-live" },
  { title: "Africa Future Leaders Events", description: "Browse virtual sessions, school visits, and community gatherings.", href: "/events" },
  { title: "African Future Leaders Magazine", description: "Meet the leaders featured in the 2025 edition.", href: "/magazine/afl2025" },
]

export default function InitiativesPage() {
  return (
    <article className={styles.page}>
      <header className={styles.intro}>
        <h1>Our Programs</h1>
        <p>{introduction}</p>
        <div className={styles.montage}>
          <div className={styles.school}>
            <Image src="/project100/outreach/17-delta.webp" alt="Pupils and volunteers outside a school in Delta State." fill sizes="28vw" />
          </div>
          <div className={styles.award}>
            <Image src="/IMG_0673.jpg" alt="An awardee holds a framed award at a Top100 ceremony." fill sizes="(max-width: 700px) 46vw, 36vw" preload />
          </div>
          <div className={styles.workshop}>
            <Image src="/IMG_0685.jpg" alt="Participants build a wooden tower together at a Top100 workshop." fill sizes="23vw" />
          </div>
        </div>
      </header>

      <section className={styles.approach} aria-labelledby="approach-heading">
        <div className={styles.approachInner}>
          <h2 id="approach-heading">What happens after the award?</h2>
          <p>Awardees lead school visits, share what they’ve learned in interviews, and meet peers at the summit. Local teachers, families, and volunteers help shape the work in each community.</p>
        </div>
      </section>

      <div className={styles.features}>
        {featured.map(program => (
          <section className={styles.feature} key={program.href} aria-label={program.title}>
            <div className={styles.photo}>
              <Image src={program.image} alt={program.alt} fill sizes="(max-width: 700px) 100vw, 50vw" />
            </div>
            <div className={styles.copy}>
              <h2>{program.title}</h2>
              <p>{program.description}</p>
              <Link className={styles.action} href={program.href}>{program.action} <ArrowRight size={18} aria-hidden="true" /></Link>
            </div>
          </section>
        ))}
      </div>

      <section className={styles.more} aria-labelledby="more-heading">
        <div className={styles.directory}>
          <h2 id="more-heading">More to explore</h2>
          <ul>
            {more.map(program => (
              <li key={program.href}>
                <Link href={program.href}>
                  <span>{program.title}</span>
                  <p>{program.description}</p>
                  <ArrowRight size={20} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </article>
  )
}
