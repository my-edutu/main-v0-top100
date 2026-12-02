"use client";

import { useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import Image from "@/components/safe-image";
import { isProject100Token, project100JoinPath } from "@/lib/project100/guest-access";
import { useProject100Locale } from "./language";
import { impactRequest, ImpactRequestError } from "./shared";

export function MemberInvite({ preview }: { preview?: boolean }) {
  const { t, language, date } = useProject100Locale();
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [manual, setManual] = useState("");
  const pending = useRef(false);

  async function resolveLink() {
    const url = new URL(project100JoinPath, window.location.origin);
    if (language === "fr") url.searchParams.set("lang", "fr");
    if (preview) return url.href;
    let current = invite;
    if (!current || Date.parse(current.expiresAt) <= Date.now()) {
      const result = await impactRequest("/api/member/project100/impact/invites", {
        method: "POST", signal: AbortSignal.timeout(15000),
      });
      if (!isProject100Token(result.code) || !Number.isFinite(Date.parse(result.expiresAt))) throw new Error();
      current = { code: result.code, expiresAt: result.expiresAt };
      setInvite(current);
    }
    url.hash = new URLSearchParams({ ref: current.code }).toString();
    return url.href;
  }

  async function send(action: "copy" | "share") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    setManual("");
    try {
      const link = resolveLink();
      // Start the clipboard write inside the tap, even if the server is still issuing the code.
      if (action === "copy" && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([new ClipboardItem({
            "text/plain": link.then(url => new Blob([url], { type: "text/plain" })),
          })]);
          setFeedback("Link copied.");
          return;
        } catch { /* Try plain text, then offer manual selection. */ }
      }
      const url = await link;
      if (action === "share" && navigator.share) {
        try { await navigator.share({ title: t("Project100 Scholarship"), url }); return; }
        catch (cause) { if (cause instanceof Error && cause.name === "AbortError") return; }
      }
      if (action === "copy") {
        try { await navigator.clipboard.writeText(url); setFeedback("Link copied."); return; }
        catch { /* The browser may require manual copying. */ }
      }
      setManual(url);
    } catch (cause) {
      setFeedback(cause instanceof ImpactRequestError && cause.status === 429
        ? "You’ve reached today’s invite limit. Try again tomorrow." : "Couldn’t create an invite. Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="p100-member-invite">
    <Image src="/project100/illustrations/community-notice.svg" alt="" width={120} height={80} unoptimized />
    <h2>{t("Invite someone to Project100")}</h2>
    <p>{t("Invite someone to your community. They can join by verifying their email.")}</p>
    {preview && <small>{t("Preview link opens local guest sign-up. Member accounts share a referral code.")}</small>}
    <div className="p100-actions">
      <button type="button" className="p100-primary" disabled={busy} onClick={() => send("copy")}>
        {feedback === "Link copied." ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        {t("Copy link")}
      </button>
      <button type="button" className="p100-secondary p100-invite-share" aria-label={t("Share link")} title={t("Share link")}
        disabled={busy} onClick={() => send("share")}><Share2 size={18} aria-hidden="true" /></button>
    </div>
    {manual && <>
      <label>{t("Your invitation link")}<input readOnly value={manual} onFocus={e => e.target.select()} /></label>
      <a className="p100-back" href={`mailto:?subject=${encodeURIComponent(t("Project100 Scholarship"))}&body=${encodeURIComponent(manual)}`}>{t("Share by email")}</a>
    </>}
    {invite && <>
      <small>{t("One guest · Expires {date}", { date: date(invite.expiresAt) })}</small>
      <button className="p100-back" disabled={busy} onClick={() => { setInvite(null); setManual(""); setFeedback("Copy or share to invite another person."); }}>
        {t("Create another invite")}
      </button>
    </>}
    {feedback && <p role="status">{t(feedback)}</p>}
  </section>;
}
