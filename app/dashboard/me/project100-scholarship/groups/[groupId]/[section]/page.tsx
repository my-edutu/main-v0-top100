import { notFound } from "next/navigation";
import { isProject100GroupDetail } from "@/lib/project100/impact/navigation";
import { Project100Impact } from "../../../../../_components/project100/impact-client";

export default async function Project100DetailPage({
  params,
}: {
  params: Promise<{ groupId: string; section: string }>;
}) {
  const { groupId, section } = await params;
  if (!isProject100GroupDetail(section)) notFound();
  return <Project100Impact screen={section} groupId={groupId} />;
}
