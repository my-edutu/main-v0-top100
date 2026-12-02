import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getProject100Session, project100PrivateHeaders } from "@/lib/project100/guest-server";
import { checkDB, ImpactError, impactErrorResponse, impactProfile } from "@/lib/project100/impact/server";
import { createAdminClient } from "@/lib/supabase/server";
import { rejectCrossOriginMutation } from "@/lib/security/same-origin";

async function sharing(request: NextRequest) {
  try {
    if (request.method !== "GET") {
      const blocked = rejectCrossOriginMutation(request);
      if (blocked) return blocked;
    }
    const session = await getProject100Session(request);
    if (!session) throw new ImpactError("Authentication required.", 401);
    const db = createAdminClient();
    const member = session.user.id;
    await impactProfile(db, member);
    const memberships = db.from("project100_support_memberships");
    if (request.method === "POST") {
      // Concurrent enable requests all return the same link until it is disabled.
      const { error } = await memberships.update({ share_key: randomUUID() }).eq("member_id", member).is("share_key", null);
      checkDB(error);
    } else if (request.method === "DELETE") {
      const { error } = await memberships.update({ share_key: null }).eq("member_id", member);
      checkDB(error);
    }
    const { data, error } = await memberships.select("share_key").eq("member_id", member).maybeSingle();
    checkDB(error);
    if (!data) throw new ImpactError("Choose your community first.", 409);
    return NextResponse.json({ key: data.share_key }, { headers: project100PrivateHeaders });
  } catch (error) { return impactErrorResponse(error); }
}

export { sharing as GET, sharing as POST, sharing as DELETE };
