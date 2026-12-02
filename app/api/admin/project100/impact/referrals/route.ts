import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { newProject100Token, project100PrivateHeaders, project100TokenHash } from "@/lib/project100/guest-server";

const fields = "id,label,created_at,expires_at,max_uses,use_count,revoked_at";
const createReferral = z.strictObject({ label: z.string().trim().min(1).max(100), maxUses: z.number().int().min(1).max(250) });
const revokeAccess = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ guestEmail: z.string().trim().toLowerCase().email().max(254) }),
]);
const respond = (data: object, status = 200) => NextResponse.json(data, { status, headers: project100PrivateHeaders });

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const { data, error } = await createAdminClient().from("project100_referral_codes")
    .select(fields).order("created_at", { ascending: false }).limit(100);
  return error ? respond({ message: "Could not load referral links. Try again." }, 503) : respond({ referrals: data });
}

export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const parsed = createReferral.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond({ message: "Enter a label and a usage limit from 1 to 250." }, 400);
  const code = newProject100Token();
  const { data, error } = await createAdminClient().from("project100_referral_codes").insert({
    label: parsed.data.label, max_uses: parsed.data.maxUses, token_hash: project100TokenHash(code), created_by: auth.user.id,
  }).select(fields).single();
  return error ? respond({ message: "Could not create the referral link. Try again." }, 503) : respond({ referral: data, code }, 201);
}

export async function PATCH(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  const parsed = revokeAccess.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond({ message: "Choose a valid referral link or guest email." }, 400);
  const db = createAdminClient();
  if ("guestEmail" in parsed.data) {
    const { data, error } = await db.from("project100_guest_accounts")
      .update({ revoked_at: new Date().toISOString() }).eq("email", parsed.data.guestEmail)
      .is("revoked_at", null).select("profile_id").maybeSingle();
    if (error) return respond({ message: "Could not revoke guest access. Try again." }, 503);
    return data ? respond({ revoked: true }) : respond({ message: "No active Project100 guest matched that email." }, 404);
  }
  const { error } = await db.from("project100_referral_codes")
    .update({ revoked_at: new Date().toISOString() }).eq("id", parsed.data.id).is("revoked_at", null);
  return error ? respond({ message: "Could not revoke the link. Try again." }, 503) : respond({ revoked: true });
}
