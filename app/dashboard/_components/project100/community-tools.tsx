"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { project100Path } from "@/lib/project100/impact/navigation";
import { CommunityGoalForm } from "./community-goal-form";
import { communityLeader, type CommunityGoal, type CommunityView } from "@/lib/project100/impact/community";
import { impactMoney, type ImpactGroup } from "@/lib/project100/impact/types";
import { communityEndpoint, impactRequest, LoadState, Progress, saveCommunityAction } from "./shared";

export function Project100CommunityTools({ group, memberId, section }: { group: ImpactGroup; memberId: string; section: "goal" | "goal-preview" | "leader" }) {
  const [view, setView] = useState<CommunityView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [candidateId, setCandidateId] = useState("");

  const load = useCallback((signal?: AbortSignal) => {
    return impactRequest(`${communityEndpoint}?group=${encodeURIComponent(group.id)}`, { signal })
      .then((data: CommunityView) => {
        if (!signal?.aborted) {
          setView(data);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Could not load community tools.");
      });
  }, [group.id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function change(action: Record<string, unknown>, confirmation: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await saveCommunityAction({ ...action, groupId: group.id });
      await load();
      setMessage(confirmation);
      return true;
    } catch (cause) {
      if (action.action === "set-goal") await load();
      setError(cause instanceof Error ? cause.message : "Your change could not be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const goalPath = `${project100Path}/groups/${group.id}/goal`;
  if (section === "goal-preview") {
    const goal = view?.goal;
    return (
      <Link href={goalPath} className="p100-home-card p100-home-goal">
        <div className="p100-home-card-body">
          <h2>Community goal</h2>
          {goal ? <GoalProgress group={group} goal={goal} compact /> : (
            <p className="p100-muted">{view ? "No goal set yet." : error ? "Open to check the goal." : "Loading goal…"}</p>
          )}
        </div>
        <span className="p100-home-chevron" aria-hidden="true" />
      </Link>
    );
  }

  if (!view) return <LoadState loading={!error} error={error} retry={() => void load()} />;

  const { goal, candidates, myVote, active } = view;
  const leader = communityLeader(candidates);
  const standing = candidates.some(candidate => candidate.id === memberId);
  const pick = candidates.some(candidate => candidate.id === candidateId) ? candidateId : myVote ?? "";

  return (
    <>
      <LoadState loading={false} error={error} retry={() => void load()} />
      {message && <p className="p100-notice" role="status">{message}</p>}
      {section === "goal" ? (
        <section className="p100-panel p100-choice" aria-labelledby="project100-goal">
          <h2 id="project100-goal">{goal ? "Funding progress" : "Set your goal"}</h2>
          {goal ? (
            <>
              <GoalProgress group={group} goal={goal} />
              <p className="p100-muted">Only confirmed contributions in {goal.currency === "NGN" ? "naira" : "US dollars"} count.</p>
              <a className="p100-secondary justify-self-start" href={`mailto:nigeriatop100@gmail.com?subject=${encodeURIComponent(`Project100 goal correction for ${group.name}`)}`}>
                Contact Project100 about a correction
              </a>
            </>
          ) : active ? (
            <>
              <p className="p100-muted">Your community can set this goal once. Contact Project100 if you need to change it later.</p>
              <CommunityGoalForm goal={null} currency={group.country === "Nigeria" ? "NGN" : "USD"} busy={busy}
                onSave={input => void change({ action: "set-goal", goal: input }, "Community goal saved.")} />
            </>
          ) : <p className="p100-muted">This community is closed to new goals.</p>}
        </section>
      ) : (
        <section className="p100-panel p100-choice" aria-labelledby="project100-election">
          <h2 id="project100-election">Leader ballot</h2>
          <p className="p100-muted">Cast one vote or change it at any time. The candidate with the most votes leads.</p>
          <p>{leader ? <><strong>{leader.name}</strong> is the current community leader.</> : candidates.some(candidate => candidate.votes > 0) ? "The vote is tied. There is no current leader." : "Your community has yet to choose a leader."}</p>
          {candidates.length > 0 && (
            <ul className="divide-y divide-stone-200" aria-label="Leader candidates and vote totals">
              {candidates.map(candidate => (
                <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{candidate.name}{candidate.id === memberId ? " (you)" : ""}</span>
                  <span className="p100-muted">{candidate.votes} {candidate.votes === 1 ? "vote" : "votes"}</span>
                </li>
              ))}
            </ul>
          )}
          {active && <>
            <button type="button" className="p100-secondary justify-self-start" disabled={busy} onClick={() => {
              void change({ action: standing ? "withdraw" : "stand" }, standing ? "You have withdrawn from the ballot." : "Your name is on the group ballot.");
            }}>{standing ? "Withdraw from the ballot" : "Stand for leader"}</button>
            {!standing && <p className="p100-muted">Standing displays your name on the ballot to members of this group.</p>}
            {candidates.length > 0 && <form className="p100-choice" onSubmit={event => {
              event.preventDefault();
              if (pick && pick !== myVote) void change({ action: "vote", candidateId: pick }, "Your vote was saved.");
            }}>
              <div className="p100-form-grid">
                <label>Vote for a community leader
                  <select value={pick} onChange={event => setCandidateId(event.target.value)} required disabled={busy}>
                    <option value="">Choose a candidate</option>
                    {candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}{candidate.id === memberId ? " (you)" : ""}</option>)}
                  </select>
                </label>
              </div>
              <button type="submit" className="p100-primary" disabled={busy || !pick || pick === myVote}>
                {myVote ? "Change my vote" : "Cast my vote"}
              </button>
            </form>}
          </>}
        </section>
      )}
    </>
  );
}

function GoalProgress({ group, goal, compact = false }: { group: ImpactGroup; goal: CommunityGoal; compact?: boolean }) {
  const raised = group.raised[goal.currency];
  const raisedAmount = impactMoney(raised, goal.currency);
  const targetAmount = impactMoney(goal.targetMinor, goal.currency);
  const goalReached = raised >= goal.targetMinor && <span className="p100-home-goal-complete">Goal reached</span>;
  return (
    <>
      {compact ? (
        <dl className="p100-goal-metrics">
          <div><dt>{goal.children === 1 ? "Child" : "Children"}</dt><dd>{goal.children.toLocaleString("en-NG")}</dd></div>
          <div><dt>Raised</dt><dd>{raisedAmount}</dd></div>
          <div><dt>Target</dt><dd>{targetAmount}</dd></div>
        </dl>
      ) : <p>{goal.children} {goal.children === 1 ? "child" : "children"} at {impactMoney(goal.costMinor, goal.currency)} per child</p>}
      <Progress raised={raised} target={goal.targetMinor} label="Community goal funding progress" />
      {compact ? goalReached : <p><strong>{raisedAmount}</strong> raised of {targetAmount}{goalReached}</p>}
    </>
  );
}
