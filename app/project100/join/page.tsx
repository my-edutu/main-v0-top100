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

export default async function Project100JoinPage({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string; lang?: string }> }) {
  const params = await searchParams;
  return <Project100AccessForm startWithSignIn={params.mode === "sign-in"} destination={project100ReturnPath(params.next)} initialLanguage={params.lang === "fr" ? "fr" : "en"} />;
}
