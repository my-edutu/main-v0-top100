import { notFound } from "next/navigation";
import { recordKeySchema } from "@/lib/project100/impact/records";
import { Project100Impact } from "../../../../../../../_components/project100/impact-client";

export default async function Project100RecordPage({ params }: {
  params: Promise<{ groupId: string; source: string; recordId: string }>;
}) {
  const { groupId, source, recordId } = await params;
  const key = recordKeySchema.safeParse({ source, id: recordId });
  if (!key.success) notFound();
  return <Project100Impact screen="journey" groupId={groupId} recordKey={key.data} />;
}
