import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendTransactionalEmail } from "@/lib/email/send";
import { getClientIdentifier, rateLimitResponse } from "@/lib/rate-limit";
import { isTrustedRequestOrigin } from "@/lib/security/same-origin";
import { readLimitedBody, RequestBodyTooLarge } from "@/lib/http/read-limited-body";
import { project100Path } from "@/lib/project100/impact/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { isProject100Token, project100GuestCookie, project100JoinUrl, project100ReturnPath } from "@/lib/project100/guest-access";
import { newProject100Token, project100CookieOptions, project100PrivateHeaders, project100TokenHash } from "@/lib/project100/guest-server";

import { RESIDENCE_COUNTRIES } from "@/lib/project100/impact/countries";

export const runtime = "nodejs";
const token = z.string().refine(isProject100Token);
const email = z.string().trim().toLowerCase().email().max(254);
const mailOptions = { language: z.enum(["en", "fr"]).optional(), next: z.string().max(512).optional() };
const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("join"), ...mailOptions, email, organisation: z.string().trim().min(2).max(120).optional(), country: z.string().refine(value => RESIDENCE_COUNTRIES.includes(value)).optional(), name: z.string().trim().min(2).max(100), referral: z.union([token, z.literal("")]).optional() }),
  z.strictObject({ action: z.literal("sign-in"), ...mailOptions, email }),
  z.strictObject({ action: z.literal("verify"), token }),
]);

function response(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: project100PrivateHeaders });
}

export async function POST(request: NextRequest) {
  if (!isTrustedRequestOrigin(request)) return response({ message: "Cross-origin request blocked." }, 403);
  let body: unknown;
  try {
    body = JSON.parse((await readLimitedBody(request, 4096)).toString("utf8"));
  } catch (error) {
    return response({ message: "Invalid sign-in request." }, error instanceof RequestBodyTooLarge ? 413 : 400);
  }
  const parsed = input.safeParse(body);
  if (!parsed.success) return response({ message: "Check the email, name or referral code and try again." }, 400);
  const entry = parsed.data;
  const ip = getClientIdentifier(request.headers);
  const limited = await rateLimitResponse([
    { identifier: `project100-access:ip:${ip}`, maxRequests: 25, windowSeconds: 900 },
    ...(entry.action === "verify" ? [] : [{ identifier: `project100-access:email:${entry.email}`, maxRequests: 4, windowSeconds: 900 }]),
  ], "Too many attempts. Try again in a few minutes.");
  if (limited) return limited;

  try {
    const db = createAdminClient();
    if (entry.action === "verify") {
      const sessionToken = newProject100Token();
      const { data: memberId, error } = await db.rpc("project100_redeem_guest_link", {
        p_link: project100TokenHash(entry.token), p_session: project100TokenHash(sessionToken),
      });
      if (error) throw error;
      if (!memberId) return response({ message: "This link is expired or has already been used. Request a new link." }, 403);
      const result = response({ signedIn: true });
      result.cookies.set(project100GuestCookie, sessionToken, project100CookieOptions);
      return result;
    }

    const emailToken = newProject100Token();
    const organisation = entry.action === "join" ? entry.organisation : undefined;
    const { data: decision, error } = await db.rpc(organisation ? "project100_begin_organisation_link" : "project100_begin_guest_link", {
      ...(organisation ? { p_organisation: organisation } : {}),
      ...(entry.action === "join" && entry.country ? { p_country: entry.country } : {}),
      p_link: project100TokenHash(emailToken), p_email: entry.email,
      p_name: entry.action === "join" ? entry.name : null,
      p_referral: entry.action === "join" && entry.referral ? project100TokenHash(entry.referral) : null,
    });
    if (error) throw error;
    if (decision === "awardee") return response({ code: "awardee_sign_in", message: "You’re already an Africa Future Leader. Sign in as a Top100 awardee." }, 409);
    if (decision === "invalid_referral") return response({ message: "This referral code can no longer be used. Remove it to join and choose your community." }, 403);
    if (decision !== "send") return response({ sent: true });

    // Match the configured checkout callback host so the host-only guest
    // cookie is also available when Bachs returns the supporter.
    const link = project100JoinUrl(request.nextUrl.origin);
    const next = project100ReturnPath(entry.next);
    if (next !== project100Path) link.searchParams.set("next", next);
    const french = entry.language === "fr";
    if (french) link.searchParams.set("lang", "fr");
    link.hash = new URLSearchParams({ verify: emailToken }).toString();
    const intro = french
      ? "Ce lien à usage unique vous permet d’accéder à Project100 pendant 15 minutes."
      : "This link opens Project100 once and expires in 15 minutes.";
    const action = french ? "Accéder à Project100" : "Continue to Project100";
    const footer = french ? "Si vous n’avez pas demandé ce lien, ignorez ce message." : "If you didn’t request this link, you can ignore this email.";
    const delivery = await sendTransactionalEmail({
      to: entry.email,
      subject: french ? "Votre lien de connexion à Project100" : "Your Project100 sign-in link",
      text: `${intro}\n\n${link.href}\n\n${footer}`,
      html: `<p>${intro}</p><p><a href="${link.href.replaceAll("&", "&amp;")}">${action}</a></p><p>${footer}</p>`,
      requireBrevoSmtp: false,
    });
    if (!delivery.ok) {
      console.error("[project100-access] Verification email delivery unavailable.");
      throw new Error("Project100 email delivery unavailable");
    }
    return response({ sent: true });
  } catch {
    return response({ message: "Project100 sign-in is temporarily unavailable. Try again shortly." }, 503);
  }
}
