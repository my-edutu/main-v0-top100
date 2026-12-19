import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { sendTransactionalEmail } from "@/lib/email/send";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const actionInput = z.strictObject({
  action: z.enum(["approve", "reject", "resend-email"]),
  applicationId: z.guid(),
  whatsappInviteUrl: z.string().trim().optional(),
});

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

async function sendApprovalEmail(applicationId: string) {
  const db = createAdminClient();
  const { data: application, error: applicationError } = await db.from("project100_operations_manager_applications")
    .select("id,member_id,group_id,whatsapp_invite_url,status,approval_email_attempts,approval_email_sent_at")
    .eq("id", applicationId).maybeSingle();
  if (applicationError || !application || application.status !== "approved" || !application.whatsapp_invite_url)
    return { emailSent: false, message: "This appointment is missing its leaders group invite link." };
  if (application.approval_email_sent_at) return { emailSent: true, message: "Approval email was already sent." };

  const [profileResult, guestResult, groupResult] = await Promise.all([
    db.from("profiles").select("full_name,email").eq("id", application.member_id).maybeSingle(),
    db.from("project100_guest_accounts").select("email").eq("profile_id", application.member_id).maybeSingle(),
    db.from("project100_support_groups").select("name,country,state").eq("id", application.group_id).maybeSingle(),
  ]);
  if (profileResult.error || guestResult.error || groupResult.error)
    return { emailSent: false, message: "The appointment was saved, but the email could not be prepared." };

  const recipient = String(profileResult.data?.email ?? guestResult.data?.email ?? "").trim().toLowerCase();
  const memberName = String(profileResult.data?.full_name ?? "Project100 member").trim() || "Project100 member";
  const groupName = String(groupResult.data?.name ?? "your Project100 community");
  const scope = groupResult.data?.state ? `${groupResult.data.state}, ${groupResult.data.country}` : String(groupResult.data?.country ?? "your country");
  const invite = String(application.whatsapp_invite_url);
  if (!recipient) return { emailSent: false, message: "The appointment was saved, but this member has no email address." };

  const greeting = `Congratulations, ${memberName}. You have been selected as the Project100 Operations Manager for ${groupName} (${scope}).`;
  const text = `${greeting}\n\nThank you for stepping forward to support your community. Join the private leaders’ WhatsApp group using this link:\n${invite}\n\nPlease keep this invite private and share it only with approved leaders. We look forward to working with you.\n\nTop100 Africa Future Leaders`;
  const result = await sendTransactionalEmail({
    to: recipient,
    toName: memberName,
    replyTo: "partnership@top100afl.com",
    subject: `Congratulations — you’re a Project100 Operations Manager`,
    text,
    html: `<p>${escapeHtml(greeting)}</p><p>Thank you for stepping forward to support your community. Join the private leaders’ WhatsApp group using the button below.</p><p><a href="${escapeHtml(invite)}" style="display:inline-block;background:#171412;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none">Join the leaders’ group</a></p><p>Please keep this invite private and share it only with approved leaders. We look forward to working with you.</p><p>Top100 Africa Future Leaders</p>`,
    idempotencyKey: `project100-operations-manager/${applicationId}`,
  });
  const emailError = result.ok ? null : "Email delivery did not complete. Retry the approval email.";
  const update = await db.from("project100_operations_manager_applications").update({
    approval_email_attempts: Number(application.approval_email_attempts ?? 0) + 1,
    approval_email_sent_at: result.ok ? new Date().toISOString() : null,
    approval_email_error: emailError,
    updated_at: new Date().toISOString(),
  }).eq("id", applicationId).eq("status", "approved");
  if (update.error) return { emailSent: false, message: "The email result could not be saved. Check the member’s status before retrying." };
  if (!result.ok) {
    console.error("[project100-operations-manager] Approval email unavailable.", result.reason ?? "");
    return { emailSent: false, message: emailError };
  }
  return { emailSent: true, message: "Approval email sent." };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const db = createAdminClient();
  const { data: applications, error } = await db.from("project100_operations_manager_applications")
    .select("id,member_id,group_id,experience,coordination_plan,eligibility_plan,impact_post,availability,commitments,status,whatsapp_invite_url,approval_email_sent_at,approval_email_error,approval_email_attempts,created_at,decided_at")
    .order("created_at", { ascending: false }).limit(500);
  if (error) return json({ message: "Could not load manager applications." }, 503);
  const memberIds = [...new Set((applications ?? []).map((row) => row.member_id))];
  const groupIds = [...new Set((applications ?? []).map((row) => row.group_id))];
  const [profiles, guests, groups] = await Promise.all([
    memberIds.length ? db.from("profiles").select("id,full_name,email,membership_status,role").in("id", memberIds) : Promise.resolve({ data: [], error: null }),
    memberIds.length ? db.from("project100_guest_accounts").select("profile_id,email").in("profile_id", memberIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? db.from("project100_support_groups").select("id,name,country,state,active,operations_manager_member_id").in("id", groupIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (profiles.error || guests.error || groups.error) return json({ message: "Could not load application details." }, 503);
  const profileById = new Map((profiles.data ?? []).map((row) => [row.id, row]));
  const guestById = new Map((guests.data ?? []).map((row) => [row.profile_id, row]));
  const groupById = new Map((groups.data ?? []).map((row) => [row.id, row]));
  const rows = (applications ?? []).map((row) => {
    const profile = profileById.get(row.member_id);
    const group = groupById.get(row.group_id);
    return {
      id: row.id, memberId: row.member_id, name: profile?.full_name || "Project100 member",
      email: profile?.email || guestById.get(row.member_id)?.email || "",
      membershipStatus: profile?.membership_status ?? "unknown", role: profile?.role ?? "unknown",
      groupId: row.group_id, groupName: group?.name || "Community unavailable",
      country: group?.country || "", state: group?.state || null, groupActive: group?.active === true,
      currentManager: group?.operations_manager_member_id ?? null,
      experience: row.experience, coordinationPlan: row.coordination_plan,
      eligibilityPlan: row.eligibility_plan ?? "", impactPost: row.impact_post ?? "",
      commitments: row.commitments ?? {},
      availability: row.availability, status: row.status,
      whatsappInviteUrl: row.whatsapp_invite_url,
      emailSentAt: row.approval_email_sent_at, emailError: row.approval_email_error,
      emailAttempts: row.approval_email_attempts, createdAt: row.created_at, decidedAt: row.decided_at,
    };
  }).sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || b.createdAt.localeCompare(a.createdAt));
  return json({ applications: rows });
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const parsed = actionInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ message: parsed.error.issues[0]?.message ?? "Check the decision details." }, 400);
  const input = parsed.data;
  const db = createAdminClient();

  if (input.action === "resend-email") {
    const result = await sendApprovalEmail(input.applicationId);
    return json(result);
  }

  const inviteUrl = input.action === "approve" ? input.whatsappInviteUrl ?? "" : null;
  if (input.action === "approve" && !/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,80}$/.test(inviteUrl ?? ""))
    return json({ message: "Add a valid WhatsApp leaders group invite link before approval." }, 400);
  const { data, error } = await db.rpc("project100_decide_operations_manager", {
    p_admin: auth.user.id,
    p_application: input.applicationId,
    p_decision: input.action === "approve" ? "approved" : "rejected",
    p_whatsapp_url: inviteUrl,
  });
  if (error?.code === "P0001") return json({ message: error.message }, 409);
  if (error?.code === "42501") return json({ message: "Admin access required." }, 403);
  if (error || !data) return json({ message: "Could not save this decision." }, 503);
  if (input.action === "reject") return json({ saved: true, decision: "rejected" });
  const email = await sendApprovalEmail(input.applicationId);
  return json({ saved: true, decision: "approved", ...email });
}
