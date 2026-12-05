import { sendTransactionalEmail } from "@/lib/email/send";
import { impactMoney, type ImpactCurrency } from "./types";
import type { ImpactDB } from "./server";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

export async function sendDonationReceipt(db: ImpactDB, memberId: string, contributionId: string, jobId: string) {
  const { data: gift, error } = await db.from("project100_support_contributions")
    .select("status,donor_name,payer_email,amount_minor,currency,reference,paid_at,anonymous,organisation,public_credit")
    .eq("id", contributionId).eq("member_id", memberId).maybeSingle();
  if (error) throw new Error("Could not load donation for receipt.");
  if (!gift || gift.status !== "paid" || !gift.paid_at) return false;
  const amount = impactMoney(Number(gift.amount_minor), gift.currency as ImpactCurrency);
  const date = new Date(gift.paid_at).toLocaleDateString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "long" });
  const credit = gift.anonymous ? "Your donation is anonymous to the community."
    : gift.public_credit ? "You gave permission to publicly credit your organisation." : "Your credited name is visible to your community only.";
  const paragraphs = [
    `Dear ${gift.donor_name},`,
    `Thank you for your Project100 donation of ${amount}, confirmed on ${date}. Your transaction reference is ${gift.reference}.`,
    credit,
    ...(gift.organisation ? ["To submit your organisation’s logo, reply with the image attached and tell us whether we may publish it. You can also reply to change your recognition preference."] : []),
    "Project100 Scholarship · Africa Future Leaders",
  ];
  const result = await sendTransactionalEmail({
    to: gift.payer_email, toName: gift.donor_name, replyTo: "partnership@top100afl.com",
    subject: "Your Project100 donation receipt", text: paragraphs.join("\n\n"),
    html: paragraphs.map(line => "<p>" + escapeHtml(line) + "</p>").join(""), idempotencyKey: jobId,
  });
  if (!result.ok) throw new Error("Receipt delivery was not confirmed.");
  return true;
}
