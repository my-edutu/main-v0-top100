"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ImpactProfile } from "@/components/project100/impact-profile";
import type { ImpactGroup, ImpactView } from "@/lib/project100/impact/types";
import { project100CommunityName } from "@/lib/project100/impact/community-brand";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { useProject100Locale } from "./language";
import { impactRequest } from "./shared";

const endpoint = "/api/member/project100/impact/profile";

export function MyImpactProfile({ group, groupPath, view }: { group: ImpactGroup; groupPath: string; view: ImpactView }) {
  const { member } = useDashboardMember();
  const { t, language } = useProject100Locale();
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    impactRequest(endpoint, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setKey(data.key); })
      .catch(() => { if (!controller.signal.aborted) setFeedback("Couldn’t load sharing settings. Try again."); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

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
    name: member.name, avatar: member.avatarUrl ?? null, community: project100CommunityName(group),
    children: goal?.children ?? null, stories: view.updates,
  }} goalUnavailable={view.reportGoals == null} actions={<div className="impact-portrait-actions">
    <p className="p100-muted">{t("Anyone with your link can see your name, profile photo, community goal and stories shared publicly.")}</p>
    {url ? <div className="impact-portrait-sharing">
      <input aria-label={t("Public profile link")} value={url} readOnly onFocus={event => event.target.select()} />
      <div className="p100-actions">
        <button className="p100-primary" onClick={copy}>{t("Copy link")}</button>
        <a className="p100-secondary" href={url} target="_blank" rel="noreferrer">{t("View public profile")}</a>
        <button disabled={busy} className="p100-back" onClick={() => changeSharing("DELETE")}>{t("Turn off sharing")}</button>
      </div>
    </div> : <button className="p100-primary" disabled={busy} onClick={() => changeSharing("POST")}>{t("Create shareable link")}</button>}
    {feedback && <p role="status">{t(feedback)}</p>}
    <Link className="p100-back" href={groupPath + "/history"}>{t("My private records")}</Link>
  </div>} storyAction={<Link className="p100-back" href={groupPath + "/forms"}>{t("Write an update")}</Link>} />;
}
