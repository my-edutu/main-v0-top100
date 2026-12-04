import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import Image from "@/components/safe-image"
import { ogMetadata } from "@/lib/og"
import { SITE_URL } from "@/lib/site"
import styles from "./work.module.css"

const description = "Top100 Africa Future Leaders recognises young people for their work, brings them together to learn, and supports local communities helping children return to school."

export const metadata: Metadata = {
  title: "What We Do",
  description,
  alternates: { canonical: SITE_URL + "/what-we-do" },
  ...ogMetadata({ title: "What We Do", subtitle: description, hero: "/IMG_0673.jpg" }, { url: "/what-we-do" }),
}

const photographs = [
  { src: "/IMG_0676.jpg", alt: "A conversation at the Top100 event", shape: styles.conversation },
  { src: "/IMG_0673.jpg", alt: "An awardee with a framed Top100 award", shape: styles.award },
  { src: "/project100/outreach/16-bayelsa.webp", alt: "Students and a volunteer in Bayelsa", shape: styles.portrait },
  { src: "/project100/outreach/27-lagos.webp", alt: "Students and volunteers at a Project100 school visit in Lagos", shape: styles.outreach },
  { src: "/IMG_0675.jpg", alt: "Three attendees at the Africa Future Leaders event", shape: styles.people },
]

const areas = [
  { title: "Recognition", text: "Meet the undergraduates and young professionals selected for their work across Africa.", link: "Meet the awardees", href: "/awardees" },
  { title: "Learning together", text: "At our summits and events, young leaders meet practitioners, discuss their work and build relationships across countries.", link: "Explore events", href: "/events" },
  { title: "Education in the community", text: "Through Project100, local groups help families cover the fees, uniforms and books children need for school.", link: "Visit Project100", href: "/initiatives/project100" },
]

export default function WhatWeDoPage() {
  return (
    <article className={styles.page}>
      <header className={styles.intro}>
        <h1>What We Do</h1>
        <p>{description}</p>
      </header>
      <div className={styles.montage}>
        {photographs.map(photo => <div key={photo.src} className={photo.shape}>
          <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 600px) 45vw, 32vw" loading="eager" />
        </div>)}
      </div>
      <section className={styles.areas} aria-labelledby="areas-heading">
        <div className={styles.sectionHead}>
          <h2 id="areas-heading">Our work</h2>
          <Link href="/initiatives">Explore all programs <ArrowRight size={17} /></Link>
        </div>
        <div className={styles.areaGrid}>
          {areas.map(area => <article key={area.href}>
            <h3>{area.title}</h3><p>{area.text}</p>
            <Link href={area.href}>{area.link} <ArrowRight size={16} /></Link>
          </article>)}
        </div>
      </section>
      <section className={styles.story} aria-labelledby="stories-heading">
        <div className={styles.storyImage}><Image src="/reports/beyond-recognition/success-impact-series.webp" alt="Impact Series interview artwork featuring Success Ndubuisi Okafor" fill sizes="(max-width: 700px) 100vw, 50vw" /></div>
        <div className={styles.storyCopy}>
          <h2 id="stories-heading">Awardees in their own words</h2>
          <p>In the Impact Series, Success Ndubuisi Okafor talks about winning scholarships, Goodness Ajamu discusses self-leadership, and Lilian Onofiok shares how to plan a career.</p>
          <Link href="/interviews#recordings">Watch the interviews <ArrowRight size={17} /></Link>
        </div>
      </section>
    </article>
  )
}
