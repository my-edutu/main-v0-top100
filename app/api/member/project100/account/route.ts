import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mapProfileToMember } from "@/lib/member-hub-server";
import { isTrustedRequestOrigin } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { project100GuestCookie } from "@/lib/project100/guest-access";
import { getProject100Guest, project100CookieOptions, project100GuestToken, project100PrivateHeaders, project100TokenHash } from "@/lib/project100/guest-server";
import { project100Languages } from "@/lib/project100/locale";

const languagePatch = z.strictObject({ project100Language: z.enum(project100Languages) });
const respond = (data: object, status = 200) => NextResponse.json(data, { status, headers: project100PrivateHeaders });
function signedOut() {
  const result = respond({ message: "Sign in to Project100 to continue." }, 401);
  result.cookies.set(project100GuestCookie, "", { ...project100CookieOptions, maxAge: 0 });
  return result;
}
async function accountProfile(request: NextRequest) {
  try {
    return await getProject100Guest(request) ?? signedOut();
  } catch {
    return respond({ message: "Project100 sign-in is temporarily unavailable." }, 503);
  }
}

export async function GET(request: NextRequest) {
  const profile = await accountProfile(request);
  if (profile instanceof Response) return profile;
  return respond({ member: { ...mapProfileToMember(profile), project100Guest: true }, notifications: [] });
}

export async function PATCH(request: NextRequest) {
  if (!isTrustedRequestOrigin(request)) return respond({ message: "Cross-origin request blocked." }, 403);
  const profile = await accountProfile(request);
  if (profile instanceof Response) return profile;
  const patch = languagePatch.safeParse(await request.json().catch(() => null));
  if (!patch.success) return respond({ message: "Choose English or French for Project100." }, 400);
  const { error } = await createAdminClient().rpc("merge_profile_notification_prefs", {
    p_profile_id: profile.id, p_patch: patch.data,
  });
  if (error) return respond({ message: "Could not save your language. Try again." }, 503);
  return GET(request);
}

export async function DELETE(request: NextRequest) {
  if (!isTrustedRequestOrigin(request)) return respond({ message: "Cross-origin request blocked." }, 403);
  const token = project100GuestToken(request);
  if (token) {
    const { error } = await createAdminClient().from("project100_guest_sessions").delete().eq("token_hash", project100TokenHash(token));
    if (error) return respond({ message: "Could not sign out. Please try again." }, 503);
  }
  const result = respond({ signedOut: true });
  result.cookies.set(project100GuestCookie, "", { ...project100CookieOptions, maxAge: 0 });
  return result;
}
