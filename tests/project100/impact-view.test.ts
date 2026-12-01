import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/media/storage", () => ({
  signedMediaUrl: async () => {
    throw new Error("Storage unavailable");
  },
  uploadMedia: vi.fn(),
  deleteMedia: vi.fn(),
}));
import { loadImpact, loadImpactReportGoals, type ImpactDB } from "@/lib/project100/impact/server";
describe("Project100 partial image availability", () => {
  it("retains confirmed funding and the journal caption when a photo cannot be signed", async () => {
    const view = {
      groups: [
        {
          id: "group",
          raised: { NGN: 100000, USD: 0 },
          spent: { NGN: 0, USD: 0 },
        },
      ],
      updates: [
        {
          id: "update",
          caption: "School support delivered",
          image_path: "groups/private/photo.webp",
        },
      ],
      totals: { raised: { NGN: 100000, USD: 0 }, spent: { NGN: 0, USD: 0 } },
      projects: [],
      supporters: [],
      spending: [],
      contributions: [],
      membership: null,
    };
    const db = {
      rpc: async () => ({ data: view, error: null }),
    } as unknown as ImpactDB;
    const result = await loadImpact(db, "member");
    expect(result.totals.raised.NGN).toBe(100000);
    expect(result.updates[0]).toMatchObject({
      caption: "School support delivered",
      image_url: null,
      image_unavailable: true,
    });
  });
});

describe("Project100 report goals", () => {
  it("only reads and returns the goal figures shown on the report", async () => {
    const select = vi.fn().mockReturnValue({
      overrideTypes: async () => ({
        data: [{ group_id: "lagos", children: 10, target_minor: 30000, currency: "NGN" }],
        error: null,
      }),
    });
    const from = vi.fn().mockReturnValue({ select });
    const goals = await loadImpactReportGoals({ from } as unknown as ImpactDB);
    expect(from).toHaveBeenCalledWith("project100_community_goals");
    expect(select).toHaveBeenCalledWith("group_id,children,target_minor,currency");
    expect(goals).toEqual({ lagos: { children: 10, targetMinor: 30000, currency: "NGN" } });
  });
});
