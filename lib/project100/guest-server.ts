import { createHash, randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { isTrustedRequestOrigin } from "@/lib/security/same-origin";
import { createAdminClient } from "@/lib/supabase/server";
import { isProject100ImpactPath, isProject100Token, project100GuestCookie, project100GuestSessionSeconds } from "./guest-access";

export const project100PrivateHeaders = { "Cache-Control": "private, no-store" };
export const project100CookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/",
  maxAge: project100GuestSessionSeconds,
} as const;

export const newProject100Token = () => randomBytes(32).toString("base64url");
export const project100TokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export function project100GuestToken(request: NextRequest) {
  const token = request.cookies?.get(project100GuestCookie)?.value;
  return isProject100Token(token) ? token : null;
}

type GuestProfile = {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  membership_status: "pending";
  notification_prefs: Record<string, unknown>;
  created_at: string;
};

export async function getProject100Guest(request: NextRequest): Promise<GuestProfile | null> {
  const token = project100GuestToken(request);
  if (!token) return null;
  const { data, error } = await createAdminClient().rpc("project100_guest_profile", { p_session: project100TokenHash(token) });
  if (error) throw new Error("Project100 session lookup unavailable.");
  return data as GuestProfile | null;
}

// Only Project100 route handlers call this. The Top100 auth helpers never
// interpret the separate cookie as a Supabase session or access token.
export async function getProject100Session(request: NextRequest) {
  if (isProject100ImpactPath(new URL(request.url).pathname) && !request.headers.has("authorization")
      && request.cookies?.get(project100GuestCookie)) {
    if (request.method !== "GET" && request.method !== "HEAD" && !isTrustedRequestOrigin(request)) return null;
    const guest = await getProject100Guest(request);
    return guest ? { user: { id: guest.id, email: guest.email } } : null;
  }
  return getServerSession(request);
}
