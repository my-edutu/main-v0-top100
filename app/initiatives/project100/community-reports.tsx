import { project100CommunityName } from "@/lib/project100/impact/community-brand";
import { readPublicCommunities } from "@/lib/project100/impact/public-reports.server";
import { regionPhoto } from "./region-photos";
import { CommunityCards } from "./community-cards";

const path = "/initiatives/project100";
export async function CommunityReports({ statesFirst }: { statesFirst: boolean }) {
  const groups = await readPublicCommunities().catch(() => null);
  if (!groups) return <p role="status">Community reports couldn’t load. <a href={path + "#reports"}>Try again</a></p>;
  if (!groups.length) return <p>No communities are accepting support yet.</p>;
  const cards = groups.map(item => ({
    slug: item.slug, country: item.country, state: item.state, name: project100CommunityName(item),
    photo: regionPhoto(item), goal: item.goal?.children ?? null, latest: item.latest[0]?.created_at ?? null,
  }));
  return <CommunityCards groups={cards} statesFirst={statesFirst} />;
}
