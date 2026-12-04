import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { createAdminClient } from "@/lib/supabase/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import {
  checkDB,
  ImpactError,
  impactErrorResponse,
} from "@/lib/project100/impact/server";

const change = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("contact"),
    groupId: z.guid(),
    url: z.union([
      z.literal(""),
      z
        .string()
        .regex(
          /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,80}$/,
          "Enter a WhatsApp group invite link.",
        ),
    ]),
  }),
  z.strictObject({
    action: z.literal("assign"),
    groupId: z.guid(),
    memberId: z.guid(),
    previous: z.guid().nullable(),
  }),
]);
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  try {
    const id = z.guid().parse(request.nextUrl.searchParams.get("group"));
    const withdrawal = request.nextUrl.searchParams.get("withdrawal");
    if (withdrawal) {
      const db = createAdminClient();
      const record = await db
        .from("project100_withdrawals")
        .select("id")
        .eq("group_id", id)
        .eq("id", z.guid().parse(withdrawal))
        .eq("status", "processing")
        .eq("processing_by", auth.user.id)
        .maybeSingle();
      checkDB(record.error);
      if (!record.data)
        throw new ImpactError(
          "Claim this approved payment before viewing bank details.",
          403,
        );
      const account = await db
        .from("project100_receiving_accounts")
        .select("account_number")
        .eq("request_id", record.data.id)
        .single();
      checkDB(account.error);
      return NextResponse.json(
        { account: account.data?.account_number },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const { data, error } = await createAdminClient()
      .from("project100_group_contacts")
      .select("whatsapp_url")
      .eq("group_id", id)
      .maybeSingle();
    checkDB(error);
    return NextResponse.json(
      { url: data?.whatsapp_url ?? "" },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return impactErrorResponse(error);
  }
}
export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  const auth = await requireAdmin(request);
  if ("error" in auth) return auth.error;
  try {
    const data = change.parse(await request.json());
    const db = createAdminClient();
    if (data.action === "assign") {
      const { error } = await db.rpc("project100_assign_participant", {
        p_actor: auth.user.id,
        p_group: data.groupId,
        p_member: data.memberId,
        p_previous: data.previous,
      });
      if (error?.code === "P0001") throw new ImpactError(error.message, 409);
      checkDB(error);
    } else {
      const table = db.from("project100_group_contacts");
      const { error } = data.url
        ? await table.upsert({ group_id: data.groupId, whatsapp_url: data.url })
        : await table.delete().eq("group_id", data.groupId);
      checkDB(error);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
