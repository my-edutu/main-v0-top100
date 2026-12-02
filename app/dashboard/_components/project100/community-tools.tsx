"use client";

import { useProject100Locale } from "./language";
import { useState } from "react";
import Link from "next/link";
import { project100Path } from "@/lib/project100/impact/navigation";
import { CommunityGoalForm } from "./community-goal-form";
import { communityLeader, type CommunityGoal, type CommunityView } from "@/lib/project100/impact/community";
import type { ImpactGroup } from "@/lib/project100/impact/types";
import { isMemberImpactRead, useProject100Read, useProject100Reads } from "./impact-data";
import { communityEndpoint, LoadState, Progress, saveCommunityAction } from "./shared";

export function Project100CommunityTools({ group, memberId, section }: {
  group: ImpactGroup;
  memberId: string;
  section: "goal" | "goal-preview" | "leader" | "leader-preview";
}) {
  const { t, number } = useProject100Locale();
  const reads = useProject100Reads();
  const { data: view, error: loadError, reload } = useProject100Read<CommunityView>(
    `${communityEndpoint}?group=${encodeURIComponent(group.id)}`,
  );
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [candidateId, setCandidateId] = useState("");

  const error = actionError || loadError;
  const retry = () => {
    setActionError("");
    void reload();
  };

  async function change(action: Record<string, unknown>, confirmation: string) {
    if (busy) return false;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      await saveCommunityAction({ ...action, groupId: group.id });
      if (action.action === "set-goal") {
        reads.invalidate(url => isMemberImpactRead(url) && new URLSearchParams(url.split("?")[1]).has("report"));
      }
      await reload();
      setMessage(confirmation);
      return true;
    } catch (cause) {
      if (action.action === "set-goal") await reload();
      setActionError(cause instanceof Error ? cause.message : "Your change could not be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const groupPath = `${project100Path}/groups/${group.id}`;
  const leaderPath = `${groupPath}/leader`;
  const leader = view ? communityLeader(view.candidates) : null;
  const canSetGoal = Boolean(view?.active && leader?.id === memberId);
  const hasVotes = view?.candidates.some(candidate => candidate.votes > 0) ?? false;

  if (section === "leader-preview") {
    let summary = t("Open the leader ballot");
    if (leader) summary = leader.id === memberId ? t("You’re the elected leader.") : t("{leader} is the elected leader.", { leader: leader.name });
    else if (hasVotes) summary = t("The vote is tied.");
    else if (view?.active) summary = t("Stand for election or cast your vote.");
    return (
      <Link href={leaderPath} className="p100-home-card">
        <div className="p100-home-card-body">
          <h2>{t("Community leader")}</h2>
          <p className="p100-muted">{summary}</p>
        </div>
        <span className="p100-home-chevron" aria-hidden="true" />
      </Link>
    );
  }

  if (section === "goal-preview") {
    const goal = view?.goal;
    let summary = t(error ? "Open to check the goal." : "Loading goal…");
    if (view) {
      summary = t("Elect a leader to set the goal.");
      if (!view.active) summary = t("This community is closed to new goals.");
      else if (canSetGoal) summary = t("Set your community’s goal.");
      else if (leader) summary = t("Waiting for {leader} to set the goal.", { leader: leader.name });
    }
    return (
      <Link href={`${groupPath}/goal`} className="p100-home-card p100-home-goal">
        <div className="p100-home-card-body">
          <h2>{t("Community goal")}</h2>
          {goal ? <GoalProgress group={group} goal={goal} compact /> : (
            <p className="p100-muted">{summary}</p>
          )}
        </div>
        <span className="p100-home-chevron" aria-hidden="true" />
      </Link>
    );
  }

  if (!view) return <LoadState loading={!error} error={error} retry={retry} />;

  const { goal, candidates, myVote, active } = view;
  const standing = candidates.some(candidate => candidate.id === memberId);
  const pick = candidates.some(candidate => candidate.id === candidateId) ? candidateId : myVote ?? "";

  return (
    <>
      <LoadState loading={false} error={error} retry={retry} />
      {message && <p className="p100-notice" role="status">{t(message)}</p>}
      {section === "goal" ? (
        <section className="p100-panel p100-choice" aria-labelledby="project100-goal">
          <h2 id="project100-goal">{goal ? t("Funding progress") : canSetGoal ? t("Set the community goal") : t("Goal pending")}</h2>
          {goal ? (
            <>
              <GoalProgress group={group} goal={goal} />
              <p className="p100-muted">{t(goal.currency === "NGN"
                ? "Only confirmed contributions in naira count."
                : "Only confirmed contributions in US dollars count.")}</p>
              <a className="p100-secondary justify-self-start" href={`mailto:nigeriatop100@gmail.com?subject=${encodeURIComponent(`Project100 goal correction for ${group.name}`)}`}>
                {t("Contact Project100 about a correction")}
              </a>
            </>
          ) : canSetGoal ? (
            <>
              <p className="p100-muted">{t("You can set this goal once. Contact Project100 if it needs a correction later.")}</p>
              <CommunityGoalForm goal={null} currency={group.country === "Nigeria" ? "NGN" : "USD"} busy={busy}
                onSave={input => void change({ action: "set-goal", goal: input }, "Community goal saved.")} />
            </>
          ) : active ? (
            <>
              <p className="p100-muted">{leader
                ? t("{leader}, your elected leader, can set the community goal.", { leader: leader.name })
                : t("Elect a community leader to set your group’s goal.")}</p>
              {!leader && <Link className="p100-secondary justify-self-start" href={leaderPath}>{t("Open leader ballot")}</Link>}
            </>
          ) : <p className="p100-muted">{t("This community is closed to new goals.")}</p>}
        </section>
      ) : (
        <section className="p100-panel p100-choice" aria-labelledby="project100-election">
          <h2 id="project100-election">{t("Leader ballot")}</h2>
          <p className="p100-muted">{t("Cast one vote or change it at any time. The elected leader sets the community goal.")}</p>
          <p>{leader ? t("{leader} is the current community leader.", { leader: leader.name }) : hasVotes ? t("The vote is tied. There is no current leader.") : t("Your community has yet to choose a leader.")}</p>
          {canSetGoal && !goal && <Link href={`${groupPath}/goal`} className="p100-secondary justify-self-start">{t("Set the community goal")}</Link>}
          {candidates.length > 0 && (
            <ul className="divide-y divide-stone-200" aria-label={t("Leader candidates and vote totals")}>
              {candidates.map(candidate => (
                <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{candidate.name}{candidate.id === memberId && ` ${t("(you)")}`}</span>
                  <span className="p100-muted">{t(candidate.votes === 1 ? "{count} vote" : "{count} votes", { count: number(candidate.votes) })}</span>
                </li>
              ))}
            </ul>
          )}
          {active && <>
            <button type="button" className="p100-secondary justify-self-start" disabled={busy} onClick={() => {
              void change({ action: standing ? "withdraw" : "stand" }, standing ? "You have withdrawn from the ballot." : "Your name is on the group ballot.");
            }}>{standing ? t("Withdraw from the ballot") : t("Stand for leader")}</button>
            {!standing && <p className="p100-muted">{t("Standing displays your name on the ballot to members of this group.")}</p>}
            {candidates.length > 0 && <form className="p100-choice" onSubmit={event => {
              event.preventDefault();
              if (pick && pick !== myVote) void change({ action: "vote", candidateId: pick }, "Your vote was saved.");
            }}>
              <div className="p100-form-grid">
                <label>{t("Vote for a community leader")}
                  <select value={pick} onChange={event => setCandidateId(event.target.value)} required disabled={busy}>
                    <option value="">{t("Choose a candidate")}</option>
                    {candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}{candidate.id === memberId && ` ${t("(you)")}`}</option>)}
                  </select>
                </label>
              </div>
              <button type="submit" className="p100-primary" disabled={busy || !pick || pick === myVote}>
                {myVote ? t("Change my vote") : t("Cast my vote")}
              </button>
            </form>}
          </>}
        </section>
      )}
    </>
  );
}

function GoalProgress({ group, goal, compact = false }: { group: ImpactGroup; goal: CommunityGoal; compact?: boolean }) {
  const { t, money, number } = useProject100Locale();
  const raised = group.raised[goal.currency];
  const raisedAmount = money(raised, goal.currency);
  const targetAmount = money(goal.targetMinor, goal.currency);
  const children = t(goal.children === 1 ? "{count} child" : "{count} children", { count: number(goal.children) });
  const goalReached = raised >= goal.targetMinor && <span className="p100-home-goal-complete">{t("Goal reached")}</span>;
  return (
    <>
      {compact ? (
        <dl className="p100-goal-metrics">
          <div><dt>{goal.children === 1 ? t("Child") : t("Children")}</dt><dd>{number(goal.children)}</dd></div>
          <div><dt>{t("Raised")}</dt><dd>{raisedAmount}</dd></div>
          <div><dt>{t("Target")}</dt><dd>{targetAmount}</dd></div>
        </dl>
      ) : <p>{t("{children} at {amount} per child", { children, amount: money(goal.costMinor, goal.currency) })}</p>}
      <Progress raised={raised} target={goal.targetMinor} label={t("Community goal funding progress")} />
      {compact ? goalReached : <p><strong>{raisedAmount}</strong> {t("raised of {amount}", { amount: targetAmount })}{goalReached}</p>}
    </>
  );
}
