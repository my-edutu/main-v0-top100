import { project100Faqs } from "@/lib/faq/directory"
import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "@/components/safe-image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import NewsletterForm from "@/app/components/NewsletterForm";
import { ogMetadata } from "@/lib/og";
import { pageOg } from "@/lib/og-pages";
import { fieldStories } from "./field-stories";
import { CommunityReports } from "./community-reports";
import s from "./programme.module.css";

const path = "/initiatives/project100";

export const metadata: Metadata = {
  title: pageOg(path).title,
  description: "Join a Project100 community, read local impact reports and help cover the cost of returning to school.",
  ...ogMetadata(pageOg(path), { url: path }),
};

export default async function Project100Page({ searchParams }: {
  searchParams: Promise<{ community?: string | string[]; region?: string }>;
}) {
  const { community, region } = await searchParams;
  if (typeof community === "string" && community) redirect(path + "/communities/" + encodeURIComponent(community) + "#overview");
  return (
    <article className={s.page}>
      <header className={s.hero}>
        <Image src="/project100/outreach/10-bayelsa.webp" alt="A Project100 outreach session in a school hall in Bayelsa" fill sizes="100vw" loading="eager" fetchPriority="high" />
        <div className={s.intro}>
          <h1>Project100 <em>Scholarship</em></h1>
          <p>Help children return to school with the fees, uniforms and books they need for class.</p>
          <Link href="/project100/join" className={s.primary}>Join a community <ArrowRight size={17} /></Link>
        </div>
        <span className={s.credit}>School outreach in Bayelsa, Nigeria</span>
      </header>
      <div className={s.shell}>
        <section id="reports" className={s.reports} aria-labelledby="reports-title">
          <header className={s.reportHead}>
            <h2 id="reports-title">Community impact reports</h2>
            <p>Explore school goals and the latest updates from Project100 members by country or Nigerian state.</p>
          </header>
          <Suspense fallback={<p role="status">Loading communities…</p>}>
            <CommunityReports statesFirst={region === "states"} />
          </Suspense>
        </section>
        <section className={s.field} aria-labelledby="field-title">
          <div className={s.sectionHead}><h2 id="field-title">Stories from the field</h2>
            <Link href="/reports/back-in-class#stories" className={s.textLink}>Read Back in Class <ArrowUpRight size={17} /></Link>
          </div>
          <div className={s.fieldGrid}>{fieldStories.slice(0, 2).map(story => <article key={story.place}>
            <Image src={"/project100/outreach/" + story.photo + ".webp"} width={720} height={420} sizes="(max-width: 650px) 100vw, 50vw" alt={story.alt} />
            <p className={s.location}>{story.place}</p><h3>{story.title}</h3><p>{story.body}</p>
          </article>)}</div>
        </section>
        <section className={s.faq} aria-labelledby="faq-title">
          <h2 id="faq-title">Frequently asked questions</h2>
          <div>{project100Faqs.map(({ question, answer }) => <details key={question}>
            <summary>{question}<Plus size={19} aria-hidden="true" /></summary><p>{answer}</p>
          </details>)}</div>
        </section>
        <section className={s.partnerCard} aria-labelledby="partner-title">
          <div className={s.partnerCopy}>
            <h2 id="partner-title">Support a school <em>with Project100.</em></h2>
            <p>Work with a local team to cover school fees or put books and uniforms in students’ hands.</p>
            <div className={s.partnerActions}>
              <Link href="/partnership" className={s.primary}>Partner with Top100 <ArrowUpRight size={17} aria-hidden="true" /></Link>
              <Link href="/initiatives/project100/scholarship" className={s.textLink}>Scholarship details</Link>
            </div>
          </div>
          <div className={s.partnerPhoto}>
            <Image src="/project100/outreach/29-lagos.webp" alt="Project100 volunteers hold signs during a school visit in Lagos" fill sizes="(max-width: 520px) 100vw, (max-width: 1200px) 40vw, 480px" />
          </div>
        </section>
        <section className={s.newsletter} aria-labelledby="updates-title">
          <h2 id="updates-title">Programme updates</h2>
          <NewsletterForm />
        </section>
      </div>
    </article>
  );
}
