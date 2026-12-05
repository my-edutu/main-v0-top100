import { readDonationDraft } from "@/lib/project100/donation-draft-server";
import { project100Path } from "@/lib/project100/impact/navigation";
import { ogMetadata } from "@/lib/og";
import type { Metadata } from "next";
import { project100ReturnPath } from "@/lib/project100/guest-access";
import { Project100AccessForm } from "./access-form";
import "./join.css";

export const metadata: Metadata = {
  title: "Join Project100 Scholarship",
  ...ogMetadata({ eyebrow: "Project100 Scholarship", title: "Join your Project100 community", subtitle: "Help children return to school with a community near you.", hero: "/project100/outreach/17-delta.webp" }, { url: "/project100/join" }),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Project100JoinPage({ searchParams }: { searchParams: Promise<{ type?: string; mode?: string; next?: string; lang?: string }> }) {
  const params = await searchParams;
  const draft = params.next === project100Path + "/give" ? await readDonationDraft() : null;
  return <Project100AccessForm initialName={draft?.name} initialEmail={draft?.email} startAsOrganisation={params.type === "organisation"} startWithSignIn={!draft && params.mode === "sign-in"} destination={project100ReturnPath(params.next)} initialLanguage={params.lang === "fr" ? "fr" : "en"} />;
}
