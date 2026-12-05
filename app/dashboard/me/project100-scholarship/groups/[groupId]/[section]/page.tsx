import { DonationDraftProvider } from "../../../../../_components/project100/donation-draft-context";
import { readDonationDraft } from "@/lib/project100/donation-draft-server";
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
  if (section === "give") return <DonationDraftProvider value={await readDonationDraft()}>
    <Project100Impact screen="give" groupId={groupId} />
  </DonationDraftProvider>;
  return <Project100Impact screen={section} groupId={groupId} />;
}
