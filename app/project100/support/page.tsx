import type { Metadata } from "next";
import Link from "next/link";
import Image from "@/components/safe-image";
import { fieldStories } from "../../initiatives/project100/field-stories";
import s from "../../initiatives/project100/programme.module.css";
import styles from "./support.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Support Project100 Scholarship",
  description: "Fund school essentials or plan a shared activity with a Project100 community.",
};

export default function SupportPage() {
  return <article className={s.page}>
    <header className={styles.hero}>
      <h1>Support Project100</h1>
      <p>A school uniform, a set of books or a term’s fees can help a child return to class. Work with a Project100 community to provide what its pupils need.</p>
      <div className={styles.heroActions}>
        <Link className={s.primary} href="/project100/donate">Donate →</Link>
        <Link className={s.textLink} href="/project100/join?type=organisation">Register your organisation →</Link>
      </div>
      <div className={styles.collage}>
        {fieldStories.map(story => <div key={story.state} className={styles.tile}>
          <Image src={"/project100/outreach/" + story.photo + ".webp"} alt={story.alt} fill sizes="(min-width: 1100px) 320px, (max-width: 540px) 46vw, 32vw" />
        </div>)}
      </div>
    </header>
    <section className={styles.band} aria-labelledby="group-purpose">
      <div className={s.shell + " " + styles.statement}>
        <h2 id="group-purpose">A child’s return to school starts with their community.</h2>
        <div><p>Project100 support groups bring families, schools and local volunteers together. They identify what is keeping a pupil out of class, agree on the help needed and follow up after the pupil returns.</p>
          <Link className={styles.outline} href="/project100/join">Join a support group →</Link>
        </div>
      </div>
    </section>
    <div className={s.shell}>
      <section className={styles.localFeature} aria-labelledby="local-groups">
        <figure><Image src="/project100/outreach/17-delta.webp" alt="Pupils and volunteers gathered outside a school in Delta" width={680} height={760} sizes="(max-width: 620px) 88vw, 42vw" /></figure>
        <div><h2 id="local-groups">Find a local group</h2>
          <p>Explore communities by country or Nigerian state. Each report introduces the group’s proposed school project and how it would track progress. Where members have shared updates, you can read those too.</p>
          <Link className={s.textLink} href="/project100#reports">Explore community reports →</Link>
        </div>
      </section>
      <section className={styles.activityFeature} aria-labelledby="shared-activities">
        <Image src="/project100/outreach/29-lagos.webp" alt="Volunteers at a Project100 school visit in Lagos" width={800} height={600} sizes="(max-width: 620px) 88vw, 45vw" />
        <div><h2 id="shared-activities">Plan a shared activity</h2>
          <p>Ask a school what its pupils need. Your organisation could host a tutoring day, collect exercise books or fund uniforms. Agree on the activity with the local coordinator and share what your team delivered in the community report.</p>
          <a className={s.textLink} href="mailto:partnership@top100afl.com?subject=Project100%20shared%20activity">Propose an activity →</a>
        </div>
      </section>
    </div>
  </article>;
}
