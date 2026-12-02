"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ImpactProfile } from "@/components/project100/impact-profile";
import type { ImpactGroup, ImpactView } from "@/lib/project100/impact/types";
import { project100CommunityName } from "@/lib/project100/impact/community-brand";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { useProject100Locale } from "./language";
import { impactRequest } from "./shared";

import { impactBioLimit } from "@/lib/project100/impact/validation";

const endpoint = "/api/member/project100/impact/profile";

export function MyImpactProfile({ group, groupPath, view }: { group: ImpactGroup; groupPath: string; view: ImpactView }) {
  const { member } = useDashboardMember();
  const { t, language } = useProject100Locale();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [bio, setBio] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [savingBio, setSavingBio] = useState(false);
  const [bioMessage, setBioMessage] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    setBusy(true);
    setFeedback("");
    const controller = new AbortController();
    impactRequest(endpoint, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) {
        setKey(data.key);
        setBio(data.bio);
      } })
      .catch(() => { if (!controller.signal.aborted) setFeedback("Couldn’t load sharing settings. Try again."); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [loadAttempt]);

  async function saveBio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null || savingBio) return;
    setSavingBio(true);
    setBioMessage("");
    try {
      const result = await impactRequest(endpoint, {
        method: "PATCH", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bio: draft }),
      });
      setBio(result.bio);
      setDraft(null);
      setBioMessage(result.bio ? "Bio saved." : "Bio removed.");
    } catch {
      setBioMessage("Couldn’t save your bio. Try again.");
    } finally {
      setSavingBio(false);
    }
  }

  const url = key && typeof window !== "undefined"
    ? window.location.origin + "/project100/p/" + (view.checkoutPreview ? "demo-" : "") + key + (language === "fr" ? "?lang=fr" : "") : "";
  async function changeSharing(method: "POST" | "DELETE") {
    setBusy(true);
    setFeedback("");
    try {
      const result = await impactRequest(endpoint, { method, signal: AbortSignal.timeout(15000) });
      setKey(result.key);
    } catch { setFeedback("Couldn’t change profile sharing. Try again."); }
    finally { setBusy(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setFeedback("Link copied."); }
    catch { setFeedback("Select and copy the link above."); }
  }
  const goal = view.reportGoals?.[group.id];
  return <ImpactProfile language={language} profile={{
    name: member.name, bio: bio ?? "", avatar: member.avatarUrl ?? null, community: project100CommunityName(group),
    children: goal?.children ?? null, stories: view.updates,
  }} goalUnavailable={view.reportGoals == null} bioEditor={bio !== null && <>
    {draft === null ? <>
      {bio && <p>{bio}</p>}
      <button type="button" className="p100-text-link" onClick={() => { setDraft(bio); setBioMessage(""); }}>
        {t(bio ? "Edit bio" : "Add bio")}
      </button>
    </> : <form onSubmit={saveBio}>
      <label htmlFor="impact-bio">{t("Your bio")}</label>
      <textarea id="impact-bio" autoFocus rows={3} maxLength={impactBioLimit} value={draft}
        aria-describedby="impact-bio-visibility" disabled={savingBio} onChange={event => setDraft(event.target.value)} />
      <small id="impact-bio-visibility">{t("Visible to anyone with your shared profile link.")}</small>
      <div className="p100-actions">
        <button className="p100-primary" disabled={savingBio}>{t(savingBio ? "Saving…" : "Save bio")}</button>
        <button className="p100-back" type="button" disabled={savingBio} onClick={() => { setDraft(null); setBioMessage(""); }}>{t("Cancel")}</button>
      </div>
    </form>}
    {bioMessage && <small role="status">{t(bioMessage)}</small>}
  </>} actions={<div className="impact-portrait-actions">
    <p className="p100-muted">{t("Anyone with your link can see your name, profile photo, bio, community goal and stories shared publicly.")}</p>
    {url ? <div className="impact-portrait-sharing">
      <input aria-label={t("Public profile link")} value={url} readOnly onFocus={event => event.target.select()} />
      <div className="p100-actions">
        <button className="p100-primary" onClick={copy}>{t("Copy link")}</button>
        <a className="p100-secondary" href={url} target="_blank" rel="noreferrer">{t("View public profile")}</a>
        <button disabled={busy} className="p100-back" onClick={() => changeSharing("DELETE")}>{t("Turn off sharing")}</button>
      </div>
    </div> : bio === null ? (!busy && <button className="p100-secondary" onClick={() => setLoadAttempt(attempt => attempt + 1)}>{t("Try again")}</button>) : <button className="p100-primary" disabled={busy} onClick={() => changeSharing("POST")}>{t("Create shareable link")}</button>}
    {feedback && <p role="status">{t(feedback)}</p>}
    <Link className="p100-back" href={groupPath + "/history"}>{t("My private records")}</Link>
  </div>} storyAction={<Link className="p100-back" href={groupPath + "/forms"}>{t("Write an update")}</Link>} />;
}
