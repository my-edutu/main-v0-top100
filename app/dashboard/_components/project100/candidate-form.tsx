"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  candidateConsentSchema, candidateConsentSources, candidateConsentStatement, candidateConsentVersion,
  candidateSubmissionSchema, candidateSupportOptions, type CandidateRecord,
} from "@/lib/project100/impact/candidates";
import { impactCandidatesEndpoint, journeyRecordHref } from "@/lib/project100/impact/records";
import type { ImpactGroup } from "@/lib/project100/impact/types";
import { Project100StepProgress } from "../../project100-step-progress";
import { impactRequest } from "./shared";

const stepLabels = ["Consent", "Candidate", "School support", "Story"];
const stepTitles = ["Confirm consent", "Candidate details", "School support", "Candidate’s story"];
const supportStatuses = { planned: "Support needed or planned", delivered: "Support already provided" } as const;
const candidateDetailsSchema = candidateSubmissionSchema.pick({ candidateName: true, country: true, state: true, community: true, school: true });
const schoolSupportSchema = candidateSubmissionSchema.pick({ stage: true, support: true });
const storyPrompt = "Turn these anonymised notes into a short, factual school-support story. Say what the barrier to schooling was, what support was provided or is planned, and what is still unknown. Keep the child’s dignity and privacy. Preserve verified facts and flag gaps. Do not invent details, quotes or outcomes.";

type ConsentSource = keyof typeof candidateConsentSources;
type SupportStage = keyof typeof supportStatuses;
type SupportOption = keyof typeof candidateSupportOptions;

export function Project100CandidateForm({ group, groupPath, preview }: {
  group: ImpactGroup; groupPath: string; preview?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [consent, setConsent] = useState<{ source: ConsentSource | ""; signature: string; accepted: boolean }>({ source: "", signature: "", accepted: false });
  const [details, setDetails] = useState({ candidateName: "", country: group.country, state: group.state ?? "", community: "", school: "" });
  const [stage, setStage] = useState<SupportStage | "">("");
  const [support, setSupport] = useState<SupportOption[]>([]);
  const [story, setStory] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [promptFeedback, setPromptFeedback] = useState("");
  const [result, setResult] = useState<CandidateRecord | null>(null);
  const key = useRef<string | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const promptField = useRef<HTMLTextAreaElement>(null);
  const consentInput = { ...consent, version: candidateConsentVersion };
  const lastStep = step === stepTitles.length - 1;

  function moveToStep(next: number) {
    setError("");
    setStep(next);
    requestAnimationFrame(() => stepHeading.current?.focus());
  }

  function updateDetail(field: keyof typeof details, value: string) {
    setDetails(current => ({ ...current, [field]: value }));
  }

  async function copyStoryPrompt() {
    try {
      await navigator.clipboard.writeText(storyPrompt);
      setPromptFeedback("Prompt copied.");
    } catch {
      promptField.current?.select();
      setPromptFeedback("Copy the selected text.");
    }
  }

  async function submit() {
    key.current ??= crypto.randomUUID();
    const parsed = candidateSubmissionSchema.safeParse({
      submissionId: key.current, groupId: group.id, consent: consentInput,
      ...details, stage, support, story,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the candidate details.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response: { candidate: CandidateRecord } = await impactRequest(impactCandidatesEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data),
      });
      setResult(response.candidate);
      requestAnimationFrame(() => confirmationHeading.current?.focus());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The candidate could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (lastStep) {
      void submit();
      return;
    }
    const parsed = step === 0 ? candidateConsentSchema.safeParse(consentInput)
      : step === 1 ? candidateDetailsSchema.safeParse(details)
      : schoolSupportSchema.safeParse({ stage, support });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the details and continue.");
      return;
    }
    moveToStep(step + 1);
  }

  if (result) return (
    <section className="p100-candidate-flow p100-journey-panel">
      <h2 ref={confirmationHeading} tabIndex={-1}>{preview ? "Sample candidate submitted" : "Candidate submitted"}</h2>
      <p className="p100-muted">Track the review in your Impact journey.</p>
      <div className="p100-actions">
        <Link className="p100-primary" href={journeyRecordHref(group.id, "candidate", result.id)}>View my record</Link>
        <Link className="p100-secondary" href={`${groupPath}/give`}>Contribute to {group.state ?? group.country}</Link>
      </div>
    </section>
  );

  return (
    <section className="p100-candidate-flow" aria-labelledby="p100-candidate-step">
      <header className="p100-candidate-step">
        <Project100StepProgress steps={stepLabels} step={step} label="Referral progress" />
        <h2 id="p100-candidate-step" ref={stepHeading} tabIndex={-1}>{stepTitles[step]}</h2>
      </header>
      <form className="p100-candidate-form" onSubmit={advance}>
        {step === 0 && <>
          <p className="p100-muted">The Project100 review team receives this referral privately. Have permission in place before you share a child’s details.</p>
          <CandidatePicker label="Who gave consent?" placeholder="Choose a source" options={candidateConsentSources}
            value={consent.source} onSelect={source => setConsent(current => ({ ...current, source }))} />
          <label className="p100-checkbox p100-candidate-consent">
            <input type="checkbox" name="accepted" checked={consent.accepted} required
              onChange={event => setConsent(current => ({ ...current, accepted: event.target.checked }))} />
            <span>{candidateConsentStatement}</span>
          </label>
          <label>Your full name as signature
            <input name="signature" value={consent.signature} minLength={2} maxLength={120} autoComplete="name" required
              onChange={event => setConsent(current => ({ ...current, signature: event.target.value }))} />
          </label>
        </>}
        {step === 1 && <>
          <label>Candidate’s name
            <input name="candidateName" value={details.candidateName} maxLength={120} autoComplete="off" required
              onChange={event => updateDetail("candidateName", event.target.value)} />
          </label>
          <div className="p100-candidate-fields">
            <label>Country
              <input name="country" value={details.country} maxLength={90} required onChange={event => updateDetail("country", event.target.value)} />
            </label>
            <label><span>State or region <span className="p100-fine">(optional)</span></span>
              <input name="state" value={details.state} maxLength={90} onChange={event => updateDetail("state", event.target.value)} />
            </label>
          </div>
          <label>Local community
            <input name="community" value={details.community} maxLength={120} required onChange={event => updateDetail("community", event.target.value)} />
          </label>
          <label>Proposed or current school
            <input name="school" value={details.school} maxLength={160} required onChange={event => updateDetail("school", event.target.value)} />
          </label>
        </>}
        {step === 2 && <>
          <CandidatePicker label="Support status" placeholder="Choose a status" options={supportStatuses} value={stage} onSelect={setStage} />
          <fieldset className="p100-candidate-options">
            <legend>What support is needed or was provided?</legend>
            {(Object.keys(candidateSupportOptions) as SupportOption[]).map(option => (
              <label className="p100-checkbox" key={option}>
                <input type="checkbox" name="support" value={option} checked={support.includes(option)} onChange={event => {
                  const checked = event.target.checked;
                  setSupport(current => checked ? [...current, option] : current.filter(item => item !== option));
                }} />
                {candidateSupportOptions[option]}
              </label>
            ))}
          </fieldset>
        </>}
        {lastStep && <>
          <label><span>Story <span className="p100-fine">(optional)</span></span>
            <textarea name="story" value={story} disabled={busy} rows={5} maxLength={2000}
              placeholder="What has kept the child out of school? How would this support help?" onChange={event => setStory(event.target.value)} />
          </label>
          <details className="p100-story-guide">
            <summary>Use AI to edit your story</summary>
            <p>Use the prompt with anonymised notes. Leave out names, schools, addresses and other identifying details. Check the facts before submitting.</p>
            <textarea ref={promptField} rows={5} readOnly aria-label="AI writing prompt" value={storyPrompt} />
            <div className="p100-actions">
              <button className="p100-text-button" type="button" onClick={() => void copyStoryPrompt()}>Copy prompt</button>
              <span className="p100-fine" role="status">{promptFeedback}</span>
            </div>
          </details>
        </>}
        {error && <p className="p100-error" role="alert">{error}</p>}
        <div className="p100-candidate-actions">
          {step > 0 && <button className="p100-secondary" type="button" disabled={busy} onClick={() => moveToStep(step - 1)}>Back</button>}
          <button className="p100-primary" type="submit" disabled={busy}>{busy ? "Submitting…" : lastStep ? "Submit candidate" : "Continue"}</button>
        </div>
      </form>
    </section>
  );
}

function CandidatePicker<Value extends string>({ label, placeholder, options, value, onSelect }: {
  label: string;
  placeholder: string;
  options: Readonly<Record<Value, string>>;
  value: Value | "";
  onSelect: (value: Value) => void;
}) {
  const id = useId();
  return (
    <div className="p100-candidate-picker-field">
      <span id={`${id}-label`}>{label}</span>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="p100-candidate-picker-trigger" aria-labelledby={`${id}-label ${id}-value`}>
            <span id={`${id}-value`}>{value ? options[value] : placeholder}</span>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </DialogTrigger>
        <DialogContent className="p100-candidate-picker" aria-describedby={undefined}>
          <div className="p100-candidate-picker-inner">
            <DialogTitle>{label}</DialogTitle>
            <ul className="p100-candidate-picker-options">
              {(Object.keys(options) as Value[]).map(option => (
                <li key={option}>
                  <DialogClose asChild>
                    <button type="button" aria-pressed={value === option} onClick={() => onSelect(option)}>
                      {options[option]}
                      {value === option && <Check size={18} aria-hidden="true" />}
                    </button>
                  </DialogClose>
                </li>
              ))}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
