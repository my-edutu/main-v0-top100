import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getProject100Session } from "@/lib/project100/guest-server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { communityAction, leaderGoalError } from "@/lib/project100/impact/community";
import type { Project100WelcomeView } from "@/lib/project100/impact/community-brand";
import { checkDB, ImpactError, impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";

function checkCommunityDB(error: { code?: string; message?: string } | null) {
  if (error?.code === "42501") throw new ImpactError(
    error.message === leaderGoalError ? leaderGoalError : "Join this community to access its shared tools.", 403,
  );
  if (error?.code === "P0001") throw new ImpactError(error.message ?? "This change could not be saved.", 409);
  checkDB(error);
}

async function context(request: NextRequest) {
  const session = await getProject100Session(request);
  if (!session?.user.id) throw new ImpactError("Authentication required.", 401);
  const memberId = session.user.id;
  const db = createAdminClient();
  await impactProfile(db, memberId);
  return { db, memberId };
}

export async function GET(request: NextRequest) {
  try {
    const { db, memberId } = await context(request);
    const groupId = z.guid().nullable().parse(request.nextUrl.searchParams.get("group"));
    const headers = { "Cache-Control": "private, no-store" };
    if (!groupId) {
      const [welcome, membership] = await Promise.all([
        db.rpc("project100_community_snapshot", { p_member: memberId, p_group: null }),
        db.from("project100_support_memberships")
          .select("community:project100_support_groups(id,slug,country,state)")
          .eq("member_id", memberId).maybeSingle()
          .overrideTypes<{ community: Project100WelcomeView["community"] }, { merge: false }>(),
      ]);
      checkCommunityDB(welcome.error);
      checkDB(membership.error);
      return NextResponse.json({
        completed: welcome.data?.completed === true,
        community: membership.data?.community ?? null,
      } satisfies Project100WelcomeView, { headers });
    }
    const { data, error } = await db.rpc("project100_community_snapshot", { p_member: memberId, p_group: groupId });
    checkCommunityDB(error);
    return NextResponse.json(data, { headers });
  } catch (error) {
    return impactErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const { db, memberId } = await context(request);
    const input = communityAction.parse(await request.json());
    const { error } = await db.rpc("project100_community_action", {
      p_member: memberId,
      p_group: "groupId" in input ? input.groupId : null,
      p_action: input.action,
      p_input: input.action === "set-goal" ? input.goal : input,
    });
    checkCommunityDB(error);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
