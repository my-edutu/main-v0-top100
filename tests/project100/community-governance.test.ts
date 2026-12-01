import { describe, expect, it } from "vitest";
import { communityGoalInput, communityLeader } from "@/lib/project100/impact/community";

describe("Project100 community goals", () => {
  it("multiplies exact minor units without rounding or currency conversion", () => {
    expect(communityGoalInput.parse({
      children: "10", cost: "30", currency: "USD", revision: 0,
    }).targetMinor).toBe(30000);
    expect(communityGoalInput.parse({
      children: "10", cost: "30.40", currency: "USD", revision: 0,
    }).targetMinor).toBe(30400);
  });

  it("rejects fractional children and goals beyond the supported amount", () => {
    for (const [children, cost] of [["2.5", "30"], ["1000", "1000000000"]]) {
      expect(communityGoalInput.safeParse({ children, cost, currency: "NGN", revision: 0 }).success).toBe(false);
    }
  });
});

describe("Project100 leader tally", () => {
  it("only reports a unique candidate with votes", () => {
    const candidate = { id: "a", name: "Amara", votes: 2 };
    expect(communityLeader([candidate, { id: "b", name: "Bola", votes: 1 }])).toBe(candidate);
    expect(communityLeader([candidate, { id: "b", name: "Bola", votes: 2 }])).toBeNull();
    expect(communityLeader([{ ...candidate, votes: 0 }])).toBeNull();
  });
});
