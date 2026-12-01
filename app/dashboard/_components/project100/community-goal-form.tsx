"use client";

import { useState, type FormEvent } from "react";
import { communityGoalInput, type CommunityGoal } from "@/lib/project100/impact/community";
import { impactMoney, type ImpactCurrency } from "@/lib/project100/impact/types";

type GoalFormInput = { children: string; cost: string; currency: ImpactCurrency; revision: number };
export function CommunityGoalForm({ goal, currency: defaultCurrency, busy, onCancel, onSave }: {
  goal: CommunityGoal | null;
  currency: ImpactCurrency;
  busy: boolean;
  onCancel?: () => void;
  onSave: (input: GoalFormInput) => void;
}) {
  const [input, setInput] = useState<GoalFormInput>({
    children: goal ? String(goal.children) : "",
    cost: goal ? (goal.costMinor / 100).toFixed(2) : "",
    currency: goal?.currency ?? defaultCurrency,
    revision: goal?.revision ?? 0,
  });
  const [error, setError] = useState("");
  const parsed = communityGoalInput.safeParse(input);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    onSave(input);
  }

  return (
    <form className="p100-choice" onSubmit={submit}>
      <div className="p100-form-grid">
        <label>Number of children
          <input type="number" required min="1" max="1000" step="1" value={input.children}
            onChange={event => setInput({ ...input, children: event.target.value })} />
        </label>
        <label>Cost per child
          <input inputMode="decimal" required value={input.cost}
            onChange={event => setInput({ ...input, cost: event.target.value })} />
        </label>
        <label>Currency
          <select value={input.currency} onChange={event => setInput({ ...input, currency: event.target.value === "NGN" ? "NGN" : "USD" })}>
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
          </select>
        </label>
      </div>
      <p className="p100-muted" aria-live="polite">
        {parsed.success ? <>Total goal <strong>{impactMoney(parsed.data.targetMinor, input.currency)}</strong></> : "Cost per child × number of children"}
      </p>
      {error && <p className="p100-error" role="alert">{error}</p>}
      <div className="p100-actions">
        <button type="submit" className="p100-primary" disabled={busy}>{busy ? "Saving…" : "Save goal"}</button>
        {onCancel && <button type="button" className="p100-secondary" disabled={busy} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
