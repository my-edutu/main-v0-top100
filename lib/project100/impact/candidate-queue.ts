import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { candidateRecordFields, type CandidateReview, type CandidateStatus } from "./candidates";
import { checkDB } from "./server";

export async function loadCandidateQueue(filter: CandidateStatus, page: number) {
  const pageSize = 20;
  const start = page * pageSize;
  const { data, error } = await createAdminClient().from("project100_candidate_referrals")
    .select(`${candidateRecordFields},member_id,candidate_name,country,state,community,school,story,consent_source,consent_signature,consent_version,consent_at`)
    .eq("status", filter).order("created_at", { ascending: false }).order("id")
    .range(start, start + pageSize)
    .overrideTypes<CandidateReview[], { merge: false }>();
  checkDB(error);
  return { candidates: (data ?? []).slice(0, pageSize), nextPage: (data?.length ?? 0) > pageSize };
}
