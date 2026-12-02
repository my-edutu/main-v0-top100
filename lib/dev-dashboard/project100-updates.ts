import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { ZodError } from "zod";
import { ImpactPhotoError, readImpactPhoto } from "@/lib/project100/impact/images";
import { readImpactUpdateDraft } from "@/lib/project100/impact/validation";
import type { DemoDashboardStore } from "./store";

const endpoint = "/api/member/project100/impact/updates";

export async function demoProject100Updates(request: NextRequest, store: DemoDashboardStore) {
  const memberId = store.profile.id;
  const joinedGroup = store.project100Membership?.group_id;
  const updates = store.project100Updates ??= [];

  if (request.method === "POST") {
    try {
      const form = await request.formData();
      const { groupId, caption, journeyPhoto } = readImpactUpdateDraft(form);
      if (groupId !== joinedGroup)
        return Response.json({ message: "Join this group before sharing an update." }, { status: 403 });

      const photo = await readImpactPhoto(form.get("file"));
      if (journeyPhoto && !photo) return Response.json({ message: "Choose a photo to upload." }, { status: 400 });
      const id = randomUUID();
      updates.unshift({
        photo,
        membersOnly: journeyPhoto && form.get("publicStoryPermission") !== "confirmed",
        publicStory: form.get("publicStoryPermission") === "confirmed",
        update: {
          id, group_id: groupId, author_id: memberId, author_name: store.profile.name,
          caption, image_url: photo ? `${endpoint}?id=${id}` : null,
          created_at: new Date().toISOString(),
        },
      });
      // Match the history size in production and bound the local preview store.
      updates.length = Math.min(updates.length, 100);
      return Response.json({ saved: true });
    } catch (error) {
      if (error instanceof ZodError)
        return Response.json({ message: error.issues[0]?.message ?? "Check the update details." }, { status: 400 });
      if (error instanceof ImpactPhotoError)
        return Response.json({ message: error.message }, { status: 400 });
      if (error instanceof TypeError)
        return Response.json({ message: "Could not read the update form." }, { status: 400 });
      throw error;
    }
  }

  if (request.method !== "GET" && request.method !== "DELETE")
    return Response.json({ message: "Method not allowed." }, { status: 405 });

  const id = request.nextUrl.searchParams.get("id");
  const index = updates.findIndex(({ update }) =>
    update.id === id && update.group_id === joinedGroup && update.author_id === memberId,
  );
  if (request.method === "GET" && updates[index]?.photo) {
    return new Response(new Uint8Array(updates[index].photo), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  }
  if (request.method === "DELETE" && index >= 0) {
    updates.splice(index, 1);
    return Response.json({ removed: true });
  }
  return Response.json({ message: "Impact update not found." }, { status: 404 });
}
