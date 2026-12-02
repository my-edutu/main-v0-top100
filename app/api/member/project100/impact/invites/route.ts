import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import { getProject100Session, newProject100Token, project100PrivateHeaders, project100TokenHash } from "@/lib/project100/guest-server";
import { checkDB, impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id) {
      return NextResponse.json({ message: "Authentication required." }, { status: 401 });
    }
    const db = createAdminClient();
    const memberId = session.user.id;
    await impactProfile(db, memberId);
    const limit = await checkRateLimit({ identifier: `project100-member-invites:${memberId}`, maxRequests: 10, windowSeconds: 86400 });
    if (!limit.success) return createRateLimitResponse(limit);

    const code = newProject100Token();
    const { data, error } = await db.from("project100_referral_codes").insert({
      created_by: memberId,
      label: "Member invitation",
      max_uses: 1,
      token_hash: project100TokenHash(code),
    }).select("expires_at").single();
    checkDB(error);
    return NextResponse.json({ code, expiresAt: data!.expires_at }, { status: 201, headers: project100PrivateHeaders });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
