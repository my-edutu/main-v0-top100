import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/member/project100/impact/invites/route";
import { project100GuestCookie, isProject100Token } from "@/lib/project100/guest-access";
import { project100TokenHash } from "@/lib/project100/guest-server";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), profile: vi.fn(), insert: vi.fn(), limit: vi.fn(), rpc: vi.fn(),
}));
vi.mock("@/lib/auth-server", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/rate-limit", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/rate-limit")>(), checkRateLimit: mocks.limit,
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    rpc: mocks.rpc,
    from: (table: string) => {
      if (table === "profiles") return { select: () => ({ eq: () => ({ single: mocks.profile }) }) };
      if (table === "project100_referral_codes") return { insert: mocks.insert };
      throw Error("Unexpected database operation");
    },
  }),
}));

const origin = "https://top100afl.com";
const path = origin + "/api/member/project100/impact/invites";
const actor = "28c24ce6-eaf1-4415-8dbf-de515a7377b1";
function request(guest = false, source = origin) {
  return new NextRequest(path, { method: "POST", headers: {
    origin: source, cookie: guest ? project100GuestCookie + "=" + "x".repeat(43) : "session=member",
  } });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: actor } });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.profile.mockResolvedValue({ data: { id: actor, role: "user", membership_status: "approved" } });
  mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { expires_at: "2026-12-16" } }) }) });
});

it.each([false, true])("creates a single-use invitation for an eligible participant (guest=%s)", async guest => {
  if (guest) {
    mocks.rpc.mockResolvedValueOnce({ data: { id: actor } }).mockResolvedValueOnce({ data: true });
    mocks.profile.mockResolvedValue({ data: { id: actor, role: "guest", membership_status: "pending" } });
  }
  const result = await POST(request(guest));
  expect(result.status).toBe(201);
  expect(result.headers.get("cache-control")).toContain("no-store");
  const { code } = await result.json();
  expect(isProject100Token(code)).toBe(true);
  expect(mocks.insert).toHaveBeenCalledWith({
    created_by: actor, label: "Member invitation", max_uses: 1, token_hash: project100TokenHash(code),
  });
});

it("rejects cross-origin requests, revoked guests and ineligible members", async () => {
  expect((await POST(request(true, "https://example.invalid"))).status).toBe(403);
  mocks.rpc.mockResolvedValueOnce({ data: null });
  expect((await POST(request(true))).status).toBe(401);
  mocks.profile.mockResolvedValue({ data: { id: actor, role: "user", membership_status: "pending" } });
  expect((await POST(request())).status).toBe(403);
  expect(mocks.insert).not.toHaveBeenCalled();
});

it("does not issue a code after the member reaches the limit", async () => {
  mocks.limit.mockResolvedValue({ success: false, limit: 10, reset: Date.now() + 60000, remaining: 0 });
  expect((await POST(request())).status).toBe(429);
  expect(mocks.insert).not.toHaveBeenCalled();
});
