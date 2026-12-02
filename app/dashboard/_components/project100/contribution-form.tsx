"use client";
import { useProject100Locale } from "./language";
import { useRef, useState } from "react";
import Link from "next/link";
import type {
  ImpactCurrency,
  ImpactGroup,
} from "@/lib/project100/impact/types";
import { normalizeProject100Decimal } from "./messages";
import { journeyRecordHref } from "@/lib/project100/impact/records";
import { project100Path } from "@/lib/project100/impact/navigation";
import { contributionSchema } from "@/lib/project100/impact/validation";
import { impactRequest } from "./shared";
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
  const { t, money } = useProject100Locale();
  const groupPath = `${project100Path}/groups/${group.id}`;
  const location = t(group.state ?? group.country);
  const [currency, setCurrency] = useState<ImpactCurrency>(group.country === "Nigeria" ? "NGN" : "USD");
  const [amount, setAmount] = useState("");
  const [attribution, setAttribution] = useState<"personal" | "organisation">(
      "personal",
    ),
    [organisation, setOrganisation] = useState(""),
    [anonymous, setAnonymous] = useState(false);
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paidId, setPaidId] = useState<string | null>(null);
  const reservation = useRef<{ signature: string; key: string } | null>(null);
  const submitting = useRef(false);
  const input = {
    groupId: group.id,
    amount: normalizeProject100Decimal(amount),
    currency,
    attribution,
    ...(attribution === "organisation" ? { organisation } : {}),
    anonymous,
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
      setReview(true);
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
    return (
      <section className="p100-panel p100-confirmed p100-give-confirmed" role="status">
        <h2>{preview ? t("Test contribution recorded") : t("Contribution confirmed")}</h2>
        <p>{preview ? t("Your sample receipt is ready in your impact journey.") : t("Your contribution supports {location}.", { location })}</p>
        <Link
          className="p100-primary"
          href={journeyRecordHref(group.id, "contribution", paidId)}
        >
          {t("View my receipt")}
        </Link>
      </section>
    );
  if (!group.active || !enabled)
    return (
      <section className="p100-panel p100-choice">
        <h2>{t("Contributions unavailable")}</h2>
        <p className="p100-muted">
          {group.active ? t("Online checkout is currently unavailable.") : t("This community is closed to new contributions.")}
        </p>
      </section>
    );
  const suggestions =
    currency === "NGN"
      ? ["1000", "2500", "5000", "10000"]
      : ["1", "5", "10", "25"];
  const parsed = contributionSchema.safeParse({
    ...input,
    idempotencyKey: "00000000-0000-4000-8000-000000000001",
  });
  const displayAmount = parsed.success ? money(parsed.data.amountMinor, currency) : amount;
  return (
    <form onSubmit={submit} className="p100-panel p100-contribution p100-give-form">
      <div className="p100-give-intro">
        <h2>{review ? t("Review your contribution") : t("Give what you can")}</h2>
        {!review && <Link className="p100-give-list-link" href={`${groupPath}/support#p100-confirmed-contributions`}>{t("See who gave")}</Link>}
        {preview && <p className="p100-muted">{t("Local preview uses simulated payments.")}</p>}
      </div>
      {!review ? (
        <>
          <div className="p100-give-amount">
            <div className="p100-give-fields">
              <label>
                {t("Your amount")}
                <input
                  required
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("Enter an amount")}
                  aria-describedby="p100-currency-help"
                />
              </label>
              <label>
                {t("Currency")}
                <select value={currency} onChange={(e) => {
                  setCurrency(e.target.value === "USD" ? "USD" : "NGN");
                  setAmount("");
                }}>
                  <option value="NGN">NGN</option>
                  <option value="USD">USD</option>
                </select>
              </label>
            </div>
            <p id="p100-currency-help" className="p100-fine">
              {currency === "NGN" ? t("Minimum ₦1,000.") : t("Minimum $1. Bachs shows any local currency conversion before you pay.")}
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
            <label>
              {t("Organisation name")}
              <input
                required
                maxLength={120}
                value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                placeholder={t("e.g. Top100 Africa Future Leaders")}
              />
              <span className="p100-fine">
                {t("The confirmed support will be credited to this organisation.")}
              </span>
            </label>
          )}
          <label className="p100-checkbox">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
            />
            <span>
              {t("Give anonymously")}
              <span className="p100-fine">
                {anonymous ? t("Your amount appears under “Anonymous supporter”.") : t("Your chosen name and amount appear in the group’s list.")}
              </span>
            </span>
          </label>
        </>
      ) : (
        <dl className="p100-review">
          <div>
            <dt>{t("Contribution")}</dt>
            <dd>
              {displayAmount}
            </dd>
          </div>
          <div>
            <dt>{t("Credited to")}</dt>
            <dd>
              {anonymous
                ? t("Anonymous supporter")
                : attribution === "organisation"
                  ? organisation
                  : t("You")}
            </dd>
          </div>
          <div>
            <dt>{t("Destination")}</dt>
            <dd>{location}</dd>
          </div>
          <div>
            <dt>{t("Purpose")}</dt>
            <dd>{t("Project100 education support")}</dd>
          </div>
        </dl>
      )}
      {error && (
        <p role="alert" className="p100-error">
          {t(error)}
        </p>
      )}
      <div className="p100-actions">
        {review && (
          <button
            type="button"
            className="p100-secondary"
            onClick={() => {
              setReview(false);
              setError("");
            }}
            disabled={busy}
          >
            {t("Edit details")}
          </button>
        )}
        <button className="p100-primary p100-give-cta" disabled={busy}>
          {busy ? t("Processing…") : !review ? t("Continue to give") : preview ? t("Simulate contribution") : t("Give {amount} with Bachs", { amount: displayAmount })}
        </button>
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
            setReview(false);
          }}
        >
          {t("Start a new contribution")}
        </button>
      )}
      <p className="p100-fine">
        {t("We count your contribution once payment is confirmed.")}
      </p>
    </form>
  );
}
