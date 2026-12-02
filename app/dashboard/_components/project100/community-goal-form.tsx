"use client";

import { useProject100Locale } from "./language";
import { useState, type FormEvent } from "react";
import { communityGoalInput, type CommunityGoal } from "@/lib/project100/impact/community";
import type { ImpactCurrency } from "@/lib/project100/impact/types";
import { normalizeProject100Decimal } from "./messages";

type GoalFormInput = { children: string; cost: string; currency: ImpactCurrency; revision: number };
export function CommunityGoalForm({ goal, currency: defaultCurrency, busy, onCancel, onSave }: {
  goal: CommunityGoal | null;
  currency: ImpactCurrency;
  busy: boolean;
  onCancel?: () => void;
  onSave: (input: GoalFormInput) => void;
}) {
  const { t, money } = useProject100Locale();
  const [input, setInput] = useState<GoalFormInput>({
    children: goal ? String(goal.children) : "",
    cost: goal ? (goal.costMinor / 100).toFixed(2) : "",
    currency: goal?.currency ?? defaultCurrency,
    revision: goal?.revision ?? 0,
  });
  const [error, setError] = useState("");
  const normalizedInput = { ...input, cost: normalizeProject100Decimal(input.cost) };
  const parsed = communityGoalInput.safeParse(normalizedInput);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    onSave(normalizedInput);
  }

  return (
    <form className="p100-choice" onSubmit={submit}>
      <div className="p100-form-grid">
        <label>{t("Number of children")}
          <input type="number" required min="1" max="1000" step="1" value={input.children}
            onChange={event => setInput({ ...input, children: event.target.value })} />
        </label>
        <label>{t("Cost per child")}
          <input inputMode="decimal" required value={input.cost}
            onChange={event => setInput({ ...input, cost: event.target.value })} />
        </label>
        <label>{t("Currency")}
          <select value={input.currency} onChange={event => setInput({ ...input, currency: event.target.value === "NGN" ? "NGN" : "USD" })}>
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
          </select>
        </label>
      </div>
      <p className="p100-muted" aria-live="polite">
        {parsed.success ? <>{t("Total goal")} <strong>{money(parsed.data.targetMinor, input.currency)}</strong></> : t("Cost per child × number of children")}
      </p>
      {error && <p className="p100-error" role="alert">{t(error)}</p>}
      <div className="p100-actions">
        <button type="submit" className="p100-primary" disabled={busy}>{busy ? t("Saving…") : t("Save goal")}</button>
        {onCancel && <button type="button" className="p100-secondary" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>}
      </div>
    </form>
  );
}
