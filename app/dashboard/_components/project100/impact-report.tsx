import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "@/components/safe-image";
import { project100Path } from "@/lib/project100/impact/navigation";
import { impactMoney, type ImpactGroup, type ImpactReportGoal, type ImpactView } from "@/lib/project100/impact/types";
import { project100OutreachPhotos } from "@/lib/project100/outreach-photos";
import { GroupContent } from "./group-content";
import { Progress, Totals } from "./shared";
import "./impact-report.css";

const outreachFiles: Partial<Record<string, string>> = {
  Anambra: "02-anambra",
  Bayelsa: "08-bayelsa",
  Delta: "17-delta",
  Lagos: "27-lagos",
};
const count = new Intl.NumberFormat("en-NG");

function outreachPhoto(state: string | null) {
  const file = state && outreachFiles[state];
  return file ? project100OutreachPhotos.find(image => image.src === `/project100/outreach/${file}.webp`) : undefined;
}

function childrenLabel(children: number) {
  return `${count.format(children)} ${children === 1 ? "child" : "children"}`;
}

export function Project100ImpactReport({ group, location, view, reload, overviewPath }: {
  group: ImpactGroup;
  location: string;
  view: ImpactView;
  reload: () => Promise<void>;
  overviewPath: string;
}) {
  const { groups, reportGoals } = view;
  const groupPath = `${project100Path}/groups/${group.id}`;
  const heroPhoto = outreachPhoto(group.state);
  const goal = reportGoals?.[group.id];
  const childrenInGoals = groups.reduce((total, entry) => total + (reportGoals?.[entry.id]?.children ?? 0), 0);
  const onlyStates = group.country === "Nigeria";
  const spotlights = groups
    .filter(entry => entry.active && entry.id !== group.id && (!onlyStates || entry.country === "Nigeria"))
    .map(entry => {
      const peerGoal = reportGoals?.[entry.id];
      const photo = outreachPhoto(entry.state);
      const hasFunding = entry.raised.NGN > 0 || entry.raised.USD > 0;
      // Prioritize current activity without comparing amounts in different currencies.
      const rank = Number(hasFunding) * 8 + Number(Boolean(peerGoal)) * 4 + Number(Boolean(photo)) * 2 + Number(entry.members > 0);
      return { group: entry, goal: peerGoal, photo, hasFunding, rank };
    })
    .filter(entry => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank || a.group.name.localeCompare(b.group.name))
    .slice(0, 3);

  return (
    <div className="p100-impact-report">
      <Link className="p100-report-back" href={overviewPath}>
        <ArrowLeft size={16} aria-hidden="true" /> {overviewPath === groupPath ? "Back to overview" : "Back to my community"}
      </Link>

      <div className="p100-report-lead">
        <header className="p100-report-hero">
          <div className="p100-report-hero-cover" data-photo={heroPhoto ? true : undefined}>
            {heroPhoto && (
              <Image src={heroPhoto.src} alt={heroPhoto.alt} fill sizes="(min-width: 768px) 460px, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)" loading="eager" fetchPriority="high" />
            )}
            <div>
              <h1>{location} impact report</h1>
              {heroPhoto && <p>Earlier school visit</p>}
            </div>
          </div>
          <dl className="p100-report-campaign" aria-label="Project100 campaign totals">
            <div>
              <dt>Campaign target</dt>
              <dd>1,000 children</dd>
            </div>
            <div>
              <dt>Confirmed funding</dt>
              <dd><Totals value={view.totals.raised} /></dd>
            </div>
          </dl>
          <p className="p100-report-campaign-note">
            {reportGoals ? <><strong>{childrenLabel(childrenInGoals)}</strong> in community goals</> : "Community goals are unavailable."}
          </p>
        </header>

        <section className="p100-report-goal" aria-labelledby="p100-report-local">
          <h2 id="p100-report-local" className="hub-panel-title">Local goal</h2>
          {goal ? (
            <>
              <p className="p100-report-local-target">{childrenLabel(goal.children)} to support</p>
              <FundingProgress group={group} goal={goal} showBar />
            </>
          ) : (
            <>
              <p className="p100-muted">{reportGoals ? "No goal set yet." : "The community goal is unavailable."}</p>
              <p className="p100-report-funding-line"><strong><Totals value={group.raised} /></strong> raised</p>
            </>
          )}
        </section>
      </div>

      <section className="p100-report-neighbours" aria-labelledby="p100-report-neighbours">
        <h2 id="p100-report-neighbours" className="hub-panel-title">{onlyStates ? "Other states" : "Other communities"}</h2>
        {spotlights.length > 0 ? (
          <ul className="hub-events-rail p100-report-rail">
            {spotlights.map(({ group: other, goal: otherGoal, photo, hasFunding }) => {
              const name = other.state ?? other.country;
              return (
                <li key={other.id}>
                  <Link href={`${project100Path}/groups/${other.id}/plans`} className="p100-report-state"
                    aria-label={`View ${name} impact report`}>
                    <div className="p100-report-state-cover" data-photo={photo ? true : undefined}>
                      {photo && <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 768px) 250px, 300px" />}
                      <div>
                        <h3>{name}</h3>
                        {photo && <p>Earlier school visit</p>}
                      </div>
                    </div>
                    <div className="p100-report-state-body">
                      {otherGoal ? (
                        <>
                          <p className="p100-report-state-target">{childrenLabel(otherGoal.children)} to support</p>
                          <FundingProgress group={other} goal={otherGoal} />
                        </>
                      ) : (
                        <>
                          {hasFunding && <p><strong><Totals value={other.raised} /></strong> raised</p>}
                          <p>{reportGoals ? "No goal set yet" : "Goal unavailable"}</p>
                        </>
                      )}
                      <span className="p100-report-state-action">View report <ArrowUpRight size={15} aria-hidden="true" /></span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p100-muted">{onlyStates ? "Other states will appear here as they set goals or raise funds." : "Other communities will appear here as they set goals or raise funds."}</p>
        )}
      </section>

      <section className="p100-report-deliveries" aria-labelledby="p100-report-deliveries">
        <div className="p100-report-section-heading">
          <h2 id="p100-report-deliveries" className="hub-panel-title">Plans and deliveries</h2>
          <Link className="p100-report-text-link" href={`${groupPath}/updates`}>
            Impact history <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {view.projects.length || view.spending.length ? (
          <GroupContent view={view} group={group} panel="plan" reload={reload} />
        ) : (
          <p className="p100-muted">No plans or deliveries recorded yet.</p>
        )}
      </section>
    </div>
  );
}

function FundingProgress({ group, goal, showBar = false }: { group: ImpactGroup; goal: ImpactReportGoal; showBar?: boolean }) {
  const raised = group.raised[goal.currency];
  const otherCurrency = goal.currency === "NGN" ? "USD" : "NGN";
  return (
    <>
      <p className="p100-report-funding-line">
        <strong>{impactMoney(raised, goal.currency)}</strong> of {impactMoney(goal.targetMinor, goal.currency)} raised
      </p>
      {showBar && <Progress raised={raised} target={goal.targetMinor} label={`${group.state ?? group.country} funding progress in ${goal.currency}`} />}
      {group.raised[otherCurrency] > 0 && <p className="p100-report-other-funding">{impactMoney(group.raised[otherCurrency], otherCurrency)} also raised</p>}
    </>
  );
}
