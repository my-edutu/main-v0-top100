"use client";

import { useProject100Locale } from "./language";
import { useState } from "react";
import Link from "next/link";
import { project100Path } from "@/lib/project100/impact/navigation";
import { Project100CommunityBallot, type BallotAction } from "./community-ballot";
import { CommunityGoalForm } from "./community-goal-form";
import { CommunityShortcut } from "./group-community";
import { communityLeader, type CommunityGoal, type CommunityView } from "@/lib/project100/impact/community";
import type { ImpactGroup } from "@/lib/project100/impact/types";
import { isMemberImpactRead, useProject100Read, useProject100Reads } from "./impact-data";
import { communityEndpoint, LoadState, Progress, saveCommunityAction } from "./shared";

type CommunityToolAction = BallotAction | { action: "set-goal"; goal: Record<string, unknown> };

const ballotConfirmation = {
  stand: "Your name is on the group ballot.",
  withdraw: "You have withdrawn from the ballot.",
  vote: "Your vote was saved.",
};

export function Project100CommunityTools({ group, memberId, section }: {
  group: ImpactGroup;
  memberId: string;
  section: "goal" | "goal-preview" | "leader" | "leader-preview";
}) {
  const { t } = useProject100Locale();
  const reads = useProject100Reads();
  const { data: view, error: loadError, reload } = useProject100Read<CommunityView>(
    `${communityEndpoint}?group=${encodeURIComponent(group.id)}`,
  );
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState<CommunityToolAction["action"] | null>(null);
  const [message, setMessage] = useState("");

  const error = actionError || loadError;
  const retry = () => {
    setActionError("");
    void reload();
  };

  async function change(action: CommunityToolAction, confirmation: string) {
    if (pending) return false;
    setPending(action.action);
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
      setPending(null);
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
    return <CommunityShortcut kind="leader" href={leaderPath} title={t("Community leader")} summary={summary} />;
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

  const feedback = (
    <>
      {actionError && <p className="p100-notice p100-error" role="alert">{t(actionError)}</p>}
      {message && <p className="p100-notice" role="status">{t(message)}</p>}
    </>
  );

  if (!view) return (
    <>
      <LoadState loading={!error} error={loadError} retry={retry} />
      {feedback}
    </>
  );
  if (section === "leader") return (
    <Project100CommunityBallot view={view} leader={leader} memberId={memberId} goalHref={`${groupPath}/goal`}
      pending={pending === "set-goal" ? null : pending} feedback={feedback}
      onChange={action => change(action, ballotConfirmation[action.action])} />
  );

  const { goal, active } = view;
  return (
    <>
      {feedback}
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
            <CommunityGoalForm goal={null} currency={group.country === "Nigeria" ? "NGN" : "USD"} busy={pending !== null}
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
