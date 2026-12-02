import { NextRequest, NextResponse } from "next/server";
import { getProject100Session } from "@/lib/project100/guest-server";
import { candidateRecordFields, type CandidateRecord } from "@/lib/project100/impact/candidates";
import { impactDocumentResponse, privateRecordHeaders } from "@/lib/project100/impact/documents";
import { documentAvailable, documentQuery, type JourneyEntry } from "@/lib/project100/impact/records";
import { checkDB, ImpactError, impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";
import type { ImpactContribution } from "@/lib/project100/impact/types";
import { SITE_URL } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id) throw new ImpactError("Authentication required.", 401);
    const memberId = session.user.id;
    const db = createAdminClient();
    const profile = await impactProfile(db, memberId);
    const { source, kind, id } = documentQuery.parse(Object.fromEntries(request.nextUrl.searchParams));
    let entry: JourneyEntry;
    let name = profile.full_name?.trim() || "Project100 member";
    if (source === "contribution") {
      const { data, error } = await db.from("project100_support_contributions")
        .select("id,group_id,amount_minor,currency,status,display_name,paid_at,created_at,donor_name")
        .eq("member_id", memberId).eq("id", id).maybeSingle();
      checkDB(error);
      if (!data) throw new ImpactError("Impact record not found.", 404);
      const { donor_name, ...record } = data;
      name = donor_name?.trim() || name;
      entry = { source, record: record as ImpactContribution };
    } else {
      const { data, error } = await db.from("project100_candidate_referrals").select(candidateRecordFields)
        .eq("member_id", memberId).eq("id", id).maybeSingle();
      checkDB(error);
      if (!data) throw new ImpactError("Impact record not found.", 404);
      entry = { source, record: data as unknown as CandidateRecord };
    }
    if (kind === "record") return NextResponse.json({ entry }, { headers: privateRecordHeaders });
    if (!documentAvailable(kind, entry)) throw new ImpactError("This document is not available for this record.", 409);
    const { data: group, error } = await db.from("project100_support_groups")
      .select("name").eq("id", entry.record.group_id).single();
    checkDB(error);
    return await impactDocumentResponse({
      kind, entry, name, groupName: group?.name ?? "Project100 community",
      origin: process.env.NODE_ENV === "development" ? request.nextUrl.origin : SITE_URL,
    });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
