"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { candidateStatusLabels, candidateSupportOptions, type CandidateRecord } from "@/lib/project100/impact/candidates";
import { project100Path } from "@/lib/project100/impact/navigation";
import {
  contributionStatus, documentAvailable, documentHref, impactCandidatesEndpoint, journeyRecordHref,
  type JourneyEntry, type RecordKey,
} from "@/lib/project100/impact/records";
import { impactMoney, type ImpactView } from "@/lib/project100/impact/types";
import { impactRequest, LoadState, shortDate } from "./shared";

export function Project100ImpactJourney({ groupPath, view, recordKey, serviceOnly = false }: {
  groupPath: string; view: ImpactView; recordKey?: RecordKey; serviceOnly?: boolean;
}) {
  const [data, setData] = useState<{ candidates?: CandidateRecord[]; entry?: JourneyEntry } | null>(null);
  const [error, setError] = useState("");
  const endpoint = recordKey ? documentHref("record", recordKey.source, recordKey.id) : impactCandidatesEndpoint;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    impactRequest(endpoint, { signal: controller.signal })
      .then(body => { if (!controller.signal.aborted) setData(body); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [endpoint, attempt]);

  const retry = () => { setError(""); setAttempt(value => value + 1); };
  if (recordKey) return (
    <>
      <Link className="p100-back" href={`${groupPath}/journey`}>All impact records</Link>
      <LoadState loading={!data && !error} error={error} retry={retry} />
      {data?.entry && <RecordCard entry={data.entry} groups={view.groups} expanded />}
    </>
  );

  const candidates = serviceOnly
    ? data?.candidates?.filter(record => documentAvailable("certificate", { source: "candidate", record }))
    : data?.candidates;

  return (
    <div className="p100-journey">
      {view.checkoutPreview && (!serviceOnly || Boolean(candidates?.length)) && (
        <p className="p100-fine">{serviceOnly ? "Local preview shows sample certificates." : "Local preview shows sample contributions and documents."}</p>
      )}
      {!serviceOnly && <section className="p100-journey-section" aria-labelledby="p100-journey-contributions">
        <h2 id="p100-journey-contributions">Contributions</h2>
        {view.contributions.length ? view.contributions.map(record => (
          <RecordCard key={record.id} entry={{ source: "contribution", record }} groups={view.groups} />
        )) : (
          <div className="p100-panel p100-choice p100-journey-panel">
            <p className="p100-muted">Your contributions and receipts will appear here.</p>
            <Link className="p100-secondary" href={`${groupPath}/support`}>Go to Give</Link>
          </div>
        )}
      </section>}
      <section className="p100-journey-section" aria-labelledby="p100-journey-candidates">
        <h2 id="p100-journey-candidates">{serviceOnly ? "Your service certificates" : "Candidate referrals"}</h2>
        <LoadState loading={!data && !error} error={error} retry={retry} />
        {candidates?.map(record => (
          <RecordCard key={record.id} entry={{ source: "candidate", record }} groups={view.groups} />
        ))}
        {candidates?.length === 0 && (serviceOnly ? (
          <div className="p100-panel p100-choice p100-journey-panel">
            <p className="p100-muted">Your Project100 impact certificate isn’t ready yet. It will be available here after your group completes its school support work and Project100 verifies your service.</p>
            <Link className="p100-primary" href={project100Path}>
              Go to Project100 Scholarship <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        ) : <p className="p100-muted">No candidate referrals yet.</p>)}
      </section>
    </div>
  );
}

function RecordCard({ entry, groups, expanded = false }: { entry: JourneyEntry; groups: ImpactView["groups"]; expanded?: boolean }) {
  const { id, group_id, created_at } = entry.record;
  const contribution = entry.source === "contribution";
  const group = groups.find(item => item.id === group_id);
  const location = group?.state ?? group?.country ?? "Project100 community";
  const date = entry.source === "contribution" ? entry.record.paid_at ?? created_at : entry.record.reviewed_at ?? created_at;
  const title = entry.source === "contribution" ? impactMoney(entry.record.amount_minor, entry.record.currency)
    : entry.record.stage === "delivered" ? "School support record" : "Candidate referral";
  const status = entry.source === "contribution" ? contributionStatus(entry.record) : candidateStatusLabels[entry.record.status];
  const receipt = documentAvailable("receipt", entry);
  const certificate = documentAvailable("certificate", entry);
  return (
    <article className="p100-panel p100-journey-panel">
      <div className="p100-journey-title">
        {expanded ? <h2>{title}</h2> : <h3>{title}</h3>}
        <span className="p100-status" data-current={receipt || certificate}>{status}</span>
      </div>
      <p className="p100-muted">{location} · {shortDate(date)}</p>
      {entry.source === "candidate" && <p className="p100-muted">{entry.record.support.map(value => candidateSupportOptions[value]).join(", ")}</p>}
      {expanded && <p className="p100-fine">Record reference <span className="p100-record-reference">{id}</span></p>}
      <div className="p100-journey-actions">
        {receipt && <a className="p100-secondary" href={documentHref("receipt", entry.source, id)}>Download receipt</a>}
        {certificate && <a className="p100-secondary" href={documentHref("certificate", entry.source, id)}>Download certificate</a>}
        {!expanded && <Link className="p100-back" href={journeyRecordHref(group_id, entry.source, id)}>View record</Link>}
      </div>
      {expanded && !contribution && !certificate && <p className="p100-fine">A certificate becomes available after Project100 verifies delivered support.</p>}
    </article>
  );
}
