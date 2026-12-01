import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { candidateConsentVersion } from "@/lib/project100/impact/candidates";
import { documentHref } from "@/lib/project100/impact/records";
import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from "@/lib/dev-dashboard/auth";
import { handleDemoMemberRequest } from "@/lib/dev-dashboard/handler";
import { createDemoDashboardStore } from "@/lib/dev-dashboard/store";

const services = vi.hoisted(() => ({ session: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/auth-server", () => ({ getServerSession: services.session }));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({ from: services.from }) }));
import { GET as getDocument } from "@/app/api/member/project100/impact/documents/route";

const groupId = "00000000-0000-4000-8000-000000000025";
const recordId = "00000000-0000-4000-8000-000000000123";
const origin = "http://localhost:3000";
const previewHeaders = {
  host: "localhost:3000", origin,
  cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}`, "Content-Type": "application/json",
};
const referral = {
  submissionId: recordId, groupId, candidateName: "Fictional student", country: "Nigeria", state: "Lagos",
  community: "Example community", school: "Example school", stage: "delivered",
  support: ["fees", "books", "uniform"], story: "Optional example story",
  consent: { source: "school", signature: "Sample submitter", accepted: true, version: candidateConsentVersion },
};

function createPreview() {
  const store = createDemoDashboardStore();
  store.project100Membership = { group_id: groupId, residence_country: "Nigeria", residence_state: "Lagos" };
  return (path: string, data?: unknown) => {
    const url = new URL(`/api/member/project100/impact${path}`, origin);
    return handleDemoMemberRequest(new NextRequest(url, data ? {
      method: "POST", headers: previewHeaders, body: JSON.stringify(data),
    } : { headers: previewHeaders }), url.pathname.split("/").slice(3), store, "development");
  };
}

function privateQuery(data: unknown) {
  return {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
    single: vi.fn().mockResolvedValue({ data, error: null }),
  };
}

describe("Project100 Impact journey", () => {
  beforeEach(() => vi.resetAllMocks());

  it("requires signed consent and group membership and stores a member-safe, idempotent record", async () => {
    const preview = createPreview();
    expect((await preview("/candidates", { ...referral, consent: { ...referral.consent, accepted: false } })).status).toBe(400);
    expect((await preview("/candidates", { ...referral, groupId: recordId })).status).toBe(403);
    const saved = await preview("/candidates", referral);
    expect(saved.status).toBe(201);
    const { candidate } = await saved.json();
    expect(await (await preview("/candidates", referral)).json()).toEqual({ candidate });
    expect(await (await preview("/candidates")).json()).toEqual({ candidates: [candidate] });
    expect(candidate).not.toHaveProperty("candidate_name");
    expect(candidate).not.toHaveProperty("consent_signature");
    expect((await preview(`/documents?kind=certificate&source=candidate&id=${candidate.id}`)).status).toBe(409);
  });

  it("returns downloadable PDFs with private tracking links for a confirmed contribution", async () => {
    const preview = createPreview();
    const result = await preview("", { action: "checkout", input: {
      groupId, amount: "1250.50", currency: "NGN", attribution: "personal", anonymous: true, idempotencyKey: recordId,
    } });
    const { contributionId } = await result.json();
    for (const kind of ["receipt", "certificate"]) {
      const response = await preview(`/documents?kind=${kind}&source=contribution&id=${contributionId}`);
      expect(response.ok).toBe(true);
      expect(response.headers.get("Content-Type")).toBe("application/pdf");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
      expect(pdf).toMatch(/^%PDF-1\.4/);
      expect(pdf).toContain(`/journey/contribution/${contributionId}`);
    }
  }, 15_000);

  it("scopes document lookups to the authenticated owner and rejects reversed and unconfirmed payment", async () => {
    const request = new NextRequest(new URL(documentHref("receipt", "contribution", recordId), origin));
    services.session.mockResolvedValue(null);
    expect((await getDocument(request)).status).toBe(401);
    services.session.mockResolvedValue({ user: { id: "owner" } });
    const profile = privateQuery({ membership_status: "approved" });
    const contribution = privateQuery(null);
    services.from.mockReturnValueOnce(profile).mockReturnValueOnce(contribution);
    expect((await getDocument(request)).status).toBe(404);
    expect(contribution.eq).toHaveBeenCalledWith("member_id", "owner");
    expect(contribution.eq).toHaveBeenCalledWith("id", recordId);

    for (const record of [{ status: "pending", paid_at: null }, { status: "needs_review", paid_at: new Date().toISOString() }]) {
      services.from.mockReturnValueOnce(profile).mockReturnValueOnce(privateQuery(record));
      expect((await getDocument(request)).status).toBe(409);
    }
  });
});
