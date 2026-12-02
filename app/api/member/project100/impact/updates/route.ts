import { NextRequest, NextResponse } from "next/server";
import { getProject100Session } from "@/lib/project100/guest-server";
import { createAdminClient } from "@/lib/supabase/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import {
  deleteImpactUpdate,
  impactErrorResponse,
  impactProfile,
  publishImpactUpdate,
} from "@/lib/project100/impact/server";
import { readLimitedBody, RequestBodyTooLarge } from "@/lib/http/read-limited-body";
import { MAX_UPLOAD_BYTES } from "@/lib/uploads/validate";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id)
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    const rate = await checkRateLimit({
      identifier: `project100-update:${session.user.id}`,
      maxRequests: 10,
      windowSeconds: 3600,
    });
    if (!rate.success)
      return createRateLimitResponse(
        rate,
        "You can share another update later.",
      );
    const db = createAdminClient(),
      profile = await impactProfile(db, session.user.id);
    const bytes = await readLimitedBody(request, MAX_UPLOAD_BYTES + 64 * 1024);
    const form = await new Response(new Uint8Array(bytes), { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData().catch(() => null);
    if (!form) return NextResponse.json({ message: "Invalid upload form." }, { status: 400 });
    await publishImpactUpdate(
      db,
      session.user.id,
      profile.full_name || "Group member",
      form,
    );
    return NextResponse.json({ saved: true });
  } catch (error) {
    if (error instanceof RequestBodyTooLarge) return NextResponse.json({ message: "Images must be 5MB or smaller." }, { status: 413 });
    return impactErrorResponse(error);
  }
}
export async function DELETE(request: NextRequest) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked) return blocked;
  try {
    const session = await getProject100Session(request);
    if (!session?.user.id)
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    const db = createAdminClient();
    await impactProfile(db, session.user.id);
    await deleteImpactUpdate(
      db,
      session.user.id,
      request.nextUrl.searchParams.get("id") ?? "",
    );
    return NextResponse.json({ removed: true });
  } catch (error) {
    return impactErrorResponse(error);
  }
}
