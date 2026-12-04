import { notFound } from "next/navigation";
import { z } from "zod";
import { CommunityWorkspace } from "./community-workspace";

export default async function CommunityPage({ params, searchParams }: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ task?: string | string[] }>;
}) {
  const [{ groupId }, { task }] = await Promise.all([params, searchParams]);
  if (!z.guid().safeParse(groupId).success) notFound();
  return <CommunityWorkspace groupId={groupId} task={typeof task === "string" ? task : undefined} />;
}
