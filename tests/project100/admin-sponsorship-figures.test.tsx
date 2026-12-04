import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ImpactReportGoals } from "@/lib/project100/impact/types";
import Project100AdminPage from "@/app/admin/project100-scholarship/page";

const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/app/dashboard/_components/project100/shared", async importOriginal => ({
  ...await importOriginal<typeof import("@/app/dashboard/_components/project100/shared")>(),
  useImpact: load,
}));

function render(goals: ImpactReportGoals | null) {
  const raised = { NGN: 50000, USD: 0 };
  const spent = { NGN: 0, USD: 0 };
  load.mockReturnValue({ view: {
    groups: [{ id: "a", name: "First community", country: "Nigeria", state: "Lagos", members: 65, raised },
      { id: "b", name: "Second community", country: "Ghana", state: null, members: 10, raised }], reportGoals: goals, totals: { raised, spent },
  } });
  return renderToStaticMarkup(<Project100AdminPage />);
}

describe("Project100 sponsorship figures", () => {
  it("keeps planned children, team fundraising goals and membership independent", () => {
    const html = render({
      a: { children: 12, targetMinor: 24000000, currency: "NGN" },
      b: { children: 3, targetMinor: 60000, currency: "USD" },
    });
    expect(html).toMatch(/Children teams plan to sponsor<\/dt><dd[^>]*>15<\/dd>/);
    expect(html).toMatch(/Community members<\/dt><dd[^>]*>75<\/dd>/);
    expect(html).toContain("240,000");
    expect(html).toContain("600");
    expect(html).toContain("2 teams have set goals");
  });

  it("distinguishes an unavailable goal report from zero submitted goals", () => {
    expect(render(null)).toMatch(/Children teams plan to sponsor<\/dt><dd[^>]*>Unavailable/);
    expect(render({})).toMatch(/Children teams plan to sponsor<\/dt><dd[^>]*>0</);
  });
});
