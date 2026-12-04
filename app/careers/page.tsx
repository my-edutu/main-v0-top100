import type { Metadata } from "next"
import Image from "@/components/safe-image"
import Link from "next/link"
import { ArrowDown, ArrowRight } from "lucide-react"
import { ogMetadata } from "@/lib/og"
import { SITE_URL } from "@/lib/site"
import { PageShare } from "@/app/components/PageShare"
import styles from "./careers.module.css"

const description = "Explore careers and community roles at Top100 Africa Future Leaders. Volunteer at events, represent your campus or mentor a young leader."

export const metadata: Metadata = {
  title: "Careers",
  description,
  alternates: { canonical: SITE_URL + "/careers" },
  ...ogMetadata({ title: "Careers", subtitle: description, hero: "/IMG_0675.jpg" }, { url: "/careers" }),
}

const photographs = [
  { src: "/project100/outreach/19-delta.webp", alt: "A Project100 school visit in Delta", frame: styles.school },
  { src: "/IMG_0676.jpg", alt: "Two attendees talking at a Top100 event", frame: styles.conversation },
  { src: "/IMG_0675.jpg", alt: "Three women posing together at a Top100 gathering", frame: styles.gathering },
  { src: "/project100/outreach/16-bayelsa.webp", alt: "A speaker addressing a classroom in Bayelsa", frame: styles.classroom },
]

const communityRoles = [
  { title: "Volunteer", description: "Help run an event, research a story or coordinate a community activity.", link: "Apply to volunteer", href: "/apply/volunteer" },
  { title: "Community ambassador", description: "Bring Top100 to your campus or chapter. Host local conversations and introduce people to the network.", link: "Apply to be an ambassador", href: "/apply/ambassador" },
  { title: "Impact Africa mentor", description: "Share what you know with a member who is learning your field. Set up a mentor profile with your skills and availability.", link: "Register as a mentor", href: "/impact-africa/mentors" },
]

export default function CareersPage() {
  return (
    <article className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.intro}>
            <h1>Careers</h1>
            <p>Help young leaders across Africa tell their stories, learn from each other and bring more children back to school.</p>
            <div className={styles.actions}>
              <a href="#opportunities">Explore roles <ArrowDown size={17} aria-hidden="true" /></a>
              <PageShare title="Careers at Top100 Africa Future Leaders" />
            </div>
          </div>
          <div className={styles.collage}>
            {photographs.map(photo => (
              <div key={photo.src} className={photo.frame}>
                <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 700px) 45vw, 22vw" loading="eager" />
              </div>
            ))}
          </div>
        </div>
      </header>

      <section className={styles.why} aria-labelledby="why-heading">
        <div className={styles.sectionInner}>
          <h2 id="why-heading">Why work with us?</h2>
          <div>
            <p>Behind every Top100 gathering are people who find the speakers, welcome the guests and record their stories. In Project100 communities, local teams work with families to cover the cost of returning to school.</p>
            <Link href="/what-we-do">Explore our work <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <section className={styles.roles} id="opportunities" aria-labelledby="roles-heading">
        <div className={styles.sectionInner}>
          <div className={styles.roleIntro}>
            <h2 id="roles-heading">Opportunities</h2>
            <h3>Staff vacancies</h3>
            <p>There are currently no staff vacancies listed here.</p>
          </div>
          <div className={styles.roleList}>
            <h3>Community roles</h3>
            <ul>
              {communityRoles.map(role => (
                <li key={role.href}>
                  <h4>{role.title}</h4>
                  <p>{role.description}</p>
                  <Link href={role.href}>{role.link} <ArrowRight size={16} aria-hidden="true" /></Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </article>
  )
}
