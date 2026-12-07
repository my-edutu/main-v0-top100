"use client";

import { useProject100Locale } from "./language";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { project100Path } from "@/lib/project100/impact/navigation";
import { isImpactDestination, type ImpactGroup } from "@/lib/project100/impact/types";
import { memberImpactEndpoint, memberImpactUrl, useProject100Reads } from "./impact-data";
import { Project100Page } from "./page-toolbar";
import { impactRequest } from "./shared";

export function JoinForm({ groups, children, continueToGiving = false }: { continueToGiving?: boolean; groups: ImpactGroup[]; children?: ReactNode }) {
  const { t, language } = useProject100Locale();
  const router = useRouter();
  const reads = useProject100Reads();
  const [country, setCountry] = useState("");
  const [groupId, setGroupId] = useState("");
  const [step, setStep] = useState<"country" | "state" | "confirm">("country");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const destinations = groups.filter(isImpactDestination);
  const countries = [...new Set(destinations.map(group => group.country))]
    .sort((left, right) => t(left).localeCompare(t(right), language));
  const countryGroups = destinations.filter(group => group.country === country)
    .sort((left, right) => (left.state ?? "").localeCompare(right.state ?? "", language));
  const requiresState = country === "Nigeria";
  const selected = requiresState ? countryGroups.find(group => group.id === groupId) : countryGroups[0];
  const totalSteps = requiresState ? 3 : 2;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");

    if (step === "country") {
      if (countryGroups.length) setStep(requiresState ? "state" : "confirm");
      return;
    }
    if (!selected) return;
    if (step === "state") {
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
      router.replace(`${project100Path}/groups/${result.groupId}/${continueToGiving ? "give" : "community?welcome=1"}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your group could not be joined.");
      setBusy(false);
    }
  }

  const back = step === "country" ? undefined : {
    label: t("Back"), disabled: busy, onClick: () => {
      setError("");
      setStep(step === "confirm" && requiresState ? "state" : "country");
    },
  };

  const form = (
    <form onSubmit={submit} className="p100-panel p100-choice">
      <p className="p100-kicker">{t("Step {current} of {total}", {
        current: step === "country" ? 1 : step === "state" ? 2 : totalSteps, total: totalSteps,
      })}</p>
      {step === "country" && <>
        <h2>{t("Which country would you like to support?")}</h2>
        <p className="p100-muted">{t("You can support any open community, wherever you live.")}</p>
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
      {step === "state" && <>
        <h2>{t("Where in Nigeria would you like to support?")}</h2>
        <div className="p100-form-grid">
          <label>
            {t("State or FCT")}
            <select required value={groupId} onChange={event => setGroupId(event.target.value)}>
              <option value="">{t("Choose a state or the FCT")}</option>
              {countryGroups.map(group => <option key={group.id} value={group.id}>{t(group.state ?? group.name)}</option>)}
            </select>
          </label>
        </div>
      </>}
      {step === "confirm" && selected && <>
        <h2>{t("Confirm your impact group")}</h2>
        <p className="p100-destination"><strong>{selected.state
          ? `${t(selected.state)} · ${t("Nigeria")}`
          : t("{country} Project100 community", { country: t(selected.country) })}</strong></p>
        <p className="p100-muted">
          {t("Your choice is permanent once you confirm. You’ll return to this group’s funding, projects and members whenever you open Project100.")}
        </p>
      </>}
      {error && <p className="p100-error" role="alert">{t(error)}</p>}
      <div className="p100-actions">
        <button className="p100-primary" disabled={busy || (step === "country" ? !countryGroups.length : !selected)}>
          {busy ? t("Confirming…") : step === "confirm" ? t("Confirm and join") : t("Continue")}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  );

  return <Project100Page title={t("Project100 Scholarship")} back={back}>{children}{form}</Project100Page>;
}
