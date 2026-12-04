import type { HomepageEvent } from "../homepage-feed"

type EventCard = Pick<HomepageEvent, "id" | "title" | "country" | "tags" | "programme_label" | "featured_image_url"> & {
  summary: string
  description?: string | null
  place: string
  venue: string
  date: string
  when: string
  completed?: boolean
  action?: { href: string; label: string }
}

type ArchiveEntry = {
  id: string
  title: string
  day: string
  reported?: boolean
  completed?: boolean
  time?: string
  summary: string
  city?: string
  country: string
  program: string
  tags: string[]
  cover: string
  source?: string
}

const summit = "Africa Future Leaders Summit"
const scholarship = "Project100 Scholarship"
const education = "SDG 4 · Quality education"
const linkedIn = "https://www.linkedin.com/posts/"
export const summit2026Title = "Africa Future Leaders Summit 2026"
const archive: ArchiveEntry[] = [
  {
    id: "africa-future-leaders-summit-2026", title: summit2026Title, day: "2026-11-30", completed: true,
    summary: "The 2026 Africa Future Leaders Summit took place in Lagos, Nigeria.",
    city: "Lagos", country: "Nigeria", program: summit, tags: ["Leadership", "Networking", "Innovation"], cover: "/afl-2026-brand-mark.png",
  },
  {
    id: "afls-2025-virtual-opening", title: "Africa Future Leaders Summit 2025 opening session", day: "2025-08-08",
    summary: "Top100 and One Young World West and Central Africa announced the opening of the virtual summit on Zoom.",
    country: "Africa-wide", program: summit, tags: ["Leadership"], cover: "/programme/afls-2025/afls-2025-virtual-opening.webp",
    source: linkedIn + "top100africa_afls2025-top100africafutureleaders-leadershipmatters-activity-7352012956877881344-eB0D",
  },
  {
    id: "afls-2025-global-opportunities", title: "The Psychology of Winning Global Opportunities", day: "2025-08-15",
    summary: "Kaitochukwu Chukwudi spoke with summit participants about how to approach international opportunities.",
    country: "Africa-wide", program: summit, tags: ["Career development"], cover: "/programme/afls-2025/afls-2025-global-opportunities.webp",
    source: linkedIn + "top100africa_top100africafutureleaders-globalopportunities-activity-7362443207240040449-ydLr",
  },
  {
    id: "afls-2025-scholarships", title: "Mastering Scholarships and Fellowships", day: "2025-08-15",
    summary: "A virtual summit session with Samuel Olarewaju on finding scholarships and fellowships and preparing applications.",
    country: "Africa-wide", program: summit, tags: ["Scholarships", education], cover: "/programme/afls-2025/afls-2025-scholarships.webp",
    source: linkedIn + "top100africa_top100africafutureleaders2025-activity-7362036640023744512-fTQT",
  },
  {
    id: "afls-2025-global-recognition", title: "From Frustration to Global Recognition", day: "2025-08-17", time: "19:00–20:30 WAT",
    summary: "Top100 announced Damilola Babatunde as the keynote speaker for this session on leadership and peacebuilding.",
    country: "Africa-wide", program: summit, tags: ["Leadership", "Peacebuilding"], cover: "/programme/afls-2025/afls-2025-global-recognition.webp",
    source: linkedIn + "top100africa_top100afl25-activity-7358923446715674625-ZEfp",
  },
  {
    id: "project100-2025-toru-orua", title: "School fee support in Toru-Orua", day: "2025-12-05",
    summary: "The Bayelsa team covered a term of school fees for a primary pupil and helped 20 secondary students pay school charges.",
    city: "Toru-Orua, Bayelsa", country: "Nigeria", program: scholarship, tags: [education], cover: "/project100/outreach/09-bayelsa.webp",
    source: "https://www.linkedin.com/feed/update/urn:li:activity:7410536159094775808/",
  },
  {
    id: "project100-2025-ikorodu", title: "Exam supplies at Ikorodu Grammar School", day: "2025-12-13", reported: true,
    summary: "The Lagos team brought pens, pencils and erasers to 150 secondary school students as their exams began.",
    city: "Ikorodu, Lagos", country: "Nigeria", program: scholarship, tags: [education], cover: "/project100/outreach/27-lagos.webp",
    source: linkedIn + "project100-schoharships_project100scholarship-top100africafutureleaders-activity-7405519733833424896-H_KO",
  },
  {
    id: "project100-2025-ugborikoko", title: "Learning materials at Eyagbugba Primary School", day: "2025-12-15", reported: true,
    summary: "The Delta team recognised pupils at Eyagbugba Primary School with exercise books and pens.",
    city: "Ugborikoko, Delta", country: "Nigeria", program: scholarship, tags: [education], cover: "/project100/outreach/19-delta.webp",
    source: linkedIn + "project100-schoharships_project100scholarship-top100africafutureleaders-activity-7406226634472677376-W2PT",
  },
  {
    id: "empowher-2026-onboarding", title: "EmpowHER onboarding for women in STEM", day: "2026-05-11", reported: true,
    summary: "SWIS Africa welcomed 44 Nigerian women to EmpowHER, a STEM programme delivered in partnership with Top100.",
    city: "Nigeria", country: "Nigeria", program: "EmpowHER", tags: ["STEM", "SDG 5 · Gender equality"], cover: "/logos/swis-africa.png",
    source: linkedIn + "top100africa_swis-africa-launches-national-programme-to-activity-7459504042835210240-YFEY",
  },
  {
    id: "beyond-the-paycheck-2026", title: "Beyond the Paycheck", day: "2026-10-13", time: "19:00–20:00 WAT",
    summary: "Odinakachi Umunna discussed how early-career professionals can build valuable skills, increase their earnings and create financial options.",
    country: "Africa-wide", program: "Empowerment Sessions", tags: ["Personal finance", "Career development"], cover: "/images/session-beyond-the-paycheck.jpg",
    source: "/reports/top100-2026-empowerment-sessions-impact-report.pdf",
  },
]

const zone = { timeZone: "Africa/Lagos" }
const shortDate = new Intl.DateTimeFormat("en-GB", { ...zone, dateStyle: "medium" })
const monthYear = new Intl.DateTimeFormat("en-GB", { ...zone, month: "long", year: "numeric" })
const dateTime = new Intl.DateTimeFormat("en-GB", { ...zone, dateStyle: "medium", timeStyle: "short" })
const unconfirmed = "Date to be announced"

function archiveCard(entry: ArchiveEntry): EventCard {
  const stamp = Date.parse(entry.day)
  const date = entry.reported ? "Reported " + monthYear.format(stamp) : shortDate.format(stamp)
  const place = [...new Set([entry.city || "Online", entry.country])].join(" · ")
  return {
    id: entry.id, title: entry.title, tags: entry.tags, country: entry.country, programme_label: entry.program,
    featured_image_url: entry.cover, summary: entry.summary, place, venue: place, date: entry.completed ? "Held " + date : date,
    completed: entry.completed,
    when: [date, entry.time].filter(Boolean).join(", "),
    action: entry.source ? { href: entry.source, label: entry.source.startsWith("/") ? "Read the session report" : "View on LinkedIn" } : undefined,
  }
}

function feedCard(event: HomepageEvent): EventCard {
  const start = Date.parse(event.start_at)
  const place = [event.is_virtual ? "Online" : event.city, event.country].filter(Boolean).join(" · ")
  return {
    id: event.id, title: event.title, country: event.country, tags: event.tags,
    programme_label: event.programme_label, featured_image_url: event.featured_image_url,
    place, venue: event.location || place || "To be announced",
    summary: event.subtitle || event.summary || "Event details",
    description: event.description || (event.subtitle ? event.summary : null),
    date: event.date_tbc ? unconfirmed : shortDate.format(start),
    when: event.date_tbc ? unconfirmed : dateTime.format(start) +
      (event.end_at ? " – " + dateTime.format(Date.parse(event.end_at)) : "") + " WAT",
    action: event.registration_url ? { href: event.registration_url, label: event.registration_label || "Register" } : undefined,
  }
}

export type DirectoryEvent = EventCard

export function buildEventDirectory(events: HomepageEvent[], now = Date.now()): DirectoryEvent[] {
  const rows = events.map(event => ({
    card: feedCard(event), start: Date.parse(event.start_at), featured: event.is_featured,
    past: !event.date_tbc && Date.parse(event.end_at || event.start_at) < now,
  }))
  for (const entry of archive) {
    const start = Date.parse(entry.day)
    const card = archiveCard(entry)
    const duplicate = rows.find(row => row.card.id === card.id || (
      row.past && row.card.title.trim().toLowerCase() === card.title.toLowerCase() &&
      shortDate.format(row.start) === shortDate.format(start)
    ))
    if (duplicate) {
      duplicate.card = { ...card, id: duplicate.card.id }
    } else {
      rows.push({ card, start, past: true, featured: false })
    }
  }
  rows.sort((a, b) => Number(a.past) - Number(b.past) || (a.past ? b.start - a.start :
    Number(b.featured) - Number(a.featured) || a.start - b.start))
  return rows.map(row => row.card)
}
