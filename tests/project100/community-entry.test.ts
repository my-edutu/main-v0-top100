import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), profile: vi.fn(), rpc: vi.fn(), from: vi.fn(), membership: vi.fn(),
}));
vi.mock("@/lib/auth-server", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc: mocks.rpc, from: mocks.from }),
}));
vi.mock("@/lib/project100/impact/server", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/project100/impact/server")>(),
  impactProfile: mocks.profile,
}));

import { GET } from "@/app/api/member/project100/impact/community/route";

const endpoint = "http://localhost:3000/api/member/project100/impact/community";
const community = {
  id: "00000000-0000-4000-8000-000000000040", slug: "cm", country: "Cameroon", state: null,
};
const query = {
  select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockReturnThis(),
  overrideTypes: mocks.membership,
};

describe("Project100 dashboard entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.mockResolvedValue({ user: { id: "signed-in-member" } });
    mocks.profile.mockResolvedValue({ id: "signed-in-member" });
    mocks.from.mockReturnValue(query);
    mocks.rpc.mockResolvedValue({ data: { completed: false }, error: null });
    mocks.membership.mockResolvedValue({ data: null, error: null });
  });

  it("returns only the signed-in member’s community, even without a completed introduction", async () => {
    mocks.membership.mockResolvedValue({ data: { community }, error: null });
    const response = await GET(new NextRequest(endpoint));
    expect(await response.json()).toEqual({ completed: false, community });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.profile).toHaveBeenCalledWith(expect.anything(), "signed-in-member");
    expect(mocks.from).toHaveBeenCalledOnce();
    expect(mocks.from).toHaveBeenCalledWith("project100_support_memberships");
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("member_id", "signed-in-member");
  });

  it("reports no community for a new member and denies anonymous access", async () => {
    expect(await (await GET(new NextRequest(endpoint))).json()).toEqual({ completed: false, community: null });
    mocks.session.mockResolvedValue(null);
    expect((await GET(new NextRequest(endpoint))).status).toBe(401);
    expect(mocks.from).toHaveBeenCalledOnce();
  });

  it("preserves the group tools response", async () => {
    const snapshot = { active: true, goal: null, candidates: [], myVote: null };
    mocks.rpc.mockResolvedValue({ data: snapshot, error: null });
    expect(await (await GET(new NextRequest(`${endpoint}?group=${community.id}`))).json()).toEqual(snapshot);
    expect(mocks.rpc).toHaveBeenCalledWith("project100_community_snapshot", {
      p_member: "signed-in-member", p_group: community.id,
    });
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
