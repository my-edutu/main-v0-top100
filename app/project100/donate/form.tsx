"use client";

import { useActionState, useState } from "react";
import { suggestedUsdAmounts } from "@/lib/project100/donation-amounts";
import { prepareDonation } from "./actions";
import styles from "./form.module.css";

export function DonationForm() {
  const [error, submit, pending] = useActionState(prepareDonation, "");
  const [amount, setAmount] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [credit, setCredit] = useState("private");
  return <form action={submit} className={styles.form}>
    <div className={styles.amount}>
      <label>Donation amount (USD)
        <input required type="number" inputMode="decimal" step=".01" min="1" max="1000000000"
          name="amount" value={amount} onChange={event => setAmount(event.target.value)} />
      </label>
      <div className={styles.suggestions} role="group" aria-label="Suggested amounts">
        {suggestedUsdAmounts.map(value => (
          <button key={value} type="button" aria-pressed={Number(amount) === Number(value)}
            onClick={() => setAmount(value)}>${value}</button>
        ))}
      </div>
    </div>
    <input type="hidden" name="currency" value="USD" />
    <label>Your name<input name="name" autoComplete="name" minLength={2} maxLength={100} required /></label>
    <label>Receipt email<input name="email" autoComplete="email" type="email" maxLength={254} required /></label>
    <label>Organisation name (optional)<input name="organisation" autoComplete="organization" maxLength={120} value={organisation} onChange={e => {
      setOrganisation(e.target.value);
      if (!e.target.value.trim() && credit === "public") setCredit("private");
    }} /></label>
    <label>How should we credit your donation?<select name="credit" value={credit} onChange={e => setCredit(e.target.value)}>
      <option value="private">Keep my name private</option>
      <option value="group">Share the credited name with my community</option>
      {organisation.trim() && <option value="public">Allow public credit for my organisation</option>}
    </select></label>
    <p>After payment, we’ll email your receipt. You can reply with your organisation’s logo and permission to use it.</p>
    {error && <p role="alert">{error}</p>}
    <button disabled={pending}>{pending ? "Continuing…" : "Continue to community donation →"}</button>
  </form>;
}
