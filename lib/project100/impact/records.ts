import { z } from "zod";
import { project100Path } from "./navigation";
import type { CandidateRecord } from "./candidates";
import type { ImpactContribution } from "./types";
import { isProject100CampaignClosed } from "./campaign";

export const recordKeySchema = z.object({ id: z.uuid(), source: z.enum(["contribution", "candidate"]) });
export type RecordKey = z.infer<typeof recordKeySchema>;
export const documentQuery = recordKeySchema.extend({ kind: z.enum(["record", "receipt", "certificate"]) });
export const impactDocumentsEndpoint = "/api/member/project100/impact/documents";
export const impactCandidatesEndpoint = "/api/member/project100/impact/candidates";
export type JourneyEntry =
  | { source: "contribution"; record: ImpactContribution }
  | { source: "candidate"; record: CandidateRecord };
export type RecordDocument = Exclude<z.infer<typeof documentQuery>["kind"], "record">;

export function documentHref(kind: RecordDocument | "record", source: RecordKey["source"], id: string) {
  return `${impactDocumentsEndpoint}?${new URLSearchParams({ kind, source, id })}`;
}

export function journeyRecordHref(groupId: string, source: RecordKey["source"], id: string) {
  return `${project100Path}/groups/${groupId}/journey/${source}/${id}`;
}

export function contributionStatus(record: ImpactContribution) {
  return record.status === "paid" && record.paid_at ? "Confirmed"
    : record.status === "needs_review" ? "Under review" : "Awaiting payment confirmation";
}

export function documentAvailable(kind: RecordDocument, entry: JourneyEntry, now = Date.now()) {
  if (entry.source === "contribution") {
    return kind === "receipt" && entry.record.status === "paid" && Boolean(entry.record.paid_at);
  }
  return kind === "certificate" && isProject100CampaignClosed(now)
    && entry.record.stage === "delivered" && entry.record.status === "verified" && Boolean(entry.record.reviewed_at);
}

export function candidateJourney(candidates: CandidateRecord[], now = Date.now()) {
  return {
    candidates,
    certificateIds: candidates.filter(record => documentAvailable("certificate", { source: "candidate", record }, now))
      .map(record => record.id),
  };
}
