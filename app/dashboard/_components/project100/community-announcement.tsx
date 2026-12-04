'use client'

import { useProject100Locale } from "./language";
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  announcementCounts, announcementEndpoint, announcementInput,
  type AnnouncementAudience, type AnnouncementHistory, type AnnouncementResult,
} from '@/lib/project100/impact/announcements'
import { impactRequest } from './shared'

type Overview = { audience: AnnouncementAudience; history: AnnouncementHistory[] }
type Announcement = ReturnType<typeof announcementInput.parse>

export function Project100AnnouncementComposer({ groupId, showGroupName = false, initialSubject, initialMessage }: { groupId: string; showGroupName?: boolean; initialSubject?: string; initialMessage?: string }) {
  const { t, date, language, number } = useProject100Locale();

  function formatCounts(counts: AnnouncementResult, preview = false) {
    if (language === "en") return announcementCounts(counts, preview);
    const channels = [];
    if (counts.notified > 0) {
      channels.push(t(counts.notified === 1 ? "{count} dashboard notification" : "{count} dashboard notifications", { count: number(counts.notified) }));
    }
    if (counts.queued > 0) {
      const count = number(counts.queued);
      channels.push(t(preview ? "{count} emails to queue" : "{count} emails queued", { count }));
    }
    return channels.join(" · ");
  }
  const [overview, setOverview] = useState<Overview | null>(null)
  const [step, setStep] = useState<Announcement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AnnouncementResult | null>(null)
  const [inApp, setInApp] = useState(true)
  const [email, setEmail] = useState(true)
  const form = useRef<HTMLFormElement>(null)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const requestInFlight = useRef(false)
  const endpoint = `${announcementEndpoint}?group=${groupId}`

  const load = useCallback((signal?: AbortSignal): Promise<Overview> => impactRequest(endpoint, { signal }), [endpoint])
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
      .then(data => { if (!controller.signal.aborted) setOverview(data) })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message) })
    return () => controller.abort()
  }, [load])

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (requestInFlight.current) return
    const fields = new FormData(event.currentTarget)
    requestInFlight.current = true
    setError('')
    setResult(null)
    setBusy(true)
    try {
      const current = await load()
      setOverview(current)
      const { audience } = current
      const parsed = announcementInput.safeParse({
        groupId, requestId: crypto.randomUUID(), audienceVersion: audience.audienceVersion,
        subject: fields.get('subject'), message: fields.get('message'), inApp, email,
      })
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check your announcement.')
      setStep(parsed.data)
      requestAnimationFrame(() => reviewHeading.current?.focus())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare your announcement.')
    } finally {
      requestInFlight.current = false
      setBusy(false)
    }
  }

  async function publish() {
    if (!step || requestInFlight.current) return
    requestInFlight.current = true
    setBusy(true)
    setError('')
    try {
      const saved: AnnouncementResult = await impactRequest(announcementEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(step),
      })
      setResult(saved)
      setStep(null)
      form.current?.reset()
      await load().then(setOverview).catch(() => setError('Published. Recent announcements could not refresh.'))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish the announcement.')
    } finally {
      requestInFlight.current = false
      setBusy(false)
    }
  }
  const audience = overview?.audience
  const reviewCount = step && audience ? (step.inApp ? audience.members : 0) + (step.email ? audience.emailOptIns : 0) : 0

  return (
    <section className="p100-panel p100-reminder-panel" aria-labelledby="p100-compose-heading">
      <h2 id="p100-compose-heading">{t("Write an announcement")}</h2>
      {showGroupName && audience && <p className="p100-muted">{audience.groupName}</p>}
      <form ref={form} className="p100-announcement-form" hidden={step !== null} onSubmit={review}>
        <label>{t("Subject")}<input defaultValue={initialSubject} name="subject" required maxLength={120} disabled={busy} /></label>
        <label>{t("Message")}<textarea defaultValue={initialMessage} name="message" required maxLength={2000} rows={5} disabled={busy} /></label>
        <fieldset className="p100-reminder-channels">
          <legend>{t("Delivery channels")}</legend>
          <label className="p100-checkbox">
            <input type="checkbox" checked={inApp} onChange={event => setInApp(event.target.checked)} disabled={busy} />
            <span>{t("Dashboard notification")} <small>{audience ? t("{count} eligible members", { count: number(audience.members) }) : t("Approved members in this group")}</small></span>
          </label>
          <label className="p100-checkbox">
            <input type="checkbox" checked={email} onChange={event => setEmail(event.target.checked)} disabled={busy} />
            <span>{t("Email")} <small>{audience ? t("{count} opted-in members", { count: number(audience.emailOptIns) }) : t("Members in this group who opted in")}</small></span>
          </label>
        </fieldset>
        <button className="p100-primary" disabled={busy || (!inApp && !email)}>{busy ? t("Loading recipients…") : t("Review announcement")}</button>
      </form>
      {step && audience && (
        <div className="p100-announcement-review">
          <h3 tabIndex={-1} ref={reviewHeading}>{t("Review announcement")}</h3>
          <div><strong>{step.subject}</strong><p className="p100-announcement-message">{step.message}</p></div>
          {reviewCount ? (
            <p className="p100-muted">{formatCounts({ notified: step.inApp ? audience.members : 0, queued: step.email ? audience.emailOptIns : 0 }, true)}</p>
          ) : <p className="p100-muted">{t("There are no recipients on the selected channels.")}</p>}
          <div className="p100-actions">
            <button className="p100-primary" type="button" disabled={busy || !reviewCount} onClick={() => void publish()}>{busy ? t("Publishing…") : t("Publish announcement")}</button>
            <button className="p100-secondary" type="button" disabled={busy} onClick={() => { setStep(null); setError('') }}>{t("Edit announcement")}</button>
          </div>
        </div>
      )}
      {error && <p className="p100-error" role="alert">{t(error)}</p>}
      {result && <p className="p100-success" role="status">{formatCounts(result)}.</p>}
      <div className="p100-reminder-history">
        <h3>{t("Recent announcements")}</h3>
        {!overview && !error && <p className="p100-muted">{t("Loading announcements…")}</p>}
        {overview && !overview.history.length && <p className="p100-muted">{t("No announcements published to this group yet.")}</p>}
        {overview && overview.history.length > 0 && <ul className="p100-community-alerts">
          {overview.history.map(entry => (
            <li key={entry.id}>
              <div className="p100-journey-title"><strong>{entry.subject}</strong><time dateTime={entry.created_at} className="p100-fine">{date(entry.created_at)}</time></div>
              <p className="p100-muted">{formatCounts({ notified: entry.notified_count, queued: entry.email_count })}</p>
            </li>
          ))}
        </ul>}
      </div>
    </section>
  )
}
