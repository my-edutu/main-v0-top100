"use client";

import { useProject100Locale } from "./language";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import Image from "@/components/safe-image";
import { candidateStatusLabels, candidateSupportOptions, type CandidateRecord } from "@/lib/project100/impact/candidates";
import { project100Path } from "@/lib/project100/impact/navigation";
import {
  contributionStatus, documentAvailable, documentHref, impactCandidatesEndpoint, journeyRecordHref,
  type JourneyEntry, type RecordKey,
} from "@/lib/project100/impact/records";
import type { ImpactView } from "@/lib/project100/impact/types";
import { Project100CertificateButton } from "./certificate-button";
import { ContributionReceipt } from "./contribution-receipt";
import { ImpactRequestError, impactRequest, LoadState } from "./shared";

export function Project100ImpactJourney({ groupPath, view, recordKey, serviceOnly = false, canGive = false }: {
  groupPath: string; view: ImpactView; recordKey?: RecordKey; serviceOnly?: boolean; canGive?: boolean;
}) {
  const { t } = useProject100Locale();
  const [data, setData] = useState<{ candidates?: CandidateRecord[]; certificateIds?: string[]; entry?: JourneyEntry } | null>(null);
  const [failure, setFailure] = useState<{ message: string; status?: number } | null>(null);
  const endpoint = recordKey ? documentHref("record", recordKey.source, recordKey.id) : impactCandidatesEndpoint;
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    impactRequest(endpoint, { signal: controller.signal })
      .then(body => { if (!controller.signal.aborted) setData(body); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setFailure({
          message: cause instanceof Error ? cause.message : "Project100 could not load.",
          status: cause instanceof ImpactRequestError ? cause.status : undefined,
        });
      });
    return () => controller.abort();
  }, [endpoint, attempt]);

  const error = failure?.message ?? "";
  const retry = () => { setFailure(null); setAttempt(value => value + 1); };
  if (recordKey && failure?.status === 404) return (
    <section className="p100-panel p100-choice">
      <h2>{t(recordKey.source === "contribution" ? "Receipt unavailable" : "Record unavailable")}</h2>
      <p className="p100-muted">{t("We couldn’t find this record in your impact history.")}</p>
      <Link className="p100-primary" href={`${groupPath}/history`}>{t("View my impact records")}</Link>
    </section>
  );

  if (recordKey) return (
    <>
      <LoadState loading={!data && !error} error={error} retry={retry} />
      {data?.entry && <RecordCard entry={data.entry} groups={view.groups} expanded preview={view.checkoutPreview} />}
    </>
  );

  const candidates = serviceOnly
    ? data?.candidates?.filter(record => data.certificateIds?.includes(record.id))
    : data?.candidates;

  return (
    <div className="p100-journey">
      {view.checkoutPreview && (!serviceOnly || Boolean(candidates?.length)) && (
        <p className="p100-fine">{serviceOnly ? t("Local preview shows sample certificates.") : t("Local preview shows sample contributions and documents.")}</p>
      )}
      {!serviceOnly && <section className="p100-journey-section" aria-labelledby="p100-journey-contributions">
        <h2 id="p100-journey-contributions">{t("Contributions")}</h2>
        {view.contributions.length ? view.contributions.map(record => (
          <RecordCard key={record.id} entry={{ source: "contribution", record }} groups={view.groups} />
        )) : (
          <div className="p100-contributions-empty">
            <div className="p100-contributions-empty-copy">
              <h3>{t("No contributions yet")}</h3>
              <p className="p100-muted">{t("Your receipts will appear here after each confirmed contribution.")}</p>
            </div>
            <Image className="p100-contributions-empty-art" src="/project100/illustrations/empty-receipts.svg"
              alt="" width={156} height={124} unoptimized />
            <Link className="p100-primary" href={`${groupPath}/${canGive ? "give" : "support"}`}>
              {t(canGive ? "Make a contribution" : "Go to Give")} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>}
      <section className="p100-journey-section" aria-labelledby="p100-journey-candidates">
        <h2 id="p100-journey-candidates">{serviceOnly ? t("Your service certificates") : t("Candidate referrals")}</h2>
        <LoadState loading={!data && !error} error={error} retry={retry} />
        {candidates?.map(record => (
          <RecordCard key={record.id} entry={{ source: "candidate", record }} groups={view.groups} serviceOnly={serviceOnly} />
        ))}
        {candidates?.length === 0 && (serviceOnly ? (
          <div className="p100-panel p100-choice p100-journey-panel">
            <p className="p100-muted">{t("Service certificates appear here after the campaign ends and Project100 verifies your service.")}</p>
            <Link className="p100-primary" href={project100Path}>
              {t("Go to Project100 Scholarship")} <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        ) : <p className="p100-muted">{t("No candidate referrals yet.")}</p>)}
      </section>
      {!serviceOnly && Boolean(data?.certificateIds?.length) && (
        <Link className="p100-secondary p100-journey-certificates" href={`${project100Path}/certificates`}>
          {t("Your service certificates")} <ArrowRight size={17} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function RecordCard({ entry, groups, expanded = false, preview, serviceOnly = false }: {
  entry: JourneyEntry; groups: ImpactView["groups"]; expanded?: boolean; preview?: boolean; serviceOnly?: boolean;
}) {
  const { t, money, date } = useProject100Locale();
  const { id, group_id, created_at } = entry.record;
  const contribution = entry.source === "contribution";
  const group = groups.find(item => item.id === group_id);
  const location = t(group?.state ?? group?.country ?? "Project100 community");
  const recordedAt = entry.source === "contribution" ? entry.record.paid_at ?? created_at : entry.record.reviewed_at ?? created_at;
  const title = entry.source === "contribution" ? money(entry.record.amount_minor, entry.record.currency)
    : t(entry.record.stage === "delivered" ? "School support record" : "Candidate referral");
  const status = t(entry.source === "contribution" ? contributionStatus(entry.record) : candidateStatusLabels[entry.record.status]);
  const receipt = documentAvailable("receipt", entry);
  if (expanded && entry.source === "contribution" && receipt)
    return <ContributionReceipt record={entry.record} location={location} preview={preview} />;

  const summary = (
    <>
      <div className="p100-journey-title">
        {expanded ? <h2>{title}</h2> : <h3>{title}</h3>}
        <span className="p100-status" data-current={receipt || entry.record.status === "verified"}>{status}</span>
      </div>
      <p className="p100-muted">{location} · {date(recordedAt)}</p>
    </>
  );

  if (contribution && !expanded) return (
    <article className="p100-journey-contribution">
      <div>{summary}</div>
      <Link className="p100-back p100-journey-receipt-link" href={journeyRecordHref(group_id, "contribution", id)}>
        {t(receipt ? "View receipt" : "View record")} <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );

  return (
    <article className="p100-panel p100-journey-panel">
      {summary}
      {entry.source === "candidate" && <p className="p100-muted">{entry.record.support.map(value => t(candidateSupportOptions[value])).join(", ")}</p>}
      {expanded && <p className="p100-fine">{t("Record reference")} <span className="p100-record-reference">{id}</span></p>}
      {!expanded && <div className="p100-journey-actions">
        {serviceOnly && entry.source === "candidate" && <Project100CertificateButton className="p100-secondary" id={id} />}
        <Link className="p100-back" href={journeyRecordHref(group_id, entry.source, id)}>{t("View record")}</Link>
      </div>}
      {expanded && contribution && !receipt && <p className="p100-fine">{t("Your receipt will appear here after payment is confirmed.")}</p>}
    </article>
  );
}
