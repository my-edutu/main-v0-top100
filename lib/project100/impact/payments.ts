import { z } from "zod";
import { parseBachsAmount } from "@/lib/payments/bachs/money";
import { isAdminRole } from "@/lib/types/roles";
import { BACHS_PROJECT100_PAYMENT_LINK, PROJECT100_PAYMENT_LINK_ID } from "@/lib/payments/bachs/payment-links";
import { verifyBachsSignature } from "@/lib/payments/bachs/signature";
import type { BachsConfig } from "@/lib/payments/bachs/types";
import { contributionSchema } from "./validation";
import { project100CheckoutEnabled, project100PaymentConfig } from "./checkout-config";
import { matchesImpactCheckout, verifiedImpactPayment } from "./payment-evidence";
import { checkDB, ImpactError, type ImpactDB } from "./server";
import type { ImpactCurrency } from "./types";

type Contribution = {
  id: string;
  member_id: string;
  group_id: string;
  reference: string;
  amount_minor: number;
  currency: ImpactCurrency;
  status: string;
  checkout_id: string | null;
  checkout_url: string | null;
  display_name: string;
  donor_name: string;
  payer_email: string;
};
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
async function providerGet(config: BachsConfig, path: string) {
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      Accept: "application/json",
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw new ImpactError(
      "Payment confirmation is temporarily unavailable. Try again shortly.",
      503,
    );
  return object(await response.json());
}
export async function startImpactCheckout(
  db: ImpactDB,
  member: {
    id: string;
    full_name: string | null;
    email: string | null;
    role?: string;
  },
  body: unknown,
) {
  const input = contributionSchema.parse(body);
  if (!project100CheckoutEnabled())
    throw new ImpactError(
      "Online contributions will open soon. You can join your group now.",
      503,
    );
  if (!member.email)
    throw new ImpactError(
      "Add an email address to your account before contributing.",
    );
  if (input.receiptEmail && input.receiptEmail !== member.email.trim().toLowerCase())
    throw new ImpactError("Use your signed-in email for the receipt, or sign in with the address on your donation form.", 409);
  const { data, error } = await db.rpc("reserve_project100_contribution", {
    p_member: member.id,
    p_input: input,
    p_name: input.donorName || member.full_name?.trim() || "Project100 supporter",
    p_email: member.email.trim().toLowerCase(),
    p_allow_any_group: isAdminRole(member.role),
  });
  checkDB(error);
  const reserved = data as Contribution;
  if (reserved.status === "paid")
    return { contributionId: reserved.id, status: "paid" };
  if (reserved.status === "needs_review")
    throw new ImpactError(
      "This contribution is under review. Please contact the Project100 team.",
      409,
    );
  if (reserved.checkout_id) {
    const result = await reconcileImpactContribution(db, member.id, reserved.id);
    if (result.status === "paid") return { contributionId: reserved.id, status: "paid" };
    if (result.status === "expired")
      throw new ImpactError("This checkout has expired. Start a new contribution to continue.", 409);
    throw new ImpactError("This payment is still being confirmed. Please check this contribution again shortly.", 409);
  }
  if (reserved.currency !== "USD")
    throw new ImpactError("Enter your donation amount in USD to use the Project100 payment link.", 409);
  if (reserved.checkout_url !== BACHS_PROJECT100_PAYMENT_LINK) {
    const saved = await db.from("project100_support_contributions")
      .update({ checkout_url: BACHS_PROJECT100_PAYMENT_LINK })
      .eq("id", reserved.id);
    checkDB(saved.error);
  }
  return { contributionId: reserved.id, checkoutUrl: BACHS_PROJECT100_PAYMENT_LINK, status: "pending" };
}
export async function reconcileImpactContribution(
  db: ImpactDB,
  memberId: string,
  id: string,
  admin = false,
) {
  z.guid().parse(id);
  let query = db
    .from("project100_support_contributions")
    .select("*")
    .eq("id", id);
  if (!admin) query = query.eq("member_id", memberId);
  const { data, error } = await query.maybeSingle();
  checkDB(error);
  if (!data) throw new ImpactError("Contribution not found.", 404);
  const contribution = data as Contribution;
  if (contribution.status === "needs_review")
    return { status: contribution.status };
  if (!contribution.checkout_id) return { status: "pending" };
  const checkout = await providerGet(
    project100PaymentConfig(),
    `/v1/checkout-sessions/${encodeURIComponent(contribution.checkout_id)}`,
  );
  const evidence = verifiedImpactPayment(contribution, checkout);
  if (evidence.status === "pending" || evidence.status === "expired")
    return contribution.status === "paid"
      ? { status: "paid", groupId: contribution.group_id }
      : { status: evidence.status, groupId: contribution.group_id };
  const settled = await db.rpc("settle_project100_contribution", {
    p_id: id,
    p_event_id: `reconcile:${id}:${evidence.status}`,
    p_status: evidence.status,
    p_charge_id: evidence.chargeId ?? null,
  });
  checkDB(settled.error);
  const status = settled.data as string;
  return status === "paid" ? { status, groupId: contribution.group_id } : { status };
}
export function verifyImpactWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  toleranceSeconds = 300,
) {
  const v2 = headers.get("x-bachs-signature-v2");
  if (v2) {
    const parts = v2.split(",").map((p) => p.trim());
    const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
    return parts
      .filter((p) => p.startsWith("v1="))
      .some((p) =>
        verifyBachsSignature({
          rawBody,
          timestampHeader: timestamp,
          signatureHeader: p.slice(3),
          secret,
          toleranceSeconds,
        }),
      );
  }
  return verifyBachsSignature({
    rawBody,
    timestampHeader: headers.get("x-bachs-timestamp"),
    signatureHeader: headers.get("x-bachs-signature"),
    secret,
    toleranceSeconds,
  });
}
export async function processImpactEvent(
  db: ImpactDB,
  rawBody: string,
  headers: Headers,
) {
  const secret = process.env.BACHS_PROJECT100_WEBHOOK_SECRET;
  if (!secret) throw new ImpactError("Webhook is not configured.", 503);
  if (!verifyImpactWebhook(rawBody, headers, secret))
    throw new ImpactError("Invalid signature.", 401);
  const event = z
    .object({
      id: z.string().min(1).max(255),
      type: z.string().min(1),
      organization_id: z.string().nullable().optional(),
      data: z.record(z.string(), z.unknown()),
    })
    .parse(JSON.parse(rawBody));
  const config = project100PaymentConfig();
  if (config.organizationId && event.organization_id !== config.organizationId)
    throw new ImpactError("Invalid webhook account.", 400);
  const reversal = /^(refund\.(created|paid)|dispute\.(created|updated))$/.test(
    event.type,
  );
  if (
    !reversal &&
    !["collection.succeeded", "checkout.completed"].includes(event.type)
  )
    return;
  const data = event.data;
  let checkoutId =
    typeof data.checkout_id === "string" ? data.checkout_id : null;
  let reference = typeof data.reference === "string" ? data.reference : null;
  const chargeId = typeof data.charge_id === "string" ? data.charge_id : typeof data.payment_id === "string" ? data.payment_id : null;
  const find = async (
    field: string,
    value: string,
  ): Promise<Contribution | null> => {
    const result = await db
      .from("project100_support_contributions")
      .select("*")
      .eq(field, value)
      .maybeSingle();
    checkDB(result.error);
    return result.data as Contribution | null;
  };
  let contribution =
    reversal && chargeId ? await find("charge_id", chargeId) : null;
  if (!contribution && checkoutId)
    contribution = await find("checkout_id", checkoutId);
  if (!contribution && reference?.startsWith("AFL-P100-"))
    contribution = await find("reference", reference);
  if (!checkoutId && contribution) checkoutId = contribution.checkout_id;
  if (!checkoutId && !contribution && chargeId) {
    const payment = await providerGet(
      config,
      `/v1/payments/${encodeURIComponent(chargeId)}`,
    );
    checkoutId =
      typeof payment.checkout_id === "string" ? payment.checkout_id : null;
    reference =
      typeof payment.reference === "string" ? payment.reference : reference;
    if (checkoutId) contribution = await find("checkout_id", checkoutId);
    if (!contribution && reference?.startsWith("AFL-P100-"))
      contribution = await find("reference", reference);
  }
  let checkout: Record<string, unknown> | null = null;
  if (!contribution && checkoutId) {
    checkout = await providerGet(
      config,
      `/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`,
    );
    const metadata = object(checkout.metadata);
    if (metadata.payment_link_id === PROJECT100_PAYMENT_LINK_ID) {
      // The shared link has no merchant order ID. Bind only a single matching
      // reservation that already existed when Bachs created this checkout.
      const email = z.email().safeParse(object(checkout.customer).email);
      const created = Date.parse(String(checkout.created_at));
      if (!email.success || !Number.isFinite(created) || checkout.currency !== "USD") return;
      const candidates = await db.from("project100_support_contributions").select("*")
        .eq("checkout_url", BACHS_PROJECT100_PAYMENT_LINK)
        .eq("payer_email", email.data.trim().toLowerCase())
        .eq("currency", "USD").eq("amount_minor", parseBachsAmount(String(checkout.amount), "USD"))
        .or(`paid_at.is.null,paid_at.gte.${new Date(created).toISOString()}`)
        .lte("created_at", new Date(created).toISOString())
        .gte("created_at", new Date(created - 24 * 60 * 60 * 1000).toISOString()).limit(2);
      checkDB(candidates.error);
      if (candidates.data?.length !== 1) return;
      contribution = candidates.data[0] as Contribution;
      if (contribution.checkout_id && contribution.checkout_id !== checkoutId) return;
      const evidence = verifiedImpactPayment({ ...contribution, checkout_id: checkoutId }, checkout);
      if (evidence.status === "pending") throw new ImpactError("Payment evidence is not ready yet.", 503);
      if (evidence.status !== "paid") return;
    } else {
      if (metadata.purpose !== "afl_project100_support_v1") return;
      const id = z.guid().safeParse(metadata.order_id);
      if (id.success) contribution = await find("id", id.data);
    }
    if (!contribution)
      throw new ImpactError(
        "Contribution identity is not ready. Retry this event.",
        503,
      );
  }
  if (!contribution) {
    if (reference?.startsWith("AFL-P100-"))
      throw new ImpactError(
        "Contribution identity is not ready. Retry this event.",
        503,
      );
    return;
  }
  checkoutId = checkoutId ?? contribution.checkout_id;
  if (!checkoutId)
    throw new ImpactError(
      "Checkout identity is not ready. Retry this event.",
      503,
    );
  if (!reversal || !contribution.checkout_id)
    checkout =
      checkout ??
      (await providerGet(
        config,
        `/v1/checkout-sessions/${encodeURIComponent(checkoutId)}`,
      ));
  if (!contribution.checkout_id) {
    if (!checkout || checkout.checkout_id !== checkoutId || !matchesImpactCheckout(contribution, checkout))
      throw new ImpactError(
        "Checkout evidence does not match this contribution.",
        503,
      );
    const bound = await db.rpc("bind_project100_checkout", {
      p_id: contribution.id,
      p_checkout_id: checkoutId,
    });
    checkDB(bound.error);
    contribution = { ...contribution, checkout_id: checkoutId };
  }
  const evidence = reversal
    ? { status: "needs_review" as const, chargeId: chargeId ?? undefined }
    : verifiedImpactPayment(contribution, checkout);
  if (evidence.status === "pending" || evidence.status === "expired")
    throw new ImpactError("Payment evidence is not ready yet.", 503);
  const settled = await db.rpc("settle_project100_contribution", {
    p_id: contribution.id,
    p_event_id: `${event.type}:${event.id}`,
    p_status: evidence.status,
    p_charge_id: evidence.chargeId ?? null,
  });
  checkDB(settled.error);
}
