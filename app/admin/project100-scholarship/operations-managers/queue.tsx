"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, LoaderCircle, RefreshCw, X } from "lucide-react";

type Application = {
  id: string; memberId: string; name: string; email: string; membershipStatus: string;
  groupId: string; groupName: string; country: string; state: string | null; groupActive: boolean;
  currentManager: string | null; experience: string; coordinationPlan: string;
  eligibilityPlan: string; impactPost: string; availability: string;
  commitments: Record<string, boolean>;
  status: "pending" | "approved" | "rejected" | "replaced"; whatsappInviteUrl: string | null;
  emailSentAt: string | null; emailError: string | null; emailAttempts: number; createdAt: string; decidedAt: string | null;
};

const endpoint = "/api/admin/project100/operations-managers";
const formLink = "/project100/operations-manager";

export function OperationsManagerQueue() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [inviteById, setInviteById] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [shareLink, setShareLink] = useState(formLink);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Could not load applications.");
      setApplications(body.applications as Application[]);
      setInviteById(previous => {
        const next = { ...previous };
        for (const application of body.applications as Application[]) {
          if (!(application.id in next) && application.whatsappInviteUrl) next[application.id] = application.whatsappInviteUrl;
        }
        return next;
      });
      setError("");
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Could not load applications.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setShareLink(new URL(formLink, window.location.origin).href);
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(formLink, window.location.origin).href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the link. You can copy it from the box below.");
    }
  }

  async function decide(application: Application, action: "approve" | "reject" | "resend-email") {
    const key = `${application.id}:${action}`;
    if (busy) return;
    setBusy(key);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, applicationId: application.id, ...(action === "approve" ? { whatsappInviteUrl: inviteById[application.id] ?? "" } : {}) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Could not save this decision.");
      if (action === "approve") setNotice(body.emailSent ? `${application.name} was appointed and the congratulations email was sent.` : `${application.name} was appointed. ${body.message || "The email could not be confirmed."}`);
      else if (action === "reject") setNotice("Application declined.");
      else setNotice(body.emailSent ? "Approval email sent again." : body.message || "Could not send the email.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this decision.");
    } finally {
      setBusy(null);
    }
  }

  const pending = applications.filter(application => application.status === "pending");
  const reviewed = applications.filter(application => application.status !== "pending");

  return <div className="space-y-5">
    <section className="admin-panel space-y-3 rounded-xl border p-4 sm:p-5" aria-labelledby="operations-manager-link-title">
      <div><h2 id="operations-manager-link-title" className="font-medium">Share the application</h2><p className="mt-1 text-sm leading-6 text-zinc-600">Applicants sign in first. The form only opens for a current Project100 community member.</p></div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input aria-label="Application link" readOnly value={shareLink} className="min-h-11 min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 text-sm" />
        <button type="button" onClick={() => void copyLink()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#171412] px-4 text-sm font-medium text-white">{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Copied" : "Copy form link"}</button>
      </div>
    </section>

    {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-medium">Waiting for review <span className="text-sm text-zinc-500">({pending.length})</span></h2><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium"><RefreshCw size={16} className={loading ? "animate-spin" : ""} />Refresh</button></div>
    {loading && applications.length === 0 && <p role="status" className="flex items-center gap-2 text-sm text-zinc-600"><LoaderCircle size={17} className="animate-spin" />Loading applications…</p>}
    {!loading && pending.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-zinc-600">There are no applications waiting for review.</p>}
    <div className="space-y-4">{pending.map(application => <article key={application.id} className="admin-panel min-w-0 space-y-4 rounded-xl border p-4 sm:p-5">
      <header className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start"><div className="min-w-0"><h3 className="break-words text-lg font-medium">{application.name}</h3><p className="break-all text-sm text-zinc-600">{application.email || "No email on account"}</p></div><div className="text-sm sm:text-right"><p className="font-medium">{application.groupName}</p><p className="text-zinc-600">{application.state ? `${application.state}, ` : ""}{application.country}</p></div></header>
      <dl className="grid gap-4 border-t pt-4 text-sm">
        <div><dt className="font-medium">Relevant experience and result</dt><dd className="mt-1 whitespace-pre-wrap leading-6 text-zinc-700">{application.experience}</dd></div>
        <div><dt className="font-medium">First 90 days: activities and fundraising plan</dt><dd className="mt-1 whitespace-pre-wrap leading-6 text-zinc-700">{application.coordinationPlan}</dd></div>
        <div><dt className="font-medium">Finding and checking eligible people fairly</dt><dd className="mt-1 whitespace-pre-wrap leading-6 text-zinc-700">{application.eligibilityPlan || "Not answered on this older application."}</dd></div>
        <div><dt className="font-medium">Sample impact post</dt><dd className="mt-1 whitespace-pre-wrap leading-6 text-zinc-700">{application.impactPost || "Not answered on this older application."}</dd></div>
        <div><dt className="font-medium">Weekly time and time zone · monthly progress plan</dt><dd className="mt-1 text-zinc-700">{application.availability}</dd></div>
      </dl>
      <section className="space-y-2" aria-label="Applicant commitments"><h4 className="text-sm font-medium">Agreed responsibilities</h4><ul className="grid gap-2 text-sm text-zinc-700 sm:grid-cols-2">{[
        ["fundraise", "Approved fundraising"], ["fair_selection", "Fair eligibility checks"], ["organise", "Organise activities"],
        ["regular_updates", "Regular truthful updates"], ["tag_top100", "Tag Top100 on impact posts"],
        ["photo_story_permission", "Get permission for photos and stories"], ["monthly_report", "Monthly progress update"],
      ].map(([key, label]) => <li key={key} className="flex items-center gap-2"><span aria-hidden="true" className={application.commitments?.[key] ? "text-emerald-700" : "text-stone-400"}>{application.commitments?.[key] ? "✓" : "—"}</span>{label}</li>)}</ul></section>
      {!application.groupActive && <p role="alert" className="text-sm text-rose-800">This community is inactive. The applicant cannot be appointed until it is active again.</p>}
      {application.currentManager && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">A manager is already appointed for this community. Approving this application will replace that appointment.</p>}
      <label className="grid gap-1.5 text-sm font-medium">Leaders’ WhatsApp group invite link
        <input type="url" inputMode="url" autoComplete="url" placeholder="https://chat.whatsapp.com/…" value={inviteById[application.id] ?? ""} onChange={event => setInviteById(previous => ({ ...previous, [application.id]: event.target.value }))} className="min-h-11 min-w-0 rounded-lg border border-stone-300 px-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500" />
        <span className="font-normal text-xs text-zinc-600">The selected manager will receive this link by email and on this page.</span>
      </label>
      <footer className="flex flex-col gap-2 border-t pt-3 sm:flex-row">
        <button type="button" disabled={Boolean(busy) || !application.groupActive} onClick={() => void decide(application, "approve")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#171412] px-4 text-sm font-medium text-white disabled:opacity-50"><Check size={16} />{busy === `${application.id}:approve` ? "Approving…" : "Approve and email invite"}</button>
        <button type="button" disabled={Boolean(busy)} onClick={() => void decide(application, "reject")} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium disabled:opacity-50"><X size={16} />Decline</button>
        <span className="self-center text-xs text-zinc-500">Applied {new Date(application.createdAt).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}</span>
      </footer>
    </article>)}</div>

    {reviewed.length > 0 && <section className="space-y-3 pt-3"><h2 className="text-lg font-medium">Appointments and past applications</h2><div className="divide-y rounded-xl border bg-white">{reviewed.map(application => <div key={application.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"><div className="min-w-0"><p className="break-words font-medium">{application.name} <span className="text-sm font-normal text-zinc-500">· {application.status}</span></p><p className="text-sm text-zinc-600">{application.groupName} · {application.state ? `${application.state}, ` : ""}{application.country}</p>{application.status === "approved" && <p className="mt-1 text-xs text-zinc-600">{application.emailSentAt ? "Approval email sent" : application.emailError || "Approval email pending"}</p>}</div>{application.status === "approved" && !application.emailSentAt && <button type="button" disabled={Boolean(busy)} onClick={() => void decide(application, "resend-email")} className="min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium disabled:opacity-50">{busy === `${application.id}:resend-email` ? "Sending…" : "Retry approval email"}</button>}</div>)}</div></section>}
  </div>;
}
