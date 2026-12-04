"use client";

import { useState } from "react";
import { AFRICAN_APPLICANT_COUNTRIES } from "@/lib/dashboard/top100-moment-countries";
import { isImpactDestination, type ImpactGroup } from "@/lib/project100/impact/types";
import { impactRequest } from "@/app/dashboard/_components/project100/shared";

type Ranking = { year: number; countries: { country: string; count: number }[] };
const options = AFRICAN_APPLICANT_COUNTRIES.filter(country => country !== "Nigeria");
const endpoint = "/api/admin/project100/impact";

export function CountrySettings({ groups, reload }: { groups: ImpactGroup[]; reload: () => Promise<void> }) {
  const active = groups.filter(group => group.country !== "Nigeria" && isImpactDestination(group)).map(group => group.country);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [pending, setPending] = useState<"ranking" | "save" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const added = draft?.filter(country => country && !active.includes(country)) ?? [];
  const removed = active.filter(country => draft && !draft.includes(country));

  async function showSuggestions() {
    setPending("ranking");
    setError("");
    try {
      setRanking(await impactRequest(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ranking" }),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load country suggestions.");
    } finally {
      setPending(null);
    }
  }

  async function save() {
    setPending("save");
    setError("");
    try {
      await impactRequest(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "countries", input: { countries: draft } }),
      });
      await reload();
      setDraft(null);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the country groups.");
    } finally {
      setPending(null);
    }
  }

  return <section className="p100-panel space-y-4">
    <h2>{draft ? "Choose six country groups" : "Open country groups"}</h2>
    {draft === null ? <>
      {active.length ? <ul className="grid grid-cols-2 gap-x-5 gap-y-2 text-sm">
        {active.map(country => <li key={country} className="min-w-0 border-b py-1.5">{country}</li>)}
      </ul> : <p>No country groups outside Nigeria are open.</p>}
      <button className="p100-secondary" onClick={() => {
        setDraft(Array.from({ length: 6 }, (_, i) => active[i] ?? ""));
        setError("");
        setSaved(false);
      }}>Change countries</button>
      {saved && <p className="p100-success" role="status">Country groups saved.</p>}
    </> : <>
      <div className="p100-form-grid">
        {draft.map((country, index) => <label key={index}>Country {index + 1}
          <select value={country} disabled={pending !== null} onChange={event => {
            setDraft(draft.map((value, i) => i === index ? event.target.value : value));
            setError("");
          }}>
            <option value="">Choose a country</option>
            {options.map(option => <option key={option} disabled={option !== country && draft.includes(option)}>{option}</option>)}
          </select>
        </label>)}
      </div>
      {ranking ? <div className="space-y-2 border-y py-3">
        <p className="text-sm font-medium">African countries outside Nigeria with the most awardees in {ranking.year}</p>
        {ranking.countries.length > 0 && <ul className="text-sm">
          {ranking.countries.map(row => <li key={row.country}>{row.country} · {row.count} {row.count === 1 ? "awardee" : "awardees"}</li>)}
        </ul>}
        {ranking.countries.length === 6 ?
          <button className="p100-secondary" disabled={pending !== null} onClick={() => setDraft(ranking.countries.map(row => row.country))}>Fill with these countries</button> :
          <p className="p100-muted">Fewer than six countries have awardee records this year. Choose the six groups above.</p>}
      </div> : <button className="p100-text-button" disabled={pending !== null} onClick={showSuggestions}>
        {pending === "ranking" ? "Loading suggestions…" : "Suggest countries using this year’s awardee counts"}
      </button>}
      {added.length > 0 && <p className="text-sm">Saving opens {added.join(", ")} for new members and contributions.</p>}
      {removed.length > 0 && <p className="text-sm">Saving closes {removed.join(", ")} to new members and contributions. Earlier contributions stay on record.</p>}
      {error && <p className="p100-error" role="alert">{error}</p>}
      <div className="p100-actions">
        <button className="p100-primary" disabled={pending !== null || (!added.length && !removed.length) || draft.includes("") || new Set(draft).size !== 6}
          onClick={save}>{pending === "save" ? "Saving…" : "Save country groups"}</button>
        <button className="p100-secondary" disabled={pending !== null} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
      </div>
    </>}
  </section>;
}
