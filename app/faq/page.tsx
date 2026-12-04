import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Link2, Plus } from "lucide-react"
import Image from "@/components/safe-image"
import { PageShare } from "@/app/components/PageShare"
import { faqGroups, faqSchemaQuestions } from "@/lib/faq/directory"
import StructuredData from "@/components/StructuredData"
import { ogMetadata } from "@/lib/og"
import { SITE_URL } from "@/lib/site"
import { TopicNavigation } from "./topic-navigation"
import styles from "./faq.module.css"

const title = "Frequently Asked Questions"
const description = "Find answers about Top100 Africa Future Leaders, award applications, scholarships, events and working with the network."
const photo = "/IMG_0672.jpg"

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: SITE_URL + "/faq" },
  ...ogMetadata({ title, subtitle: description, hero: photo }, { url: "/faq" }),
}

function QuestionGroup({ group, children }: { group: (typeof faqGroups)[number]; children?: React.ReactNode }) {
  const midpoint = Math.ceil(group.items.length / 2)
  const columns = [group.items.slice(0, midpoint), group.items.slice(midpoint)]
  return (
    <section className={styles.group} aria-labelledby={group.id}>
      <div className={styles.groupHeader}>
        <h2 id={group.id} tabIndex={-1}>{group.title}</h2>
        {children}
      </div>
      <div className={styles.columns}>
        {columns.map((column, index) => (
          <div key={index}>
            {column.map(item => (
              <details key={item.id} id={item.id} className={styles.item}>
                <summary>
                  <span className={styles.toggle}><Plus size={20} strokeWidth={1.4} aria-hidden="true" /></span>
                  {item.question}
                </summary>
                <div className={styles.answer}>
                  <p>{item.answer}</p>
                  {item.links?.map(link => (
                    <Link key={link.href} className={styles.resource} href={link.href}>
                      {link.label} <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ))}
                  <a href={`#${item.id}`} className={styles.permalink} aria-label={`Link to this answer: ${item.question}`}>
                    <Link2 size={15} aria-hidden="true" /> Link to this answer
                  </a>
                </div>
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

export default function FaqPage() {
  return (
    <article className={styles.page}>
      <StructuredData data={{ "@context": "https://schema.org", "@type": "FAQPage", url: SITE_URL + "/faq", mainEntity: faqSchemaQuestions(faqGroups) }} />
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.intro}>
            <h1>Frequently Asked <span>Questions</span></h1>
            <div className={styles.share}><PageShare title="Frequently Asked Questions | Top100 Africa Future Leaders" /></div>
          </div>
          <div className={styles.photo}>
            <Image src={photo} alt="Attendees in conversation at the Top100 Africa Future Leaders gathering" fill sizes="(max-width: 700px) 88vw, (max-width: 1400px) 42vw, 590px" loading="eager" fetchPriority="high" />
          </div>
        </div>
      </header>
      <div className={styles.directory}>
        {faqGroups.map((group, index) => (
          <QuestionGroup key={group.id} group={group}>
            {index === 0 && <TopicNavigation topics={faqGroups.map(({ id, title }) => ({ id, title }))} />}
          </QuestionGroup>
        ))}
        <section className={styles.contact}>
          <h2>Have another question?</h2>
          <a href="mailto:partnership@top100afl.com">Email Top100 <ArrowRight size={17} aria-hidden="true" /></a>
        </section>
      </div>
    </article>
  )
}
