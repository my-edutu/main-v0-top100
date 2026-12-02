import { getDemoDashboardStore } from "./store";
import { demoProject100Groups } from "./project100-groups";
import { isLoopbackDevelopment } from "./auth";

export function demoSharedProfile(key: string, headers: Headers) {
  if (!isLoopbackDevelopment({ headers }) || !key.startsWith("demo-")) return null;
  const store = getDemoDashboardStore();
  const group = demoProject100Groups.find(g => g.id === store.project100Membership?.group_id);
  if (!group || !store.project100ProfileKey || key !== "demo-" + store.project100ProfileKey) return null;
  const entries = (store.project100Updates ?? []).filter(e => e.publicStory && !e.membersOnly && e.update.group_id === group.id).slice(0,24);
  return { entries, profile: {
    name: store.profile.name, avatar: store.profile.avatarUrl ?? null, community: group.state ?? group.country,
    children: store.project100Community?.goal?.children ?? null, stories: entries.map(({ update, photo }) => ({
      id: update.id, created_at: update.created_at, caption: update.caption,
      image_url: photo ? `/project100/p/${key}/photo/${update.id}` : null,
    })),
  } };
}
