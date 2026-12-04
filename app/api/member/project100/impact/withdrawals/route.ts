import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { getProject100Session } from "@/lib/project100/guest-server";
import {
  currencySchema,
  impactAmountSchema,
} from "@/lib/project100/impact/validation";
import {
  checkDB,
  ImpactError,
  impactErrorResponse,
  impactProfile,
} from "@/lib/project100/impact/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";

const base = { id: z.guid(), groupId: z.guid() };
const input = z.discriminatedUnion("action", [
  z.strictObject({
    ...base,
    action: z.literal("request"),
    amount: impactAmountSchema,
    currency: currencySchema,
    purpose: z.string().trim().min(5).max(500),
    payee: z.string().trim().min(2).max(150),
    bank: z.string().trim().min(2).max(150),
    account: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{6,34}$/, "Enter a valid account number or IBAN."),
  }),
  z.strictObject({ ...base, action: z.literal("vote"), approve: z.boolean() }),
  z.strictObject({ ...base, action: z.literal("claim") }),
  z.strictObject({ ...base, action: z.literal("cancel") }),
  z.strictObject({ ...base, action: z.literal("delivered"), evidence:z.string().trim().min(5).max(1000) }),
  z.strictObject({
    ...base,
    action: z.literal("paid"),
    reference: z.string().trim().min(5).max(200),
  }),
]);

async function member(request: NextRequest) {
  const session = await getProject100Session(request);
  if (!session) throw new ImpactError("Sign in to view withdrawals.", 401);
  await impactProfile(createAdminClient(), session.user.id);
  return session.user.id;
}

export async function GET(request: NextRequest) {
  try {
    const actor = await member(request);
    const group = z.guid().parse(request.nextUrl.searchParams.get("group"));
    const db = createAdminClient();
    const args = { p_actor: actor, p_group: group };
    const [requests, head] = await Promise.all([
      db.rpc("project100_withdrawal_list", args),
      db.rpc("project100_is_group_head", args),
    ]);
    checkDB(requests.error);
    checkDB(head.error);
    return NextResponse.json(
      { requests: requests.data, canRequest: head.data === true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return impactErrorResponse(error);
  }
}
export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const body = input.parse(await request.json());
    let actor: string;
    if (body.action === "vote" || body.action === "request")
      actor = await member(request);
    else {
      const auth = await requireAdmin(request);
      if ("error" in auth) return auth.error;
      actor = auth.user.id;
    }
    const { error } = await createAdminClient().rpc(
      "project100_withdrawal_action",
      {
        p_actor: actor,
        p_group: body.groupId,
        p_input:
          body.action === "request"
            ? { ...body, amountMinor: body.amount }
            : body,
      },
    );
    if (error?.code === "42501")
      throw new ImpactError(
        body.action === "request"
          ? "Only the elected group head can submit a withdrawal."
          : "You are not authorized for this action.",
        403,
      );
    if (error?.code === "23505")
      throw new ImpactError("This reference has already been recorded.", 409);
    if (error?.code === "P0001") throw new ImpactError(error.message, 409);
    checkDB(error);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
