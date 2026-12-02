import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { candidateSubmissionSchema, type CandidateRecord } from "@/lib/project100/impact/candidates";
import { impactDocumentResponse, privateRecordHeaders } from "@/lib/project100/impact/documents";
import { candidateJourney, documentAvailable, documentQuery, type JourneyEntry } from "@/lib/project100/impact/records";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { demoProject100Groups } from "./project100-groups";
import type { DemoDashboardStore } from "./store";

const json = (body: object, status = 200) => Response.json(body, { status, headers: privateRecordHeaders });

export async function demoProject100Candidates(request: NextRequest, store: DemoDashboardStore) {
  const referrals = store.project100Referrals ??= new Map<string, CandidateRecord>();
  if (request.method === "GET") return json(candidateJourney(Array.from(referrals.values()).reverse().slice(0, 100)));
  if (request.method !== "POST") return json({ message: "Method not allowed." }, 405);
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const parsed = candidateSubmissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ message: parsed.error.issues[0]?.message }, 400);
  const { groupId, submissionId, stage, support } = parsed.data;
  const existing = referrals.get(submissionId);
  if (existing) return json({ candidate: existing });
  if (store.project100Membership?.group_id !== groupId) return json({ message: "Join this community to submit a candidate." }, 403);
  // Keep only the record shown in the preview journey, with no candidate or consent details in memory.
  const candidate: CandidateRecord = {
    id: randomUUID(), group_id: groupId, stage, support, status: "submitted", created_at: new Date().toISOString(), reviewed_at: null,
  };
  referrals.set(submissionId, candidate);
  return json({ candidate }, 201);
}

export async function demoProject100Documents(request: NextRequest, store: DemoDashboardStore) {
  if (request.method !== "GET") return json({ message: "Method not allowed." }, 405);
  const parsed = documentQuery.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ message: "Choose an impact record." }, 400);
  const { kind, source, id } = parsed.data;
  let entry: JourneyEntry;
  if (source === "contribution") {
    const record = store.project100Payments?.find(payment => payment.contribution.id === id)?.contribution;
    if (!record) return json({ message: "Impact record not found." }, 404);
    entry = { source, record };
  } else {
    const record = Array.from(store.project100Referrals?.values() ?? []).find(candidate => candidate.id === id);
    if (!record) return json({ message: "Impact record not found." }, 404);
    entry = { source, record };
  }
  if (kind === "record") return json({ entry });
  if (!documentAvailable(kind, entry)) return json({ message: "This document is not available for this record." }, 409);
  const group = demoProject100Groups.find(group => group.id === entry.record.group_id);
  const groupName = group?.state ?? group?.country ?? "Project100 community";
  const origin = new URL(request.url);
  const host = request.headers.get("host");
  if (host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) origin.host = host;
  return impactDocumentResponse({ kind, entry, name: store.profile.name, groupName, origin: origin.origin, preview: true });
}
