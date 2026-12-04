import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { candidateRecordFields, candidateStatusLabels } from "@/lib/project100/impact/candidates";
import { loadCandidateQueue } from "@/lib/project100/impact/candidate-queue";
import { checkDB, ImpactError, impactErrorResponse } from "@/lib/project100/impact/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "private, no-store" };
const review = z.strictObject({ id: z.uuid(), action: z.enum(["approve", "verify", "close"]) });
const statusFilter = z.enum(Object.keys(candidateStatusLabels) as (keyof typeof candidateStatusLabels)[]);

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  try {
    const page = z.coerce.number().int().min(0).max(10000).parse(request.nextUrl.searchParams.get("page") ?? 0);
    const filter = statusFilter.parse(request.nextUrl.searchParams.get("status") ?? "submitted");
    return NextResponse.json(await loadCandidateQueue(filter, page), { headers });
  } catch (error) {
    return impactErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  try {
    const { id, action } = review.parse(await request.json());
    const status = action === "approve" ? "approved" : action === "verify" ? "verified" : "declined";
    const update = createAdminClient().from("project100_candidate_referrals").update({
      status, reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(),
    }).eq("id", id);
    if (action === "approve") update.eq("status", "submitted").eq("stage", "planned");
    else if (action === "verify") update.or("status.eq.approved,and(status.eq.submitted,stage.eq.delivered)");
    else update.in("status", ["submitted", "approved"]);
    const { data, error } = await update.select(candidateRecordFields).maybeSingle();
    checkDB(error);
    if (!data) throw new ImpactError("This record changed or can no longer be reviewed. Reload the queue.", 409);
    return NextResponse.json({ candidate: data }, { headers });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
