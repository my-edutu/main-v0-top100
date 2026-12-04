"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "@/components/safe-image"
import { ArrowUpRight, ChevronDown } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { supabase } from "@/lib/supabase/client"
import type { HomepageAnnouncement } from "@/lib/homepage-feed"
import type { DirectoryEvent } from "@/lib/events/directory"
import styles from "./events.module.css"

const fallbackCovers: Record<string, string> = {
  "talk100-live-innovation-in-african-tech": "/illustrations/programmes/speaker-mic.svg",
  "project100-scholarship-info-session": "/project100/illustrations/school-kit.svg",
}
function choices(values: (string | null | undefined)[]) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b))
}

function EventFilter({ label, options, value, change }: {
  label: string; options: string[]; value: string; change: (value: string) => void
}) {
  return <div className={styles.filter}>
    <select aria-label={label} value={value} onChange={e => change(e.target.value)}>
      <option value="">{label}</option>
      {options.map(option => <option key={option} value={option}>{option}</option>)}
    </select>
    <ChevronDown size={17} aria-hidden="true" />
  </div>
}

export default function EventsPageClient({ initialEvents: events, initialAnnouncements: announcements }: {
  initialEvents: DirectoryEvent[]; initialAnnouncements: HomepageAnnouncement[]
}) {
  const router = useRouter()
  const [country, setCountry] = useState("")
  const [program, setProgram] = useState("")
  const [focus, setFocus] = useState("")
  const [selected, setSelected] = useState<DirectoryEvent | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.startsWith("eyJ")) return
    const channel = supabase.channel("public-events-listing")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => router.refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "announcements" }, () => router.refresh())
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [router])

  const visible = events.filter(event => (!country || event.country === country)
    && (!program || event.programme_label === program) && (!focus || event.tags.includes(focus)))
  const filtered = Boolean(country || program || focus)
  function clearFilters() { setCountry(""); setProgram(""); setFocus("") }

  return <div className={styles.page}>
    <header className={styles.intro}><h1>All events</h1></header>
    <section className={styles.listing} aria-label="Event directory">
      {events.length > 0 && <div className={styles.filters}>
        <EventFilter label="Country or region" options={choices(events.map(e => e.country))} value={country} change={setCountry} />
        <EventFilter label="Program" options={choices(events.map(e => e.programme_label))} value={program} change={setProgram} />
        <EventFilter label="Focus area" options={choices(events.flatMap(e => e.tags))} value={focus} change={setFocus} />
      </div>}
      <div aria-live="polite" className={filtered ? styles.result : "sr-only"}>
        {visible.length} {visible.length === 1 ? "event" : "events"}{filtered && <button onClick={clearFilters}>Clear filters</button>}
      </div>
      {visible.length ? <ul className={styles.grid}>{visible.map(event => <li key={event.id}>
        <button className={styles.card} aria-haspopup="dialog" onClick={e => { trigger.current = e.currentTarget; setSelected(event) }}>
          <span className={styles.photo}><Image src={event.featured_image_url || fallbackCovers[event.id] || "/illustrations/programmes/field-notes.svg"} alt="" fill sizes="(max-width: 550px) 92vw, (max-width: 900px) 45vw, 32vw" /></span>
          <strong>{event.title}</strong>
          <span className={styles.meta}>{event.place}</span>
          <span className={styles.date}>{event.date}</span>
        </button>
      </li>)}</ul> : <p className={styles.empty}>{filtered ? "No events match these filters." : "There are no public events to display yet."}</p>}
      {announcements.length > 0 && <section className={styles.news}>
        <h2>Announcements</h2>
        {announcements.map(a => <article key={a.id}>
          <Link href={`/announcements/${a.id}`}>{a.title} <ArrowUpRight size={17} /></Link>
          {a.cta_url && <a className={styles.action} href={a.cta_url}>{a.cta_label || "Learn more"}</a>}
        </article>)}
      </section>}
    </section>
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null) }}>
      <DialogContent className={styles.dialog} onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus() }}>
        {selected && <>
          <DialogTitle>{selected.title}</DialogTitle>
          <DialogDescription>{selected.summary}</DialogDescription>
          <dl>
            <dt>Date</dt><dd>{selected.when}</dd>
            <dt>Location</dt><dd>{selected.venue}</dd>
          </dl>
          {selected.description && <p>{selected.description}</p>}
          {selected.tags.length > 0 && <p className={styles.meta}>{selected.tags.join(" · ")}</p>}
          {selected.action ? <a className={styles.register} href={selected.action.href}>
            {selected.action.label} <ArrowUpRight size={16} />
          </a> : <p>{selected.completed ? "Registration closed" : "Registration unavailable"}</p>}
        </>}
      </DialogContent>
    </Dialog>
  </div>
}
