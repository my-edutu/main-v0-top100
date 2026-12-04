import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createAdminClient } from "@/lib/supabase/server";
import { signedMediaUrl } from "@/lib/media/storage";
import { readPublicCommunities, readPublicCommunity, readPublicMembers, readPublicUpdates } from "@/lib/project100/impact/public-reports.server";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/media/storage", () => ({ signedMediaUrl: vi.fn() }));

function respondWith(rows: unknown[]) {
  const fetch = vi.fn(async (_url: RequestInfo | URL) => Response.json(rows));
  vi.mocked(createAdminClient).mockReturnValue(createClient("https://example.test", "test-key", { global: { fetch } }));
  return () => new URL(String(fetch.mock.calls[0][0])).searchParams;
}

describe("public community reports", () => {
  it("selects active communities and ignores private activity when choosing a featured report", async () => {
    const query = respondWith([]);
    await readPublicCommunities();
    expect(query().get("active")).toBe("eq.true");
    expect(query().get("latest.public_story")).toBe("eq.true");
    expect(query().get("latest.members_only")).toBe("eq.false");
  });

  it("restricts the community statistics to the requested active group and public stories", async () => {
    const query = respondWith([]);
    await readPublicCommunity("ng-abia");
    expect(query().get("slug")).toBe("eq.ng-abia");
    expect(query().get("active")).toBe("eq.true");
    expect(query().get("stories.public_story")).toBe("eq.true");
    expect(query().get("stories.members_only")).toBe("eq.false");
  });

  it("lists only approved public profiles from the selected active group", async () => {
    const query = respondWith([]);
    await readPublicMembers("group", 2);
    expect(query().get("group_id")).toBe("eq.group");
    expect(query().get("profiles.is_public")).toBe("eq.true");
    expect(query().get("profiles.membership_status")).toBe("eq.approved");
    expect(query().get("project100_support_groups.active")).toBe("eq.true");
    expect(query().get("offset")).toBe("12");
  });

  it("requests only public stories in the selected active group and retains captions if photos fail", async () => {
    const row = { id: "story", caption: "Books delivered.", created_at: "2026-12-01", image_path: "groups/example/photo.webp" };
    const query = respondWith([row]);
    vi.mocked(signedMediaUrl).mockRejectedValueOnce(new Error("Image unavailable"));
    expect(await readPublicUpdates("group")).toEqual([{ id: row.id, caption: row.caption, created_at: row.created_at, image: null, author: null }]);
    expect(query().get("group_id")).toBe("eq.group");
    expect(query().get("public_story")).toBe("eq.true");
    expect(query().get("members_only")).toBe("eq.false");
    expect(query().get("project100_support_groups.active")).toBe("eq.true");
    expect(query().get("select")).toContain("project100_support_groups!inner(active)");
  });
});
