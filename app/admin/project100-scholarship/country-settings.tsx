"use client";

import { useState } from "react";
import { IMPACT_COUNTRIES } from "@/lib/project100/impact/countries";
import { isImpactDestination, type ImpactGroup } from "@/lib/project100/impact/types";
import { impactRequest } from "@/app/dashboard/_components/project100/shared";

export function CountrySettings({ groups, reload }: { groups: ImpactGroup[]; reload: () => Promise<void> }) {
  const active = new Set(groups.filter(isImpactDestination).map(group => group.country));
  const missing = IMPACT_COUNTRIES.filter(country => !active.has(country));
  const open = [...active].filter(country => country !== "Nigeria").sort((a, b) => a.localeCompare(b));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function openMissingCountries() {
    setError("");
    setSaving(true);
    try {
      await impactRequest("/api/admin/project100/impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "countries", input: { countries: missing } }),
      });
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the country groups.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="p100-panel space-y-4">
    <h2>Open country groups</h2>
    {open.length ? <ul className="grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {open.map(country => <li key={country} className="min-w-0 border-b py-1.5">{country}</li>)}
    </ul> : <p>No country groups outside Nigeria are open.</p>}
    {missing.length > 0 && <div className="space-y-2">
      <p>{missing.length} of {IMPACT_COUNTRIES.length} country groups outside Nigeria still need to open.</p>
      <button type="button" className="p100-secondary" disabled={saving} onClick={openMissingCountries}>
        {saving ? "Opening groups…" : "Open all missing country groups"}
      </button>
    </div>}
    {error && <p className="p100-error" role="alert">{error}</p>}
  </section>;
}
