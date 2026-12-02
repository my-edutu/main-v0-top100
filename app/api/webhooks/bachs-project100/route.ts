import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { impactErrorResponse } from "@/lib/project100/impact/server";
import { processImpactEvent } from "@/lib/project100/impact/payments";
import { readLimitedBody, RequestBodyTooLarge } from "@/lib/http/read-limited-body";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    await processImpactEvent(
      createAdminClient(),
      (await readLimitedBody(request, 256 * 1024)).toString("utf8"),
      request.headers,
    );
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) return NextResponse.json({ message: "Event too large." }, { status: 413 });
    return impactErrorResponse(error);
  }
}
