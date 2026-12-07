import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), getSession: vi.fn(), limit: vi.fn(), send: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/auth-server", () => ({ getServerSession: mocks.getSession, getCurrentUser: async () => null }));
vi.mock("@/lib/rate-limit", () => ({ getClientIdentifier: () => "integration", rateLimitResponse: mocks.limit }));
vi.mock("@/lib/email/send", () => ({ sendTransactionalEmail: mocks.send }));

import { POST as access } from "@/app/api/project100/access/route";
import { GET as account, PATCH as patchAccount } from "@/app/api/member/project100/account/route";
import { GET as top100Profile } from "@/app/api/member/me/route";
import { project100GuestCookie, project100JoinUrl, project100ReturnPath } from "@/lib/project100/guest-access";
import { getProject100Session, project100TokenHash } from "@/lib/project100/guest-server";

const origin = "https://top100afl.com";
const email = "guest@example.test";
const referral = "A".repeat(43);
const verification = "B".repeat(43);
const guestCookie = `${project100GuestCookie}=${"C".repeat(43)}`;
const guest = { id: "guest-1", email, full_name: "Project100 Guest", membership_status: "pending", notification_prefs: {} };

function request(path: string, options: { body?: unknown; method?: string; cookie?: string; origin?: string } = {}) {
  return new NextRequest(origin + path, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: { origin: options.origin ?? origin, ...(options.cookie ? { cookie: options.cookie } : {}), "Content-Type": "application/json" },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

describe("Project100 invitation URLs", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["http://localhost:3000", "https://www.top100afl.com"],
    ["https://unrelated.example", "https://www.top100afl.com"],
    ["https://top100afl.com/", "https://top100afl.com"],
    ["https://www.top100afl.com", "https://www.top100afl.com"],
  ])("uses a public Top100 domain in production when configured with %s", (configured, expected) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", configured);
    expect(project100JoinUrl("http://localhost:3000").href).toBe(expected + "/project100/join");
  });

  it("keeps development invites on the preview server", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(project100JoinUrl("http://localhost:3000").href).toBe("http://localhost:3000/project100/join");
  });
});

describe("Project100 referral and account routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.limit.mockResolvedValue(null);
    mocks.getSession.mockResolvedValue(null);
    mocks.send.mockResolvedValue({ ok: true });
  });

  it.each([undefined, ""])("requests verification when a guest joins without a code (%s)", async referral => {
    mocks.rpc.mockResolvedValueOnce({ data: "send", error: null });
    const result = await access(request("/api/project100/access", { body: { action: "join", email, name: "Project100 Guest", referral } }));
    expect(result.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("project100_begin_guest_link", expect.objectContaining({ p_referral: null }));
    expect(mocks.send).toHaveBeenCalledOnce();
  });

  it("binds the organisation name to its email verification link", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: "send", error: null });
    const result = await access(request("/api/project100/access", { body: {
      action: "join", name: "Team contact", email, country: "Ghana", organisation: "  School Partners  ",
    } }));
    expect(result.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("project100_begin_organisation_link", expect.objectContaining({
      p_country: "Ghana", p_organisation: "School Partners", p_email: email,
    }));
  });

  it("accepts worldwide residence independently of dialing coverage and community membership", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: "send", error: null });
    const result = await access(request("/api/project100/access", { body: {
      action: "join", name: "Project100 Guest", email, country: "Pitcairn Islands",
    } }));
    expect(result.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("project100_begin_guest_link", expect.objectContaining({
      p_country: "Pitcairn Islands", p_referral: null,
    }));
    expect(mocks.send).toHaveBeenCalledOnce();
  });

  it("validates a supplied referral and sends a verification link without storing its secret", async () => {
    const route = "/api/project100/access";
    expect((await access(request(route, { body: { action: "join", email, name: "Project100 Guest", referral: "malformed" } }))).status).toBe(400);
    const join = { action: "join", email: "GUEST@example.test", name: "Project100 Guest", referral };
    mocks.rpc.mockResolvedValueOnce({ data: "invalid_referral", error: null });
    expect((await access(request(route, { body: join }))).status).toBe(403);
    expect(mocks.send).not.toHaveBeenCalled();

    mocks.rpc.mockResolvedValueOnce({ data: "send", error: null });
    const response = await access(request(route, { body: join }));
    expect(await response.json()).toEqual({ sent: true });
    expect(response.headers.get("set-cookie")).toBeNull();
    const sent = mocks.send.mock.calls[0][0];
    const link = new URL(sent.text.match(/https:\/\/\S+/)[0]);
    const token = new URLSearchParams(link.hash.slice(1)).get("verify")!;
    expect(link.pathname).toBe("/project100/join");
    expect(link.search).toBe("");
    expect(mocks.rpc).toHaveBeenLastCalledWith("project100_begin_guest_link", {
      p_link: project100TokenHash(token), p_email: email, p_name: "Project100 Guest", p_referral: project100TokenHash(referral),
    });
  });

  it("sets a separate, HTTP-only session only after redeeming the emailed token", async () => {
    const verify = request("/api/project100/access", { body: { action: "verify", token: verification } });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: guest.id, error: null });
    expect((await access(verify)).status).toBe(403);
    const result = await access(request("/api/project100/access", { body: { action: "verify", token: verification } }));
    expect(result.status).toBe(200);
    const cookie = result.cookies.get(project100GuestCookie)!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 2592000 });
    expect(mocks.rpc).toHaveBeenLastCalledWith("project100_redeem_guest_link", {
      p_link: project100TokenHash(verification), p_session: project100TokenHash(cookie.value),
    });
  });

  it("keeps the guest session inside Project100 and rejects broader preferences", async () => {
    mocks.rpc.mockResolvedValue({ data: guest, error: null });
    const response = await account(request("/api/member/project100/account", { cookie: guestCookie }));
    expect(await response.json()).toMatchObject({ member: { id: guest.id, project100Guest: true, status: "pending" }, notifications: [] });
    expect(await getProject100Session(request("/api/member/project100/impact", { cookie: guestCookie })))
      .toEqual({ user: { id: guest.id, email } });
    expect(await getProject100Session(request("/api/member/me", { cookie: guestCookie }))).toBeNull();
    expect(await getProject100Session(request("/api/admin/project100/impact", { cookie: guestCookie }))).toBeNull();
    expect((await top100Profile()).status).toBe(401);
    expect((await patchAccount(request("/api/member/project100/account", {
      method: "PATCH", cookie: guestCookie, body: { project100Language: "fr", membership_status: "approved" },
    }))).status).toBe(400);
  });

  it("never switches an expired guest request to an ambient Top100 account", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "other" } });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    const path = "/api/member/project100/impact";
    expect(await getProject100Session(request(path, { cookie: guestCookie }))).toBeNull();
    expect(mocks.getSession).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValue({ error: { code: "unavailable" } });
    const result = await account(request("/api/member/project100/account", { cookie: guestCookie }));
    expect(result.status).toBe(503);
    expect(result.headers.get("set-cookie")).toBeNull();
  });

  it("resumes a payment return in the selected language and strips other destinations", async () => {
    const base = "/dashboard/me/project100-scholarship";
    const id = "00000000-0000-4000-8000-000000000001";
    const next = base + "?contribution=" + id;
    expect(project100ReturnPath(next + "&extra=1")).toBe(next);
    for (const path of ["https://example.test", "/dashboard", base + "/../admin", "//example.test"]) {
      expect(project100ReturnPath(path)).toBe(base);
    }
    mocks.rpc.mockResolvedValue({ data: "send", error: null });
    expect((await access(request("/api/project100/access", { body: { action: "sign-in", email, language: "fr", next } }))).status).toBe(200);
    const message = mocks.send.mock.calls[0][0];
    const link = new URL(message.text.match(/https:\/\/\S+/)[0]);
    expect(link.searchParams.get("next")).toBe(next);
    expect(link.searchParams.get("lang")).toBe("fr");
    expect(message.subject).toContain("connexion");
  });

  it("limits the bytes read from a public access request before contacting the database", async () => {
    const result = await access(request("/api/project100/access", { body: { name: "a".repeat(8192) } }));
    expect(result.status).toBe(413);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("checks origin before creating an account or using a guest session to mutate community data", async () => {
    expect((await access(request("/api/project100/access", {
      origin: "https://elsewhere.example", body: { action: "sign-in", email },
    }))).status).toBe(403);
    expect(await getProject100Session(request("/api/member/project100/impact", {
      origin: "https://elsewhere.example", cookie: guestCookie, body: { action: "join" },
    }))).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
