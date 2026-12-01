import { NextRequest } from "next/server";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DEV_DASHBOARD_COOKIE, DEV_DASHBOARD_COOKIE_VALUE } from "@/lib/dev-dashboard/auth";
import { handleDemoMemberRequest } from "@/lib/dev-dashboard/handler";
import { createDemoDashboardStore } from "@/lib/dev-dashboard/store";

const groupId = "00000000-0000-4000-8000-000000000025";
const otherId = "00000000-0000-4000-8000-000000000026";
const headers = { host: "localhost:3000", cookie: `${DEV_DASHBOARD_COOKIE}=${DEV_DASHBOARD_COOKIE_VALUE}` };

describe("Project100 demo impact history", () => {
  it("publishes an update with a photo and serves its WebP from the local session", async () => {
    const store = createDemoDashboardStore();
    store.project100Membership = { group_id: groupId, residence_country: "Nigeria", residence_state: "Lagos" };
    const call = (path: string, segments: string[], init?: RequestInit) =>
      handleDemoMemberRequest(new NextRequest("http://localhost:3000" + path, { ...init, headers }), segments, store, "development");

    const draft = new FormData();
    draft.set("groupId", groupId);
    draft.set("caption", "We packed the school supplies for the next delivery.");
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: "#fff" } }).png().toBuffer();
    draft.set("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "school-supplies.png");

    const endpoint = "/api/member/project100/impact/updates";
    const segments = ["project100", "impact", "updates"];
    const saved = await call(endpoint, segments, { method: "POST", body: draft });
    expect(saved.status).toBe(200);

    const view = await call("/api/member/project100/impact?group=" + groupId, ["project100", "impact"]);
    const { updates } = await view.json();
    expect(updates).toEqual([expect.objectContaining({ group_id: groupId, caption: draft.get("caption") })]);
    const photo = await call(updates[0].image_url, segments);
    expect(photo.headers.get("content-type")).toBe("image/webp");
    expect((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format).toBe("webp");

    const elsewhere = await call("/api/member/project100/impact?group=" + otherId, ["project100", "impact"]);
    expect((await elsewhere.json()).updates).toEqual([]);
    const removed = await call(`${endpoint}?id=${updates[0].id}`, segments, { method: "DELETE" });
    expect(removed.status).toBe(200);
    expect((await call(updates[0].image_url, segments)).status).toBe(404);
  });

  it("requires permission and a photo for the dedicated journey uploader", async () => {
    const store = createDemoDashboardStore();
    store.project100Membership = { group_id: groupId, residence_country: "Nigeria", residence_state: "Lagos" };
    const draft = new FormData();
    draft.set("groupId", groupId);
    draft.set("caption", "Sorting donated books for the school.");
    draft.set("purpose", "journey-photo");
    const post = () => handleDemoMemberRequest(new NextRequest("http://localhost:3000/api/member/project100/impact/updates", {
      method: "POST", headers, body: draft,
    }), ["project100", "impact", "updates"], store, "development");
    expect(await (await post()).json()).toMatchObject({ message: expect.stringContaining("permission") });
    draft.set("photoPermission", "confirmed");
    expect(await (await post()).json()).toMatchObject({ message: expect.stringContaining("Choose a photo") });
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: "#fff" } }).png().toBuffer();
    draft.set("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "donated-books.png");
    expect((await post()).status).toBe(200);
    expect(store.project100Updates?.[0].membersOnly).toBe(true);
  });

  it("rejects publishing into a community the member has not joined", async () => {
    const store = createDemoDashboardStore();
    store.project100Membership = { group_id: groupId, residence_country: "Nigeria", residence_state: "Lagos" };
    const draft = new FormData();
    draft.set("groupId", otherId);
    draft.set("caption", "A draft for a different community.");
    const response = await handleDemoMemberRequest(new NextRequest("http://localhost:3000/api/member/project100/impact/updates", {
      method: "POST",
      headers,
      body: draft,
    }), ["project100", "impact", "updates"], store, "development");
    expect(response.status).toBe(403);
  });
});
