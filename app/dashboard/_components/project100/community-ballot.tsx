"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Image from "@/components/safe-image";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { CommunityCandidate, CommunityView } from "@/lib/project100/impact/community";
import { MemberAvatar } from "../member-avatar";
import { useProject100Locale } from "./language";
import "./community-ballot.css";

export type BallotAction = { action: "stand" | "withdraw" } | { action: "vote"; candidateId: string };

export function Project100CommunityBallot({ view, leader, memberId, goalHref, pending, feedback, onChange }: {
  view: CommunityView;
  leader: CommunityCandidate | null;
  memberId: string;
  goalHref: string;
  pending: BallotAction["action"] | null;
  feedback: ReactNode;
  onChange: (action: BallotAction) => Promise<boolean>;
}) {
  const { t, number, language } = useProject100Locale();
  const { active, candidates, myVote, goal } = view;
  const [choice, setChoice] = useState("");
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const ballotHeading = useRef<HTMLHeadingElement>(null);
  const standing = candidates.some(candidate => candidate.id === memberId);
  const selection = candidates.some(candidate => candidate.id === choice) ? choice : myVote;
  const tied = !leader && candidates.some(candidate => candidate.votes > 0);
  const firstCandidate = active && candidates.length === 0;
  const showVotingOptions = active && (candidates.length > 1 || !myVote);
  const canVote = showVotingOptions && Boolean(selection) && selection !== myVote && !pending;

  async function runForLeader(action: "stand" | "withdraw") {
    if (!await onChange({ action })) return;
    requestAnimationFrame(() => {
      const heading = action === "stand" ? ballotHeading.current : statusHeading.current;
      heading?.focus();
    });
  }

  return (
    <>
      <section className="p100-ballot-status" aria-labelledby="project100-ballot-status">
        <div className="p100-ballot-status-copy">
          {leader && <p className="p100-ballot-status-label">{t("Current leader")}</p>}
          <h2 id="project100-ballot-status" ref={statusHeading} tabIndex={-1}>
            {leader?.id === memberId ? t("You’re the community leader") : leader?.name ?? t(tied ? "The vote is tied" : "No leader yet")}
          </h2>
          {firstCandidate ? (
            <p>{t("Stand for leader to start the election. Your name will appear on the ballot for group members.")}</p>
          ) : (
            <p>{t(tied ? "A candidate must have more votes than everyone else to lead." : "The elected leader sets the community goal.")}</p>
          )}
          {!active && <p className="p100-ballot-status-label">{t("Voting is closed.")}</p>}
        </div>
        <Image src="/project100/illustrations/community-table.svg" alt="" width={320} height={208} unoptimized />
        {firstCandidate && (
          <button type="button" className="p100-primary p100-ballot-start" disabled={pending !== null} onClick={() => void runForLeader("stand")}>
            {t(pending ? "Adding your name…" : "Stand for leader")} <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        {active && leader?.id === memberId && !goal && (
          <Link className="p100-primary p100-ballot-start" href={goalHref}>
            {t("Set the community goal")} <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )}
      </section>

      {candidates.length > 0 && (
        <section className="p100-panel p100-ballot-card" aria-labelledby="project100-ballot-candidates">
          <h2 id="project100-ballot-candidates" ref={ballotHeading} tabIndex={-1}>{t("Candidates")}</h2>
          {showVotingOptions && <p id="project100-ballot-hint" className="p100-muted">
            {t(myVote ? "To change your vote, select a different candidate." : "Select a candidate, then cast your vote.")}
          </p>}
          <form onSubmit={async event => {
            event.preventDefault();
            if (!selection || !canVote || !await onChange({ action: "vote", candidateId: selection })) return;
            setChoice("");
            if (candidates.length === 1) requestAnimationFrame(() => ballotHeading.current?.focus());
          }}>
            <fieldset disabled={!showVotingOptions || pending !== null} aria-labelledby="project100-ballot-candidates" aria-describedby={showVotingOptions ? "project100-ballot-hint" : undefined}>
              <ul className="p100-ballot-candidates">
                {candidates.map(candidate => {
                  const initials = candidate.name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase(language);
                  const isMyVote = candidate.id === myVote;
                  const candidateDetails = (
                    <>
                      <MemberAvatar initials={initials} size={36} />
                      <span className="p100-ballot-person">
                        <strong>{candidate.name}{candidate.id === memberId && ` ${t("(you)")}`}</strong>
                        <span>{t(candidate.votes === 1 ? "{count} vote" : "{count} votes", { count: number(candidate.votes) })}</span>
                      </span>
                      {isMyVote && <span className="p100-ballot-vote"><Check size={14} aria-hidden="true" /> {t("Your vote")}</span>}
                    </>
                  );
                  return <li key={candidate.id}>
                    {showVotingOptions ? (
                      <label className="p100-ballot-candidate" data-selected={selection === candidate.id}>
                        {candidateDetails}
                        <input type="radio" name="project100-leader" value={candidate.id} checked={selection === candidate.id} onChange={() => setChoice(candidate.id)} />
                      </label>
                    ) : <div className="p100-ballot-candidate" data-selected={isMyVote}>{candidateDetails}</div>}
                  </li>;
                })}
              </ul>
            </fieldset>
            {showVotingOptions && <button type="submit" className="p100-primary p100-ballot-submit" aria-disabled={!canVote}>
              {t(pending === "vote" ? "Saving…" : myVote ? "Change my vote" : "Cast my vote")}
            </button>}
          </form>
        </section>
      )}

      {feedback}

      {active && !firstCandidate && (
        <section className="p100-ballot-candidacy" aria-labelledby="project100-ballot-candidacy">
          <div>
            <h2 id="project100-ballot-candidacy">{t(standing ? "You’re on the ballot" : "Want to lead?")}</h2>
            <p className="p100-muted">{t(standing ? "Group members can vote for you." : "Stand to add your name to the ballot.")}</p>
          </div>
          {standing ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button type="button" className="p100-secondary" disabled={pending !== null}>
                  {t(pending === "withdraw" ? "Withdrawing…" : "Withdraw from the ballot")}
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent className="p100-ballot-dialog" lang={language}>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("Withdraw your candidacy?")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("Your name and any votes for you will be removed from the ballot.")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void runForLeader("withdraw")}>{t("Withdraw from the ballot")}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <button type="button" className="p100-secondary" disabled={pending !== null} onClick={() => void runForLeader("stand")}>
              {t(pending === "stand" ? "Adding your name…" : "Stand for leader")}
            </button>
          )}
        </section>
      )}

      <details className="p100-ballot-help">
        <summary>{t("How voting works")} <ChevronDown size={16} aria-hidden="true" /></summary>
        <p className="p100-muted">{t("Each member has one private vote and can change it while voting is open. The candidate with the most votes leads. If the vote is tied, the group has no leader until one candidate pulls ahead.")}</p>
      </details>
    </>
  );
}
