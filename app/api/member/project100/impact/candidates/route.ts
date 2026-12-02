import { NextRequest, NextResponse } from "next/server";
import { getProject100Session } from "@/lib/project100/guest-server";
import { candidateRecordFields, candidateSubmissionSchema, type CandidateRecord } from "@/lib/project100/impact/candidates";
import { candidateJourney } from "@/lib/project100/impact/records";
import { checkDB, ImpactError, impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };

async function context(request: NextRequest) {
  const session = await getProject100Session(request);
  if (!session?.user.id) throw new ImpactError("Authentication required.", 401);
  const db = createAdminClient();
  const memberId = session.user.id;
  await impactProfile(db, memberId);
  return { db, memberId };
}

export async function GET(request: NextRequest) {
  try {
    const { db, memberId } = await context(request);
    const { data, error } = await db.from("project100_candidate_referrals").select(candidateRecordFields)
      .eq("member_id", memberId).order("created_at", { ascending: false }).limit(100);
    checkDB(error);
    return NextResponse.json(candidateJourney((data ?? []) as unknown as CandidateRecord[]), { headers });
  } catch (error) {
    return impactErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const { db, memberId } = await context(request);
    const input = candidateSubmissionSchema.parse(await request.json());
    const { data: existing, error: lookupError } = await db.from("project100_candidate_referrals")
      .select(candidateRecordFields).eq("member_id", memberId).eq("submission_id", input.submissionId).maybeSingle();
    checkDB(lookupError);
    if (existing) return NextResponse.json({ candidate: existing }, { headers });

    const { data: membership, error: membershipError } = await db.from("project100_support_memberships")
      .select("group_id,project100_support_groups!inner(active)").eq("member_id", memberId)
      .eq("group_id", input.groupId).eq("project100_support_groups.active", true).maybeSingle();
    checkDB(membershipError);
    if (!membership) throw new ImpactError("Join an active Project100 community to submit a candidate.", 403);

    const { data, error } = await db.from("project100_candidate_referrals").insert({
      submission_id: input.submissionId,
      member_id: memberId,
      group_id: input.groupId,
      candidate_name: input.candidateName,
      country: input.country,
      state: input.state || null,
      community: input.community,
      school: input.school,
      support: input.support,
      stage: input.stage,
      story: input.story || null,
      consent_source: input.consent.source,
      consent_signature: input.consent.signature,
      consent_version: input.consent.version,
    }).select(candidateRecordFields).single();
    if (error?.code === "23505") {
      const retry = await db.from("project100_candidate_referrals").select(candidateRecordFields)
        .eq("member_id", memberId).eq("submission_id", input.submissionId).single();
      checkDB(retry.error);
      return NextResponse.json({ candidate: retry.data }, { headers });
    }
    checkDB(error);
    return NextResponse.json({ candidate: data }, { status: 201, headers });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
