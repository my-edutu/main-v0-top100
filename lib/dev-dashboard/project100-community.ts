import { reminderPreference } from "@/lib/project100/impact/announcements";
import type { NextRequest } from "next/server";
import { communityLeader, devCommunityAction, leaderGoalError } from "@/lib/project100/impact/community";
import { demoProject100Groups } from "./project100-groups";
import type { DemoDashboardStore } from "./store";

export async function demoProject100Community(request: NextRequest, store: DemoDashboardStore) {
  const respond = (data: object, status = 200) => Response.json(data, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
  const memberId = store.profile.id;
  const existingGroup = store.project100Membership?.group_id;

  if (request.method === "GET") {
    const groupId = request.nextUrl.searchParams.get("group");
    if (!groupId) {
      const group = demoProject100Groups.find(item => item.id === existingGroup);
      const community = group ? { id: group.id, slug: group.slug, country: group.country, state: group.state } : null;
      return respond({ completed: store.project100WelcomeCompleted === true, community });
    }
    if (groupId !== existingGroup) return respond({ message: "Join this community to access its shared tools." }, 403);
    return respond(store.project100Community ?? { active: true, goal: null, candidates: [], myVote: null });
  }
  if (request.method !== "POST") return respond({ message: "Method not allowed." }, 405);

  const parsed = devCommunityAction.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond({ message: parsed.error.issues[0].message }, 400);
  const input = parsed.data;
  if (input.action === "complete-welcome") {
    store.project100WelcomeCompleted = true;
    return respond({ ok: true });
  }
  if (input.groupId !== existingGroup) return respond({ message: "Join this community to access its shared tools." }, 403);
  const view = store.project100Community ??= { active: true, goal: null, candidates: [], myVote: null };
  switch (input.action) {
    case "set-goal":
      if (communityLeader(view.candidates)?.id !== memberId) return respond({ message: leaderGoalError }, 403);
      if (view.goal)
        return respond({ message: "This goal has already been set. Contact Project100 to request a change." }, 409);
      view.goal = { ...input.goal, revision: 1 };
      break;
    case "stand":
      if (!view.candidates.some(candidate => candidate.id === memberId))
        view.candidates.push({ id: memberId, name: store.profile.name, votes: 0 });
      break;
    case "withdraw":
      view.candidates = view.candidates.filter(candidate => candidate.id !== memberId);
      if (view.myVote === memberId) view.myVote = null;
      break;
    case "vote": {
      const candidate = view.candidates.find(candidate => candidate.id === input.candidateId);
      if (!candidate) return respond({ message: "Choose an active candidate from your community." }, 409);
      view.myVote = candidate.id;
      view.candidates.forEach(entry => { entry.votes = entry.id === view.myVote ? 1 : 0; });
      break;
    }
  }
  return respond({ ok: true });
}

export async function demoProject100Reminders(request: NextRequest, store: DemoDashboardStore) {
  const body = request.method === "POST" ? await request.json().catch(() => null) : null;
  const groupId = request.method === "GET" ? request.nextUrl.searchParams.get("group") : body?.groupId;
  if (!groupId || groupId !== store.project100Membership?.group_id)
    return Response.json({ message: "Join this community to access reminders." }, { status: 403 });
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if (request.method === "GET") {
    const alerts = store.notifications.filter(item => item.category === "project100" && item.ctaUrl?.endsWith(`/groups/${groupId}/reminders`))
      .map(item => ({ id: item.id, title: item.title, body: item.message, delivered_at: item.createdAt,
        read_at: item.readBy.includes(store.profile.id) ? item.createdAt : null }));
    return Response.json({ groupId, isMember: true, canCompose: false, enabled: store.project100RemindersEnabled === true, alerts }, options);
  }
  const parsed = reminderPreference.safeParse(body);
  if (request.method === "POST" && parsed.success) {
    store.project100RemindersEnabled = parsed.data.enabled;
    return Response.json({ groupId, enabled: parsed.data.enabled }, options);
  }
  return Response.json({ message: "Choose a valid reminder preference." }, { status: 400 });
}
