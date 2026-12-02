import { describe, expect, it } from "vitest";
import { getProject100GroupNavigation } from "@/lib/project100/impact/navigation";

const lagosId = "00000000-0000-4000-8000-000000000025";
const group = `/dashboard/me/project100-scholarship/groups/${lagosId}`;
const bayelsa = "/dashboard/me/project100-scholarship/groups/00000000-0000-4000-8000-000000000006";

describe("Project100 group navigation", () => {
  it.each([
    ["", "overview"],
    ["/goal", "overview"],
    ["/plans", "overview"],
    ["/updates", "community"],
    ["/leader", "community"],
    ["/reminders", "community"],
    ["/people", "community"],
    ["/forms", "community"],
    ["/support", "contribute"],
    ["/give", "contribute"],
    ["/journey", "overview"],
    ["/journey/contribution/00000000-0000-4000-8000-000000000001", "contribute"],
    ["/journey/contribution/00000000-0000-4000-8000-000000000001/", "contribute"],
    ["/journey/candidate/00000000-0000-4000-8000-000000000001", "overview"],
    ["/candidate", "overview"],
    ["/photos", "overview"],
    ["/community", "community"],
  ])("tracks the current group screen at %s", (suffix, active) => {
    expect(getProject100GroupNavigation(group + suffix)).toEqual({ groupPath: group, active });
  });

  it.each(["", "/plans", "/support", "/community", "/updates", "/journey/contribution/00000000-0000-4000-8000-000000000001"])(
    "keeps the joined group's tabs while visiting another group at %s",
    suffix => expect(getProject100GroupNavigation(bayelsa + suffix, lagosId)).toEqual({ groupPath: group, active: null }),
  );

  it("keeps the current tab active inside the joined group", () => {
    expect(getProject100GroupNavigation(`${group}/community`, lagosId)).toEqual({ groupPath: group, active: "community" });
  });

  it.each(["/dashboard/me", "/dashboard/me/project100-scholarship/groups", group + "/unknown"])(
    "leaves navigation outside group screens alone at %s",
    path => expect(getProject100GroupNavigation(path)).toBeNull(),
  );
});
