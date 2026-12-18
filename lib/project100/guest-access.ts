import { project100Path } from "./impact/navigation";

export const project100JoinPath = "/project100/join";

export function project100JoinUrl(currentOrigin: string) {
  if (process.env.NODE_ENV !== "production") return new URL(project100JoinPath, currentOrigin);
  // Keep the configured public alias for the host-only guest session cookie.
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  const origin = configured === "https://top100afl.com" ? configured : "https://www.top100afl.com";
  return new URL(project100JoinPath, origin);
}

export const project100SignInPath = `${project100JoinPath}?mode=sign-in`;
export const project100GuestCookie = process.env.NODE_ENV === "production"
  ? "__Host-top100-project100" : "top100-project100";
export const project100GuestSessionSeconds = 60 * 60 * 24 * 30;
export const project100AccountEndpoint = "/api/member/project100/account";
export const project100AccessEndpoint = "/api/project100/access";
export const project100MemberImpactEndpoint = "/api/member/project100/impact";

export function isProject100DashboardPath(pathname: string) {
  return pathname === project100Path || pathname.startsWith(`${project100Path}/`);
}

export function isProject100ImpactPath(pathname: string) {
  return pathname === project100MemberImpactEndpoint || pathname.startsWith(`${project100MemberImpactEndpoint}/`);
}

export function isProject100Token(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{43}$/.test(value);
}

// A sign-in link can resume a community page or a payment return. Rebuild the
// destination from supported path characters and payment identifiers only.
export function project100ReturnPath(value: unknown) {
  if (typeof value !== "string" || value.length > 512) return project100Path;
  const [path, query] = value.split("?");
  const isOperationsManagerApplication = path === "/project100/operations-manager";
  if ((!isProject100DashboardPath(path) && !isOperationsManagerApplication) || !/^\/[a-zA-Z0-9/-]+$/.test(path) || path.includes("//")) return project100Path;
  const kept = new URLSearchParams();
  if (path === project100Path) {
    const params = new URLSearchParams(query);
    for (const key of ["contribution", "group"]) {
      const id = params.get(key);
      if (id && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) kept.set(key, id);
    }
  }
  return kept.size ? `${path}?${kept}` : path;
}

export function project100SignInFor(destination: string) {
  const next = project100ReturnPath(destination);
  return next === project100Path ? project100SignInPath : `${project100SignInPath}&next=${encodeURIComponent(next)}`;
}
