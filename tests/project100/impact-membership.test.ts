import { describe, expect, it, vi } from "vitest";
import { joinImpact, loadImpact, loadMemberContributionTotal, type ImpactDB } from "@/lib/project100/impact/server";
import type { ImpactContribution } from "@/lib/project100/impact/types";

const lagos = "00000000-0000-4000-8000-000000000001";
const ghana = "00000000-0000-4000-8000-000000000002";
const accra = "00000000-0000-4000-8000-000000000003";
const nigeria = "00000000-0000-4000-8000-000000000004";
const payment: ImpactContribution = {
  id: "paid", group_id: lagos, currency: "NGN", amount_minor: 125050,
  display_name: "Anonymous supporter", status: "paid",
  paid_at: "2026-12-02T08:00:00Z", created_at: "2026-12-02T08:00:00Z",
};

describe("Project100 personal contribution total", () => {
  it("sums confirmed payments for this community and keeps currencies separate", async () => {
    const from = vi.fn();
    const db = { from } as unknown as ImpactDB;
    const recent: ImpactContribution[] = [
      payment, { ...payment, id: "usd", currency: "USD", amount_minor: 2000 },
      { ...payment, id: "ghana", group_id: ghana },
      { ...payment, id: "pending", status: "pending", paid_at: null },
      { ...payment, id: "review", status: "needs_review" },
      { ...payment, id: "unconfirmed", paid_at: null },
    ];
    await expect(loadMemberContributionTotal(db, "member", lagos, recent)).resolves.toEqual({ NGN: 125050, USD: 2000 });
    expect(from).not.toHaveBeenCalled();
  });

  it("gets an atomic total when the recent history is truncated", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { NGN: 200000000, USD: 2000 }, error: null });
    const db = { rpc } as unknown as ImpactDB;
    const recent = Array.from({ length: 100 }, () => payment);
    expect(await loadMemberContributionTotal(db, "member", lagos, recent)).toEqual({ NGN: 200000000, USD: 2000 });
    expect(rpc).toHaveBeenCalledWith("project100_member_funding_total", { p_member: "member", p_group: lagos });
    rpc.mockResolvedValue({ data: null, error: {} });
    expect(await loadMemberContributionTotal(db, "member", lagos, recent)).toBeNull();
  });
});

describe("Project100 group choice", () => {
  it("accepts a destination independently of residence and retains the first confirmed group", async () => {
    const geography: Record<string, { country: string; state: string | null }> = {
      [lagos]: { country: "Nigeria", state: "Lagos" },
      [ghana]: { country: "Ghana", state: null },
      [accra]: { country: "Ghana", state: "Accra" },
      [nigeria]: { country: "Nigeria", state: null },
    };
    let saved: { group_id: string; residence_country: string } | undefined;
    const insert = vi.fn(async (values: typeof saved, options: { ignoreDuplicates: boolean }) => {
      if (!saved || !options.ignoreDuplicates) saved = values;
      return { error: null };
    });
    const db = {
      from(table: string) {
        if (table === "project100_support_groups") {
          return {
            select: () => ({
              eq: (_field: string, id: string) => ({
                maybeSingle: async () => ({ data: { id, active: true, ...geography[id] }, error: null }),
              }),
            }),
          };
        }
        return {
          upsert: insert,
          select: () => ({ eq: () => ({ single: async () => ({ data: saved, error: null }) }) }),
        };
      },
    } as unknown as ImpactDB;

    await expect(joinImpact(db, "member", { groupId: accra })).rejects.toMatchObject({ status: 409 });
    await expect(joinImpact(db, "member", { groupId: nigeria })).rejects.toMatchObject({ status: 409 });
    expect(insert).not.toHaveBeenCalled();
    await expect(joinImpact(db, "member", { groupId: ghana }, "Lagos, Nigeria")).resolves.toEqual({ groupId: ghana });
    await expect(joinImpact(db, "member", { groupId: ghana }, "Lagos, Nigeria")).resolves.toEqual({ groupId: ghana });
    await expect(joinImpact(db, "member", { groupId: lagos })).rejects.toMatchObject({ status: 409 });
    expect(saved).toMatchObject({ group_id: ghana, residence_country: "Nigeria" });
    expect(insert).toHaveBeenLastCalledWith(expect.anything(), { onConflict: "member_id", ignoreDuplicates: true });
  });

  it("loads visible approved member names only for the viewer's own group", async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      neq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [{ profiles: { full_name: "Ada Okafor" } }], error: null }),
    };
    const contact = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({data:{whatsapp_url:"https://chat.whatsapp.com/testinvite123"},error:null}) };
    const from = vi.fn((table:string) => table === "project100_group_contacts" ? contact : query);
    const db = {
      from,
      rpc: async () => ({
        error: null,
        data: {
          groups: [], updates: [],
          membership: { group_id: lagos },
          totals: { raised: { NGN: 0, USD: 0 }, spent: { NGN: 0, USD: 0 } },
        },
      }),
    } as unknown as ImpactDB;

    expect((await loadImpact(db, "member", ghana)).memberNames).toBeUndefined();
    expect(from).not.toHaveBeenCalled();
    const ownGroup = await loadImpact(db, "member", lagos);
    expect(ownGroup.memberNames).toEqual(["Ada Okafor"]);
    expect(ownGroup.communityWhatsapp).toBe("https://chat.whatsapp.com/testinvite123");
    expect(contact.eq).toHaveBeenCalledWith("group_id",lagos);
    expect(query.select).toHaveBeenCalledWith("profiles!inner(full_name)");
    expect(query.eq.mock.calls).toEqual([
      ["group_id", lagos],
      ["profiles.is_public", true],
      ["profiles.membership_status", "approved"],
    ]);
    expect(query.neq).toHaveBeenCalledWith("member_id", "member");
  });
});
