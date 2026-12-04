"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { CommunityCards } from "./community-cards";
import { Button } from "@/components/ui/button";
import { LoadState, Totals, useImpact } from "@/app/dashboard/_components/project100/shared";
import type { ImpactView } from "@/lib/project100/impact/types";
import { project100Sections } from "../components/nav-config";
import "@/app/dashboard/_components/project100/impact.css";

export default function Project100AdminPage() {
  const { view, error, loading, reload } = useImpact(undefined, true, true);
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="flex items-center justify-between gap-3 border-b pb-3">
        <h1>Project100 Scholarship</h1>
        <Button variant="outline" size="icon" aria-label="Refresh campaign figures" disabled={loading} onClick={reload}>
          <RefreshCw size={16} aria-hidden="true" />
        </Button>
      </header>
      <LoadState loading={loading && !view} error={error} retry={reload} />
      {view && <CampaignFigures view={view} />}
      <nav aria-label="Project100 workspaces" className="flex flex-wrap gap-x-5 gap-y-2 border-t pt-3 text-sm">
        {project100Sections.map(section => <Link key={section.href} href={section.href} className="underline underline-offset-4">{section.label}</Link>)}
      </nav>
    </div>
  );
}

function CampaignFigures({ view }: { view: ImpactView }) {
  const goals = view.reportGoals && Object.values(view.reportGoals).filter(goal => goal !== undefined);
  const target = { NGN: 0, USD: 0 };
  let children = 0;
  for (const goal of goals ?? []) {
    children += goal.children;
    target[goal.currency] += goal.targetMinor;
  }
  const members = view.groups.reduce((sum, group) => sum + group.members, 0);
  const goalCount = goals?.length ?? 0;
  const goalNote = goalCount === 1 ? "1 team has set a goal" : `${goalCount} teams have set goals`;
  const featured = [...view.groups].sort((a, b) =>
    Number(Boolean(view.reportGoals?.[b.id])) - Number(Boolean(view.reportGoals?.[a.id])) ||
    b.members - a.members || a.name.localeCompare(b.name)
  ).slice(0, 4);
  const stats = view.adminStats;
  return <>
    <dl className="grid grid-cols-2 gap-2" aria-label="Sponsorship and participation">
      <Metric label="Children teams plan to sponsor" value={goals ? children.toLocaleString() : "Unavailable"} note={goals ? goalNote : "Team goals could not be loaded"} />
      <Metric label="Team fundraising target" value={goals ? <Totals value={target} /> : "Unavailable"} note="Combined team goals by currency" />
      <Metric label="Community members" value={members.toLocaleString()} note={`Across ${view.groups.length} ${view.groups.length === 1 ? "community" : "communities"}`} />
      <Metric label="Funds raised" value={<Totals value={view.totals.raised} />} note="Confirmed contributions" />
    </dl>
    <section aria-labelledby="community-overview-title">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="community-overview-title" className="text-lg font-semibold">Communities</h2>
        <Link href="/admin/project100-scholarship/communities" className="rounded-md px-2 py-1.5 text-sm font-medium underline underline-offset-4">
          View all ({view.groups.length})
        </Link>
      </div>
      {view.groups.length ? <CommunityCards groups={featured} goals={view.reportGoals} /> : <p className="text-sm text-zinc-600">No communities yet.</p>}
    </section>
    <dl className="divide-y rounded-xl border bg-white px-3 text-sm" aria-label="Activity and funds">
      {([
        ["Annual campaign aim", "1,000 children"],
        ["Recorded as delivered", <Totals key="spent" value={view.totals.spent} />],
        ["Balance after deliveries", <Totals key="remaining" value={{
          NGN: view.totals.raised.NGN - view.totals.spent.NGN, USD: view.totals.raised.USD - view.totals.spent.USD,
        }} />],
        ["Communities with funding", view.groups.filter(g => g.raised.NGN > 0 || g.raised.USD > 0).length],
        ["Community joins · last 7 days", stats?.joinsThisWeek],
        ["Confirmed payments · last 7 days", stats?.paymentsThisWeek],
        ["Referrals awaiting review", stats?.awaitingReview],
        ["Verified support referrals", stats?.verifiedReferrals],
      ] as const).map(([label, value]) => <div className="flex justify-between gap-3 py-2" key={label}>
        <dt>{label}</dt><dd className="text-right font-medium tabular-nums">{value ?? "Unavailable"}</dd>
      </div>)}
    </dl>
  </>;
}

function Metric({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return <div data-admin-stat className="admin-panel min-w-0 rounded-xl border p-3">
    <dt className="text-sm font-medium">{label}</dt>
    <dd className="my-1 break-words text-2xl font-semibold leading-tight tabular-nums">{value}</dd>
    <dd className="text-xs text-zinc-600">{note}</dd>
  </div>;
}
