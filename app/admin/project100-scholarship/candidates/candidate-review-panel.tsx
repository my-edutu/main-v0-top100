"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "../../components/PageHeader";
import { impactRequest, LoadState, shortDate } from "@/app/dashboard/_components/project100/shared";
import {
  candidateConsentSources, candidateConsentStatement, candidateStatusLabels,
  candidateSupportOptions, type CandidateReview, type CandidateStatus,
} from "@/lib/project100/impact/candidates";
import "@/app/dashboard/_components/project100/impact.css";

const endpoint = "/api/admin/project100/impact/candidates";
type ReviewAction = "approve" | "verify" | "close";
const filters: Record<CandidateStatus, string> = {
  submitted: "Awaiting review", approved: "Approved referrals", verified: "Verified support", declined: "Closed",
};

type Queue = { candidates: CandidateReview[]; nextPage: boolean };

export default function CandidateReviewPanel({ initialResult }: { initialResult: Queue | null }) {
  const [filter, setFilter] = useState<CandidateStatus>("submitted");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(initialResult);
  const [error, setError] = useState(initialResult ? "" : "Could not load the referral queue.");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    impactRequest(`${endpoint}?status=${filter}&page=${page}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [filter, page, attempt]);

  function reload() {
    setResult(null);
    setError("");
    setAttempt(value => value + 1);
  }
  async function review(id: string, action: ReviewAction) {
    setSaving(id);
    setError("");
    setMessage("");
    try {
      const response = await impactRequest(endpoint, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }),
      });
      setMessage(candidateStatusLabels[response.candidate.status as CandidateStatus]);
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update that record.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="p100 p100-admin space-y-5">
      <PageHeader title="Candidate referrals" description="Review consent before approving a referral. Verify support after checking delivery evidence."
        actions={<Link className="p100-secondary" href="/admin/project100-scholarship">Back to Project100</Link>} />
      <label className="block max-w-xs">Review queue
        <select disabled={Boolean(saving)} value={filter} onChange={event => {
          reload();
          setPage(0);
          setFilter(event.target.value as CandidateStatus);
        }}>
          {Object.entries(filters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {message && <p role="status">{message}</p>}
      <LoadState loading={!result && !error} error={error} retry={reload} />
      {result?.candidates.length === 0 && <p className="p100-muted">No referrals in this queue.</p>}
      {result?.candidates.map(candidate => (
        <article className="p100-panel space-y-4" key={candidate.id}>
          <div>
            <h2>{candidate.candidate_name}</h2>
            <p className="p100-muted">{[candidate.community, candidate.state, candidate.country].filter(Boolean).join(", ")}</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="p100-fine">School</dt><dd>{candidate.school}</dd></div>
            <div><dt className="p100-fine">School support</dt><dd>{candidate.support.map(value => candidateSupportOptions[value]).join(", ")}</dd></div>
            <div><dt className="p100-fine">Reported at submission</dt><dd>{candidate.stage === "delivered" ? "Support already provided" : "Support needed or planned"}</dd></div>
            <div><dt className="p100-fine">Submitted</dt><dd>{shortDate(candidate.created_at)}</dd></div>
          </dl>
          {candidate.story && <p className="whitespace-pre-wrap break-words">{candidate.story}</p>}
          <details>
            <summary className="cursor-pointer font-semibold">Signed consent attestation</summary>
            <p className="mt-2">{candidateConsentSources[candidate.consent_source]} · {candidate.consent_signature} · {shortDate(candidate.consent_at)}</p>
            <p className="p100-fine break-all">Submitting member ID {candidate.member_id}</p>
            {candidate.consent_version === 1 && <p className="p100-muted">{candidateConsentStatement}</p>}
          </details>
          {(candidate.status === "submitted" || candidate.status === "approved") && (
            <div className="p100-actions">
              {candidate.status === "submitted" && candidate.stage === "planned" ? (
                <button className="p100-primary" disabled={Boolean(saving)} onClick={() => void review(candidate.id, "approve")}>Approve referral</button>
              ) : (
                <button className="p100-primary" disabled={Boolean(saving)} onClick={() => void review(candidate.id, "verify")}>Verify delivery and issue certificate</button>
              )}
              <button className="p100-secondary" disabled={Boolean(saving)} onClick={() => void review(candidate.id, "close")}>Close referral</button>
            </div>
          )}
        </article>
      ))}
      {(page > 0 || result?.nextPage) && (
        <div className="p100-actions">
          <button className="p100-secondary" disabled={page === 0 || Boolean(saving)} onClick={() => { reload(); setPage(page - 1); }}>Previous page</button>
          <button className="p100-secondary" disabled={!result?.nextPage || Boolean(saving)} onClick={() => { reload(); setPage(page + 1); }}>Next page</button>
        </div>
      )}
    </div>
  );
}
