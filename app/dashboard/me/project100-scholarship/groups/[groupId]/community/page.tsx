import { Project100Impact } from "../../../../../_components/project100/impact-client";

export default async function ImpactCommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ welcome?: string | string[] }>;
}) {
  const [{ groupId }, { welcome }] = await Promise.all([params, searchParams]);
  return <Project100Impact screen="community" groupId={groupId} showJoinWelcome={welcome === "1"} />;
}
