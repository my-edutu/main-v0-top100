import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { signedMediaUrl } from "@/lib/media/storage";
import type { ImpactProfileData, ProfileStory } from "@/components/project100/impact-profile";

export async function readSharedProfile(key: string): Promise<ImpactProfileData | null> {
  if (!z.uuid().safeParse(key).success) return null;
  const { data, error } = await createAdminClient().rpc("project100_shared_profile", { p_key: key });
  if (error) throw new Error("Project100 profile lookup unavailable.");
  if (!data) return null;
  const rows = data.stories as (Omit<ProfileStory,"image_url"> & { image_path: string | null })[];
  const stories = await Promise.all(rows.map(async ({ image_path, ...story }) => ({
    ...story, image_url: image_path ? await signedMediaUrl("project100-images", image_path, 300).catch(() => null) : null,
  })));
  return { name: data.name, bio: data.bio, avatar: data.avatar, community: data.community, children: data.children, stories };
}
