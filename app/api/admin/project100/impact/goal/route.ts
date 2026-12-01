import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { communityGoalInput } from "@/lib/project100/impact/community";
import { checkDB, ImpactError, impactErrorResponse } from "@/lib/project100/impact/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";

const goalUpdate = z.strictObject({
  groupId: z.guid(),
  goal: communityGoalInput,
});

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  try {
    const groupId = z.guid().parse(request.nextUrl.searchParams.get("group"));
    const { data, error } = await createAdminClient()
      .from("project100_community_goals")
      .select("children,cost_minor,currency,target_minor,revision")
      .eq("group_id", groupId)
      .maybeSingle();
    checkDB(error);
    const goal = data && {
      children: data.children,
      costMinor: data.cost_minor,
      currency: data.currency,
      targetMinor: data.target_minor,
      revision: data.revision,
    };
    return NextResponse.json({ goal }, { headers: { "Cache-Control": "private, no-store" } });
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
    const { groupId, goal } = goalUpdate.parse(await request.json());
    const { error } = await createAdminClient().rpc("project100_admin_update_community_goal", {
      p_admin: auth.user.id,
      p_group: groupId,
      p_input: goal,
    });
    if (error?.code === "42501") throw new ImpactError("Administrator access required.", 403);
    if (error?.code === "P0001") throw new ImpactError("The saved goal changed. Refresh before making a correction.", 409);
    checkDB(error);
    return NextResponse.json({ saved: true });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
