"use client";

import { useEffect, useState, type FormEvent } from "react";
import { project100JoinPath } from "@/lib/project100/guest-access";
import { impactRequest } from "@/app/dashboard/_components/project100/shared";

const endpoint = "/api/admin/project100/impact/referrals";
type Referral = { id: string; label: string; expires_at: string; max_uses: number; use_count: number; revoked_at: string | null };
const formatDate = new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" });

export function Project100ReferralLinks() {
  const [items, setItems] = useState<Referral[] | null>(null);
  const [label, setLabel] = useState("");
  const [maxUses, setMaxUses] = useState("25");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestFeedback, setGuestFeedback] = useState("");
  function load(signal?: AbortSignal) {
    return impactRequest(endpoint, { signal }).then(data => {
      if (!signal?.aborted) {
        setItems(data.referrals);
        setError("");
      }
    }).catch(() => {
      if (!signal?.aborted) setError("Could not load referral links. Try again.");
    });
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setCopied(false);
    setError("");
    try {
      const result = await impactRequest(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, maxUses: Number(maxUses) }),
      });
      const url = new URL(project100JoinPath, location.origin);
      url.hash = new URLSearchParams({ ref: result.code }).toString();
      setLink(url.href);
      setItems(previous => [result.referral, ...(previous ?? [])]);
      setLabel("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create a referral link.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError("");
    try {
      await impactRequest(endpoint, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      await load();
      setLink("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke the link.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setGuestFeedback("");
    setError("");
    try {
      await impactRequest(endpoint, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestEmail }),
      });
      setGuestFeedback("Guest access revoked.");
      setGuestEmail("");
    } catch (cause) {
      setGuestFeedback(cause instanceof Error ? cause.message : "Could not revoke guest access.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="p100-panel p100-choice" aria-labelledby="project100-referrals-title">
      <h2 id="project100-referrals-title">Guest referral links</h2>
      <p className="p100-muted">Invite people to Project100. Each link expires after 14 days. It can be revoked before it expires.</p>
      <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-end" onSubmit={create}>
        <label>Link label<input required maxLength={100} value={label} onChange={event => setLabel(event.target.value)} /></label>
        <label>Maximum guests<input required type="number" min={1} max={250} value={maxUses} onChange={event => setMaxUses(event.target.value)} /></label>
        <button className="p100-primary" disabled={busy}>Create link</button>
      </form>
      {link && (
        <div className="grid gap-2">
          <label>Share this link now<input readOnly value={link} onFocus={event => event.target.select()} /></label>
          <button type="button" className="p100-secondary justify-self-start" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setError("Copy the link from the field above."); }
          }}>{copied ? "Link copied" : "Copy link"}</button>
        </div>
      )}
      {error && <p className="p100-error" role="alert">{error}</p>}
      {!items && error && <button className="p100-secondary justify-self-start" onClick={() => void load()}>Reload links</button>}
      {Boolean(items?.length) && <ul className="divide-y divide-stone-200">
        {items?.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div>
            <strong>{item.label}</strong>
            <p className="p100-muted">{item.use_count} of {item.max_uses} used · {item.revoked_at ? "Revoked" : `Expires ${formatDate.format(new Date(item.expires_at))}`}</p>
          </div>
          {!item.revoked_at && <button className="p100-secondary" disabled={busy} onClick={() => void revoke(item.id)}>Revoke link</button>}
        </li>)}
      </ul>}
      <details className="border-t border-stone-200 pt-3">
        <summary className="cursor-pointer text-sm font-semibold">Revoke an existing guest’s access</summary>
        <form onSubmit={revokeGuest} className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label>Guest email<input required type="email" value={guestEmail} onChange={event => setGuestEmail(event.target.value)} /></label>
          <button className="p100-secondary" disabled={busy}>Revoke guest access</button>
        </form>
        {guestFeedback && <p className="mt-2 text-sm" role="status">{guestFeedback}</p>}
      </details>
    </section>
  );
}
