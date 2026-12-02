import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project100WelcomeView } from "@/lib/project100/impact/community-brand";
import type { Project100Language } from "@/lib/project100/locale";

const fixture = vi.hoisted(() => ({
  completed: null as boolean | null,
  community: null as Project100WelcomeView["community"],
  language: null as Project100Language | null,
}));
vi.mock("@/app/dashboard/_providers/dashboard-member", () => ({
  useDashboardMember: () => ({ member: { status: "approved", project100Language: fixture.language } }),
}));
vi.mock("@/app/dashboard/_components/project100/welcome-state", () => ({
  useProject100Welcome: () => fixture,
}));

import { Project100LaunchCard } from "@/app/dashboard/_components/project100-launch-card";
import { Project100LanguageProvider } from "@/app/dashboard/_components/project100/language";

function renderBanner() {
  return renderToStaticMarkup(<Project100LanguageProvider><Project100LaunchCard /></Project100LanguageProvider>);
}

describe("Project100 dashboard banner", () => {
  beforeEach(() => Object.assign(fixture, { completed: null, community: null, language: null }));

  it("shows the launch only after confirming a first visit", () => {
    expect(renderBanner()).not.toContain("has been launched");
    fixture.completed = false;
    expect(renderBanner()).toContain("Project100 Scholarship has been launched");
    fixture.language = "en";
    expect(renderBanner()).not.toContain("has been launched");
  });

  it("opens community selection for a returning member who has yet to join", () => {
    fixture.completed = true;
    const banner = renderBanner();
    expect(banner).toContain("Choose my community");
    expect(banner).toContain('href="/dashboard/me/project100-scholarship/groups"');
  });

  it("uses the member’s language and links directly to their community with its landmark", () => {
    fixture.community = { id: "member-group", slug: "cm", country: "Cameroon", state: null };
    fixture.language = "fr";
    const banner = renderBanner();
    expect(banner).toContain("Cameroun");
    expect(banner).toContain("Aller à ma communauté");
    expect(banner).toContain("mount-cameroon-from-buea.webp");
    expect(banner).toContain('href="/dashboard/me/project100-scholarship/groups/member-group"');
    expect(banner).not.toContain("17-delta.webp");
  });
});
