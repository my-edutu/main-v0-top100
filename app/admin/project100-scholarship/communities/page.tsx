"use client";

import { Button } from "@/components/ui/button";
import { CommunityCards } from "../community-cards";
import { useState } from "react";
import PageHeader from "../../components/PageHeader";
import { impactRequest, LoadState, useImpact } from "@/app/dashboard/_components/project100/shared";
import type { ImpactView } from "@/lib/project100/impact/types";
import "@/app/dashboard/_components/project100/impact.css";
type GroupingReport = {
  assigned: number;
  alreadyJoined: number;
  unresolved: { memberId: string; name: string; reason: string }[];
};
export default function CommunitiesPage() {
  const { view, error, loading, reload } = useImpact(undefined, true, true);
  const [grouping, setGrouping] = useState(false);
  const [report, setReport] = useState<GroupingReport | null>(null);
  const [actionError, setActionError] = useState("");
  async function groupMembers() {
    setGrouping(true);
    setActionError("");
    try {
      setReport(await impactRequest("/api/admin/project100/impact", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "group" }),
      }));
      await reload();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Grouping could not complete.",
      );
    } finally {
      setGrouping(false);
    }
  }
  return <div className="space-y-4">
    <PageHeader title="Project100 communities" actions={<Button variant="outline" disabled={grouping || !view} onClick={groupMembers}>
      {grouping ? "Assigning…" : "Assign eligible members"}
    </Button>} />
    <LoadState loading={loading && !view} error={error} retry={reload} />
      {actionError && (
        <p className="p100-error" role="alert">
          {actionError}
        </p>
      )}
      {report && (
        <section className="p100-admin-report" role="status">
          <h2>Community assignment results</h2>
          <p className="mt-3">
            {report.assigned} newly assigned · {report.alreadyJoined} existing
            memberships preserved · {report.unresolved.length} need a location
            or destination choice.
          </p>
          <p className="p100-fine mt-2">
            Members with a submitted, consenting application and a clear
            Nigerian state are assigned locally. International members choose
            their country destination. Earlier contributions stay in their
            original group.
          </p>
          {report.unresolved.length > 0 && (
            <details>
              <summary>Members who need to choose a group</summary>
              <ul>
                {report.unresolved.map((r) => (
                  <li key={r.memberId}>
                    <strong>{r.name}</strong> · {r.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    {view && <GroupSummary view={view} />}
  </div>;
}
function GroupSummary({
  view,
}: {
  view: ImpactView;
}) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const matches = view.groups.filter(g =>
    (g.name + " " + g.country).toLowerCase().includes(search.trim().toLowerCase()) &&
    (filter === "all" || (filter === "funded" && (g.raised.USD > 0 || g.raised.NGN > 0)) ||
      (filter === "needs-goal" && g.active && g.members > 0 && view.reportGoals && !view.reportGoals[g.id]))
  ).sort((a, b) => b.members - a.members || a.name.localeCompare(b.name));
  return (<section className="space-y-4">
    <h2 className="text-xl font-semibold">Community directory</h2>
    <div className="flex flex-wrap gap-3">
      <label className="grid gap-1 text-sm">Find a community<input className="min-h-11 rounded-lg border px-3" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="State or country" /></label>
      <label className="grid gap-1 text-sm">Show<select className="min-h-11 rounded-lg border px-3" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">All communities</option><option value="funded">Received funding</option>
        <option value="needs-goal" disabled={!view.reportGoals}>Members joined, goal needed</option>
      </select></label>
    </div>
    {matches.length === 0 && <p role="status">No communities match these filters.</p>}
    {matches.length > 0 && <CommunityCards groups={matches} goals={view.reportGoals} />}
  </section>);
}
