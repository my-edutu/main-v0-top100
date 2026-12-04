import "server-only";
import { signedMediaUrl } from "@/lib/media/storage";
import { createAdminClient } from "@/lib/supabase/server";
import type { ImpactCurrency } from "./types";

type Community = {
  id: string;
  slug: string;
  country: string;
  state: string | null;
  goal: { children: number; target_minor: number; currency: ImpactCurrency } | null;
  latest: { created_at: string }[];
};

export async function readPublicCommunities() {
  const { data, error } = await createAdminClient().from("project100_support_groups")
    .select("id,slug,country,state,goal:project100_community_goals(children,target_minor,currency),latest:project100_support_updates(created_at)")
    .eq("active", true)
    .eq("latest.public_story", true)
    .eq("latest.members_only", false)
    .order("created_at", { referencedTable: "latest", ascending: false })
    .limit(1, { referencedTable: "latest" })
    .order("name")
    .overrideTypes<Community[], { merge: false }>();
  if (error) throw new Error("Community directory unavailable.");
  return data;
}

export const storyPageSize = 6;

export async function readPublicUpdates(groupId: string, page = 1) {
  const { data, error } = await createAdminClient().from("project100_support_updates")
    .select("id,caption,created_at,image_path,author:profiles!author_id(full_name),project100_support_groups!inner(active)")
    .eq("group_id", groupId).eq("project100_support_groups.active", true)
    .eq("public_story", true).eq("members_only", false)
    .eq("author.is_public", true).eq("author.membership_status", "approved")
    .order("created_at", { ascending: false }).order("id").range((page - 1) * storyPageSize, page * storyPageSize - 1)
    .overrideTypes<{ id: string; caption: string; created_at: string; image_path: string | null; author: { full_name: string | null } | null }[], { merge: false }>();
  if (error) throw new Error("Community updates unavailable.");
  return Promise.all(data.map(async ({ id, caption, created_at, image_path, author }) => ({
    id, caption, created_at, author: author?.full_name ?? null,
    image: image_path ? await signedMediaUrl("project100-images", image_path, 300).catch(() => null) : null,
  })));
}

type CommunityDetail = Omit<Community, "latest"> & {
  members: { count: number }[];
  stories: { count: number }[];
};

export async function readPublicCommunity(slug: string) {
  const { data, error } = await createAdminClient().from("project100_support_groups")
    .select("id,slug,country,state,goal:project100_community_goals(children,target_minor,currency),members:project100_support_memberships(count),stories:project100_support_updates(count)")
    .eq("active", true).eq("slug", slug)
    .eq("stories.public_story", true).eq("stories.members_only", false)
    .maybeSingle<CommunityDetail>();
  if (error) throw new Error("Community report unavailable.");
  return data;
}

export const memberPageSize = 12;
type MemberRow = {
  member_id: string;
  profiles: {
    full_name: string;
    headline: string | null;
    bio: string | null;
    avatar_url: string | null;
  };
};

export async function readPublicMembers(groupId: string, page: number) {
  const start = (page - 1) * memberPageSize;
  const { data, count, error } = await createAdminClient().from("project100_support_memberships")
    .select("member_id,profiles!inner(full_name,headline,bio,avatar_url),project100_support_groups!inner(active)", { count: "exact" })
    .eq("group_id", groupId).eq("project100_support_groups.active", true)
    .eq("profiles.is_public", true).eq("profiles.membership_status", "approved")
    .not("profiles.full_name", "is", null)
    .order("member_id").range(start, start + memberPageSize - 1)
    .overrideTypes<MemberRow[], { merge: false }>();
  if (error) throw new Error("Public member profiles unavailable.");
  const slugs = new Map<string, string>();
  if (data.length) {
    const awardees = await createAdminClient().from("awardees")
      .select("profile_id,slug").eq("is_public", true)
      .in("profile_id", data.map(person => person.member_id)).order("slug");
    if (awardees.error) throw new Error("Public awardee profiles unavailable.");
    for (const awardee of awardees.data) {
      if (awardee.slug) slugs.set(awardee.profile_id, awardee.slug);
    }
  }
  return {
    profiles: data.map(({ member_id, profiles }) => ({ ...profiles, awardeeSlug: slugs.get(member_id) })),
    total: count ?? 0,
  };
}
