import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), from: vi.fn(), snapshot: vi.fn(), goals: vi.fn(),
}));
vi.mock("@/lib/api/require-admin", () => ({ requireAdmin: mocks.guard }));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ from: mocks.from }) }));
vi.mock("@/lib/project100/impact/server", () => ({ loadImpact: mocks.snapshot, loadImpactReportGoals: mocks.goals }));
import { GET } from "@/app/api/admin/project100/impact/route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ user: { id: "admin" } });
  mocks.snapshot.mockResolvedValue({ groups: [] });
  mocks.goals.mockResolvedValue({});
});

it("reports weekly joins and paid contributions separately from the referral queues", async () => {
  const since = vi.fn().mockResolvedValueOnce({ count: 12 }).mockResolvedValueOnce({ count: 5 });
  const status = vi.fn().mockReturnValueOnce({ gte: since }).mockResolvedValueOnce({ count: 3 })
    .mockResolvedValueOnce({ count: null, error: { message: "unavailable" } });
  mocks.from.mockReturnValue({ select: () => ({ eq: status, gte: since }) });
  const response = await GET(new NextRequest("http://localhost/api/admin/project100/impact?report=1"));
  expect((await response.json()).adminStats).toEqual({ joinsThisWeek: 12, paymentsThisWeek: 5, awaitingReview: 3, verifiedReferrals: null });
  expect(status.mock.calls).toEqual([["status", "paid"], ["status", "submitted"], ["status", "verified"]]);
  expect(since.mock.calls[0][0]).toBe("joined_at");
  expect(since.mock.calls[1]).toEqual(["paid_at", since.mock.calls[0][1]]);
  expect(response.headers.get("cache-control")).toContain("no-store");
});

it("rejects unauthorized report requests before reading operational counts", async () => {
  mocks.guard.mockResolvedValue({ error: new Response(null, { status: 403 }) });
  expect((await GET(new NextRequest("http://localhost/api/admin/project100/impact?report=1"))).status).toBe(403);
  expect(mocks.from).not.toHaveBeenCalled();
});
