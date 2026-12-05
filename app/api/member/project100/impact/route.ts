import { NextRequest, NextResponse } from "next/server";
import { androidCheckoutRejection, isAndroidPlayRequest } from "@/lib/play-distribution";
import { z } from "zod";
import { isAdminRole } from "@/lib/types/roles";
import { getProject100Session } from "@/lib/project100/guest-server";
import { createAdminClient } from "@/lib/supabase/server";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import {
  impactErrorResponse,
  impactProfile,
  joinImpact,
  loadImpact,
  loadImpactReportGoals,
  loadMemberContributionTotal,
} from "@/lib/project100/impact/server";
import {
  reconcileImpactContribution,
  startImpactCheckout,
} from "@/lib/project100/impact/payments";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id)
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    const db = createAdminClient();
    const profile = await impactProfile(db, session.user.id);
    const query = request.nextUrl.searchParams;
    const groupId = query.get("group") ?? undefined;
    const includeReport = query.get("report") === "1";
    const [view, reportGoals] = await Promise.all([
      loadImpact(db, session.user.id, groupId),
      includeReport ? loadImpactReportGoals(db) : undefined,
    ]);
    const myConfirmedTotal = includeReport && groupId
      ? await loadMemberContributionTotal(db, session.user.id, groupId, view.contributions)
      : undefined;
    const administrator = isAdminRole(profile.role);
    return NextResponse.json(
      {
        ...view,
        reportGoals,
        myConfirmedTotal,
        checkoutEnabled: view.checkoutEnabled && !isAndroidPlayRequest(request),
        canSupportAnyGroup: administrator,
        canManageCommunity: administrator,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return impactErrorResponse(error);
  }
}
export async function POST(request: NextRequest) {
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id)
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    const { action, input } = z
      .object({
        action: z.enum(["join", "checkout", "reconcile"]),
        input: z.unknown(),
      })
      .strict()
      .parse(await request.json());
    if (action === "checkout") {
      const rejection = androidCheckoutRejection(request);
      if (rejection) return rejection;
    }
    const rate = await checkRateLimit({
      identifier: `project100:${session.user.id}`,
      maxRequests: 20,
      windowSeconds: 60,
    });
    if (!rate.success)
      return createRateLimitResponse(
        rate,
        "Please wait a moment before trying again.",
      );
    const db = createAdminClient();
    const profile = await impactProfile(db, session.user.id);
    if (action === "join")
      return NextResponse.json(
        await joinImpact(db, session.user.id, input, profile.location ?? ""),
      );
    if (action === "checkout") {
      const checkout = await startImpactCheckout(db, { ...profile, email: session.user.email ?? profile.email }, input);
      const result = NextResponse.json(checkout);
      if (request.cookies.has("project100-donation-draft")) result.cookies.delete("project100-donation-draft");
      return result;
    }
    const { contributionId } = z
      .object({ contributionId: z.guid() })
      .strict()
      .parse(input);
    return NextResponse.json(
      await reconcileImpactContribution(db, session.user.id, contributionId),
    );
  } catch (error) {
    return impactErrorResponse(error);
  }
}
