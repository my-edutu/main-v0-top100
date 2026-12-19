import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getProject100Session } from "@/lib/project100/guest-server";
import { impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";

const applicationInput = z.strictObject({
  groupId: z.guid(),
  experience: z.string().trim().min(20).max(2000),
  coordinationPlan: z.string().trim().min(50).max(2500),
  eligibilityPlan: z.string().trim().min(30).max(2500),
  impactPost: z.string().trim().min(20).max(1200),
  availability: z.string().trim().min(5).max(300),
  commitments: z.strictObject({
    fundraise: z.literal(true),
    fair_selection: z.literal(true),
    organise: z.literal(true),
    regular_updates: z.literal(true),
    tag_top100: z.literal(true),
    photo_story_permission: z.literal(true),
    monthly_report: z.literal(true),
  }),
});

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function memberContext(request: NextRequest) {
  const session = await getProject100Session(request);
  if (!session?.user.id) return null;
  const db = createAdminClient();
  const profile = await impactProfile(db, session.user.id);
  return { db, memberId: session.user.id, profile };
}

export async function GET(request: NextRequest) {
  try {
    const context = await memberContext(request);
    if (!context) return response({ message: "Sign in to your Project100 account to continue." }, 401);
    const { db, memberId } = context;
    const [membership, applications] = await Promise.all([
      db.from("project100_support_memberships")
        .select("group_id,community:project100_support_groups!inner(id,name,country,state,active)")
        .eq("member_id", memberId).maybeSingle(),
      db.from("project100_operations_manager_applications")
        .select("id,group_id,status,experience,coordination_plan,eligibility_plan,impact_post,availability,commitments,whatsapp_invite_url,approval_email_sent_at,approval_email_error,created_at")
        .eq("member_id", memberId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (membership.error || applications.error) throw new Error("Could not load this application.");
    const row = membership.data as { group_id: string; community: { id: string; name: string; country: string; state: string | null; active: boolean } } | null;
    const community = row?.community?.active ? row.community : null;
    const application = applications.data;
    return response({
      community: community ? { id: community.id, name: community.name, country: community.country, state: community.state } : null,
      application: application ? {
        id: application.id, status: application.status, experience: application.experience,
        coordinationPlan: application.coordination_plan, eligibilityPlan: application.eligibility_plan ?? "",
        impactPost: application.impact_post ?? "", availability: application.availability,
        commitments: application.commitments ?? {},
        whatsappInviteUrl: application.status === "approved" ? application.whatsapp_invite_url : null,
        emailSent: Boolean(application.approval_email_sent_at), emailError: application.approval_email_error,
        createdAt: application.created_at,
      } : null,
    });
  } catch (error) {
    return impactErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const context = await memberContext(request);
    if (!context) return response({ message: "Sign in to your Project100 account to continue." }, 401);
    const limited = await checkRateLimit({
      identifier: `project100-operations-manager:${context.memberId}`,
      maxRequests: 8,
      windowSeconds: 60 * 60,
    });
    if (!limited.success) return createRateLimitResponse(limited, "Please wait before updating your application.");
    const parsed = applicationInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return response({ message: parsed.error.issues[0]?.message ?? "Check your application answers." }, 400);
    const { error, data } = await context.db.rpc("project100_submit_operations_manager_application", {
      p_member: context.memberId,
      p_group: parsed.data.groupId,
      p_experience: parsed.data.experience,
      p_coordination_plan: parsed.data.coordinationPlan,
      p_eligibility_plan: parsed.data.eligibilityPlan,
      p_impact_post: parsed.data.impactPost,
      p_availability: parsed.data.availability,
      p_commitments: parsed.data.commitments,
    });
    if (error?.code === "P0001") return response({ message: error.message }, 409);
    if (error || !data) throw new Error("Could not save this application.");
    return response({ saved: true, applicationId: data });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
