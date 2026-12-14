"use client";
import { suggestedUsdAmounts } from "@/lib/project100/donation-amounts";
import { useDonationDraft } from "./donation-draft-context";
import { useProject100Locale } from "./language";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type {
  ImpactCurrency,
  ImpactGroup,
} from "@/lib/project100/impact/types";
import { normalizeProject100Decimal } from "./messages";
import { journeyRecordHref } from "@/lib/project100/impact/records";
import { project100Path } from "@/lib/project100/impact/navigation";
import { contributionSchema } from "@/lib/project100/impact/validation";
import { impactRequest } from "./shared";
import { ContributionSuccess } from "./contribution-receipt";
export function ContributionForm({
  group,
  enabled,
  preview = false,
  onConfirmed,
}: {
  group: ImpactGroup;
  enabled: boolean;
  preview?: boolean;
  onConfirmed: () => Promise<void>;
}) {
  const draft = useDonationDraft();
  const { t, money } = useProject100Locale();
  const groupPath = `${project100Path}/groups/${group.id}`;
  const location = t(group.state ?? group.country);
  const [currency, setCurrency] = useState<ImpactCurrency>(preview ? (draft?.currency ?? (group.country === "Nigeria" ? "NGN" : "USD")) : "USD");
  const [publicCredit, setPublicCredit] = useState(draft?.credit === "public");
  const [amount, setAmount] = useState(draft?.currency === currency ? draft.amount : "");
  const [attribution, setAttribution] = useState<"personal" | "organisation">(
      draft?.organisation ? "organisation" : "personal",
    ),
    [organisation, setOrganisation] = useState(draft?.organisation ?? ""),
    [anonymous, setAnonymous] = useState(draft ? draft.credit === "private" : true);
  const [reviewAmount, setReviewAmount] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paidId, setPaidId] = useState<string | null>(null);
  const review = reviewAmount !== null;
  const reservation = useRef<{ signature: string; key: string } | null>(null);
  const submitting = useRef(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const hasReviewed = useRef(false);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
    else if (hasReviewed.current) amountField.current?.focus();
  }, [review]);

  const input = {
    groupId: group.id,
    ...(draft ? { donorName: draft.name, receiptEmail: draft.email } : {}),
    amount: normalizeProject100Decimal(amount),
    currency,
    attribution,
    ...(attribution === "organisation" ? { organisation } : {}),
    anonymous,
    ...(attribution === "organisation" && !anonymous && publicCredit ? { publicCredit: true } : {}),
  };
  function reserveKey() {
    const signature = JSON.stringify(input),
      storageKey = `project100-checkout:${group.id}`;
    if (reservation.current?.signature !== signature) {
      let saved: { signature: string; key: string } | null = null;
      try {
        saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      } catch {
        /* storage may be unavailable */
      }
      reservation.current =
        saved?.signature === signature && /^[a-f0-9-]{36}$/i.test(saved.key)
          ? saved
          : { signature, key: crypto.randomUUID() };
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(reservation.current));
      } catch {
        /* in-memory retry key remains stable */
      }
    }
    return reservation.current!.key;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    const idempotencyKey = reserveKey();
    const parsed = contributionSchema.safeParse({ ...input, idempotencyKey });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your contribution.");
      return;
    }
    if (!review) {
      hasReviewed.current = true;
      setReviewAmount(parsed.data.amountMinor);
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const body = await impactRequest("/api/member/project100/impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          input: { ...input, idempotencyKey },
        }),
      });
      if (body.status === "paid" && typeof body.contributionId === "string") {
        setPaidId(body.contributionId);
        try {
          sessionStorage.removeItem(`project100-checkout:${group.id}`);
        } catch {
          /* optional */
        }
        await onConfirmed();
      } else if (typeof body.checkoutUrl === "string") {
        try {
          sessionStorage.setItem(
            `project100-checkout:${group.id}`,
            JSON.stringify({
              ...reservation.current,
              contributionId: body.contributionId,
            }),
          );
        } catch {
          /* The server still retains the checkout reservation. */
        }
        window.location.assign(body.checkoutUrl);
      } else
        throw new Error(
          "Checkout did not open. Your contribution has not been confirmed.",
        );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Checkout could not open.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (paidId)
    return <ContributionSuccess preview={preview} receiptHref={journeyRecordHref(group.id, "contribution", paidId)} />;
  if (!group.active || !enabled)
    return (
      <section className="p100-give-message">
        <h2>{t("Contributions unavailable")}</h2>
        <p className="p100-muted">
          {group.active ? t("Online checkout is currently unavailable.") : t("This community is closed to new contributions.")}
        </p>
      </section>
    );
  const suggestions =
    currency === "NGN"
      ? ["1000", "2500", "5000", "10000"]
      : suggestedUsdAmounts;
  const submitLabel = !review ? "Review contribution" : preview ? "Confirm contribution" : "Continue to payment";
  return (
    <form onSubmit={submit} className="p100-give-form" aria-busy={busy}>
      {draft && <p>{t("Receipt email")}: {draft.email} · <Link href="/project100/donate">{t("Edit donation details")}</Link></p>}
      {!review ? (
        <>
          <div className="p100-give-amount">
            <div className="p100-give-fields">
              <label>
                {t("Your amount")}{!preview && " (USD)"}
                <input
                  ref={amountField}
                  required
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("Enter an amount")}
                  aria-describedby="p100-currency-help"
                />
              </label>
              {preview && <label>
                {t("Currency")}
                <select value={currency} onChange={(e) => {
                  setCurrency(e.target.value === "USD" ? "USD" : "NGN");
                  setAmount("");
                }}>
                  <option value="NGN">NGN</option>
                  <option value="USD">USD</option>
                </select>
              </label>}
            </div>
            <p id="p100-currency-help" className="p100-fine">
              {currency === "NGN" ? t("Minimum ₦1,000.") : t("Minimum $1.")}
            </p>
            <div className="p100-suggestions" role="group" aria-label={t("Suggested amounts")}>
              {suggestions.map((a) => (
                <button key={a} type="button" aria-pressed={amount === a} onClick={() => setAmount(a)}>
                  {money(Number(a) * 100, currency)}
                </button>
              ))}
            </div>
          </div>
          <fieldset>
            <legend>{t("Credit this contribution to")}</legend>
            <div className="p100-radio-row">
              <label>
                <input
                  type="radio"
                  name="attribution"
                  checked={attribution === "personal"}
                  onChange={() => setAttribution("personal")}
                />
                {t("Me personally")}
              </label>
              <label>
                <input
                  type="radio"
                  name="attribution"
                  checked={attribution === "organisation"}
                  onChange={() => setAttribution("organisation")}
                />
                {t("My organisation")}
              </label>
            </div>
          </fieldset>
          {attribution === "organisation" && (
            <label className="p100-give-organisation">
              {t("Organisation name")}
              <input
                required
                maxLength={120}
                value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                placeholder={t("e.g. Top100 Africa Future Leaders")}
              />
            </label>
          )}
          {attribution === "organisation" && !anonymous && <label className="p100-checkbox">
            <input type="checkbox" checked={publicCredit} onChange={event => setPublicCredit(event.target.checked)} />
            <span>{t("Allow Project100 to publicly acknowledge our organisation.")}</span>
          </label>}
          <label className="p100-checkbox">
            <input
              type="checkbox"
              checked={anonymous}
              aria-labelledby="p100-credit-anonymous"
              aria-describedby="p100-credit-visibility"
              onChange={(e) => setAnonymous(e.target.checked)}
            />
            <span>
              <span id="p100-credit-anonymous">{t("Give anonymously")}</span>
              <span className="p100-fine" id="p100-credit-visibility">
                {anonymous ? t("Your amount appears under “Anonymous supporter”.") : t("The group sees the credited name and amount.")}
              </span>
            </span>
          </label>
        </>
      ) : (
        <section className="p100-give-review" aria-labelledby="p100-give-review-heading">
          <h2 id="p100-give-review-heading" ref={reviewHeading} tabIndex={-1}>{t("Review your contribution")}</h2>
          <p className="p100-give-total">{money(reviewAmount, currency)}</p>
          <dl>
            <div>
              <dt>{t("Destination")}</dt>
              <dd>{location}</dd>
            </div>
            <div>
              <dt>{t("Credited to")}</dt>
              <dd>{anonymous ? t("Anonymous supporter") : attribution === "organisation" ? organisation : t("You")}</dd>
            </div>
            {input.publicCredit && <div><dt>{t("Public supporter listing")}</dt><dd>{organisation}</dd></div>}
          </dl>
        </section>
      )}
      {error && (
        <p role="alert" className="p100-error">
          {t(error)}
        </p>
      )}
      <div className="p100-give-actions">
        {review && preview && <p className="p100-fine">{t("Preview only. No payment will be taken.")}</p>}
        {review && !preview && <p className="p100-fine">{t("Enter the same USD amount and receipt email on the payment page. You can choose your payment currency there.")}</p>}
        <button type="submit" className="p100-primary p100-give-cta" disabled={busy}>
          {busy ? t("Processing…") : t(submitLabel)}
          {!busy && <ArrowRight size={17} aria-hidden="true" />}
        </button>
        {review ? (
          <button
            type="button"
            className="p100-give-link"
            onClick={() => {
              setReviewAmount(null);
              setError("");
            }}
            disabled={busy}
          >
            {t("Edit details")}
          </button>
        ) : (
          <Link className="p100-give-link" href={`${groupPath}/support#p100-confirmed-contributions`}>
            {t("See who gave")} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      {error.includes("expired") && (
        <button
          type="button"
          className="p100-text-button"
          onClick={() => {
            reservation.current = null;
            try {
              sessionStorage.removeItem(`project100-checkout:${group.id}`);
            } catch {
              /* optional */
            }
            setError("");
            setReviewAmount(null);
          }}
        >
          {t("Start a new contribution")}
        </button>
      )}
    </form>
  );
}
