'use client'

import { useProject100Locale } from "./language";
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useDashboardMember } from '../../_providers/dashboard-member'
import { reminderEndpoint, type CommunityReminderView } from '@/lib/project100/impact/announcements'
import { Project100AnnouncementComposer } from './community-announcement'
import { impactRequest, LoadState } from './shared'

export function Project100CommunityReminders({ groupId, active }: { groupId: string; active: boolean }) {
  const { t, date } = useProject100Locale();
  const { member } = useDashboardMember();
  const [view, setView] = useState<CommunityReminderView | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    impactRequest(`${reminderEndpoint}?group=${encodeURIComponent(groupId)}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setView(data) })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message) })
    return () => controller.abort()
  }, [groupId, attempt])

  async function updatePreference(enabled: boolean) {
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const data = await impactRequest(reminderEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preference', groupId, enabled }),
      })
      setView(current => current && { ...current, enabled: data.enabled })
      setMessage(data.enabled ? 'Community emails turned on.' : 'Community emails turned off.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your email preference.')
    } finally {
      setSaving(false)
    }
  }

  if (!view) return <LoadState loading={!error} error={error} retry={() => { setError(''); setAttempt(value => value + 1) }} />

  return (
    <>
      {view.canCompose && (active ? <Project100AnnouncementComposer groupId={groupId} />
        : <p className="p100-notice">{t("This community is closed to new announcements.")}</p>)}
      {view.isMember && <>
        <section className="p100-panel p100-reminder-panel" aria-labelledby="p100-email-preferences">
          <h2 id="p100-email-preferences">{t("Email preferences")}</h2>
          <label className="p100-reminder-toggle">
            <span><strong>{t("Community emails")}</strong><small>{t("Receive Project100 announcements from your group. You can opt out anytime.")}</small></span>
            <input type="checkbox" role="switch" checked={view.enabled} disabled={saving} onChange={event => void updatePreference(event.target.checked)} />
          </label>
          {error && <p className="p100-error" role="alert">{t(error)}</p>}
          {!error && message && <p className="p100-fine" role="status">{t(message)}</p>}
        </section>
        <section className="p100-panel p100-reminder-panel" aria-labelledby="p100-group-inbox">
          <div className="p100-journey-title">
            <h2 id="p100-group-inbox">{t("Recent notifications")}</h2>
            {!member.project100Guest && <Link className="p100-back" href="/dashboard/updates">{t("All updates")}</Link>}
          </div>
          {view.alerts.length ? <ul className="p100-community-alerts">
            {view.alerts.map(alert => (
              <li key={alert.id}>
                <div className="p100-journey-title"><strong>{alert.title}{!alert.read_at && <span className="p100-alert-unread">{t("Unread")}</span>}</strong><time dateTime={alert.delivered_at} className="p100-fine">{date(alert.delivered_at)}</time></div>
                <p className="p100-muted p100-announcement-message">{alert.body}</p>
              </li>
            ))}
          </ul> : <p className="p100-muted">{t("New announcements from this community will appear here.")}</p>}
        </section>
      </>}
    </>
  )
}
