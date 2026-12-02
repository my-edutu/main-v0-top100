"use client";

import { useProject100Locale } from "./language";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { project100Path } from "@/lib/project100/impact/navigation";
import type { ImpactGroup } from "@/lib/project100/impact/types";
import { memberImpactEndpoint, memberImpactUrl, useProject100Reads } from "./impact-data";
import { impactRequest } from "./shared";

export function JoinForm({ groups }: { groups: ImpactGroup[] }) {
  const { t, language } = useProject100Locale();
  const router = useRouter();
  const reads = useProject100Reads();
  const [country, setCountry] = useState("");
  const [groupId, setGroupId] = useState("");
  const [step, setStep] = useState<"country" | "region" | "confirm">("country");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const activeGroups = groups.filter(group => group.active);
  const countries = [...new Set(activeGroups.map(group => group.country))]
    .sort((left, right) => t(left).localeCompare(t(right), language));
  const regions = activeGroups.filter(group => group.country === country)
    .sort((left, right) => (left.state ?? left.name).localeCompare(right.state ?? right.name));
  const selected = regions.find(group => group.id === groupId);
  const requiresRegion = regions.length > 1 || regions.some(group => group.state);
  const totalSteps = requiresRegion ? 3 : 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");

    if (step === "country") {
      if (!regions.length) return;
      if (requiresRegion) {
        setStep("region");
      } else {
        setGroupId(regions[0].id);
        setStep("confirm");
      }
      return;
    }
    if (!selected) return;
    if (step === "region") {
      setStep("confirm");
      return;
    }

    setBusy(true);
    try {
      const result = await impactRequest(memberImpactEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", input: { groupId: selected.id } }),
      });
      reads.invalidate(() => true);
      void reads.load(memberImpactUrl(result.groupId));
      router.replace(`${project100Path}/groups/${result.groupId}/community?welcome=1`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your group could not be joined.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="p100-panel p100-choice">
      <p className="p100-kicker">{t("Step {current} of {total}", {
        current: step === "country" ? 1 : step === "region" ? 2 : totalSteps, total: totalSteps,
      })}</p>
      {step === "country" && <>
        <h2>{t("Which country would you like to support?")}</h2>
        <p className="p100-muted">{t("Choose where you want to make an impact.")}</p>
        <div className="p100-form-grid">
          <label>
            {t("Impact country")}
            <select required value={country} onChange={event => {
              setCountry(event.target.value);
              setGroupId("");
            }}>
              <option value="">{t("Select a country")}</option>
              {countries.map(name => <option key={name} value={name}>{t(name)}</option>)}
            </select>
          </label>
        </div>
      </>}
      {step === "region" && <>
        <h2>{t("Choose a state or group")}</h2>
        <p className="p100-muted">{t("You’re choosing where to support in {country}.", { country: t(country) })}</p>
        <div className="p100-form-grid">
          <label>
            {t("Impact state or group")}
            <select required value={groupId} onChange={event => setGroupId(event.target.value)}>
              <option value="">{t("Select a state or group")}</option>
              {regions.map(group => <option key={group.id} value={group.id}>{group.state ?? (language === "fr" ? t(group.country) : group.name)}</option>)}
            </select>
          </label>
        </div>
      </>}
      {step === "confirm" && selected && <>
        <h2>{t("Confirm your impact group")}</h2>
        <p className="p100-destination"><strong>{language === "fr" ? t(selected.state ?? selected.country) : selected.name}</strong>{selected.state && ` · ${t(selected.country)}`}</p>
        <p className="p100-muted">
          {t("Your choice is permanent once you confirm. You’ll return to this group’s funding, projects and members whenever you open Project100.")}
        </p>
      </>}
      {error && <p className="p100-error" role="alert">{t(error)}</p>}
      <div className="p100-actions">
        {step !== "country" && <button type="button" className="p100-secondary" disabled={busy} onClick={() => {
          setError("");
          setStep(step === "confirm" && requiresRegion ? "region" : "country");
        }}>{t("Back")}</button>}
        <button className="p100-primary" disabled={busy || (step === "country" ? !country : !selected)}>
          {busy ? t("Confirming…") : step === "confirm" ? t("Confirm and join") : t("Continue")}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
