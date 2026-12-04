import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ImpactProfile } from "@/components/project100/impact-profile";
import { readSharedProfile } from "@/lib/project100/impact/shared-profile.server";
import { ogMetadata } from "@/lib/og";
import { pageOg } from "@/lib/og-pages";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Project100 impact profile",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  ...ogMetadata({ ...pageOg("/initiatives/project100"), title: "Project100 impact profile" }),
} as const;

export default async function SharedProfilePage({ params, searchParams }: {
  params: Promise<{ key: string }>; searchParams: Promise<{ lang?: string }>;
}) {
  const { key } = await params;
  const language = (await searchParams).lang === "fr" ? "fr" : "en";
  const profile = process.env.NODE_ENV === "development" && key.startsWith("demo-")
    ? (await import("@/lib/dev-dashboard/project100-shared-profile")).demoSharedProfile(key, await headers())?.profile
    : await readSharedProfile(key);
  if (!profile) notFound();
  return <main lang={language} className="mx-auto max-w-3xl px-5 py-8">
    <h1 className="mb-5 text-xl font-semibold">{language === "fr" ? "Mon impact avec Project100" : "My Project100 impact"}</h1>
    <ImpactProfile profile={profile} language={language} />
    <Link className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-amber-300 px-4 font-semibold text-stone-950" href={language === "fr" ? "/project100/join?lang=fr" : "/project100/join"}>
      {language === "fr" ? "Rejoindre une communauté Project100" : "Join a Project100 community"}
    </Link>
  </main>;
}
