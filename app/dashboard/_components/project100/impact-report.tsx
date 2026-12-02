import { useProject100Locale } from "./language";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Image from "@/components/safe-image";
import { project100Path } from "@/lib/project100/impact/navigation";
import type { ImpactGroup, ImpactReportGoal, ImpactView } from "@/lib/project100/impact/types";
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
function outreachPhoto(state: string | null) {
  const file = state && outreachFiles[state];
  return file ? project100OutreachPhotos.find(image => image.src === `/project100/outreach/${file}.webp`) : undefined;
}

export function Project100ImpactReport({ group, location, view, reload, overviewPath }: {
  group: ImpactGroup;
  location: string;
  view: ImpactView;
  reload: () => Promise<void>;
  overviewPath: string;
}) {
  const { t, number } = useProject100Locale();
  const childrenLabel = (children: number) => t(children === 1 ? "{count} child" : "{count} children", { count: number(children) });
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
        <ArrowLeft size={16} aria-hidden="true" /> {overviewPath === groupPath ? t("Back to overview") : t("Back to my community")}
      </Link>

      <div className="p100-report-lead">
        <header className="p100-report-hero">
          <div className="p100-report-hero-cover" data-photo={heroPhoto ? true : undefined}>
            {heroPhoto && (
              <Image src={heroPhoto.src} alt={t(heroPhoto.alt)} fill sizes="(min-width: 768px) 460px, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)" loading="eager" fetchPriority="high" />
            )}
            <div>
              <h1>{t("{location} impact report", { location })}</h1>
              {heroPhoto && <p>{t("Earlier school visit")}</p>}
            </div>
          </div>
          <dl className="p100-report-campaign" aria-label={t("Project100 campaign totals")}>
            <div>
              <dt>{t("Campaign target")}</dt>
              <dd>{t("1,000 children")}</dd>
            </div>
            <div>
              <dt>{t("Confirmed funding")}</dt>
              <dd><Totals value={view.totals.raised} /></dd>
            </div>
          </dl>
          <p className="p100-report-campaign-note">
            {reportGoals ? <><strong>{childrenLabel(childrenInGoals)}</strong> {t("in community goals")}</> : t("Community goals are unavailable.")}
          </p>
        </header>

        <section className="p100-report-goal" aria-labelledby="p100-report-local">
          <h2 id="p100-report-local" className="hub-panel-title">{t("Local goal")}</h2>
          {goal ? (
            <>
              <p className="p100-report-local-target">{childrenLabel(goal.children)} {t("to support")}</p>
              <FundingProgress group={group} goal={goal} showBar />
            </>
          ) : (
            <>
              <p className="p100-muted">{reportGoals ? t("No goal set yet.") : t("The community goal is unavailable.")}</p>
              <p className="p100-report-funding-line"><strong><Totals value={group.raised} /></strong> {t("raised")}</p>
            </>
          )}
        </section>
      </div>

      <section className="p100-report-neighbours" aria-labelledby="p100-report-neighbours">
        <h2 id="p100-report-neighbours" className="hub-panel-title">{onlyStates ? t("Other states") : t("Other communities")}</h2>
        {spotlights.length > 0 ? (
          <ul className="hub-events-rail p100-report-rail">
            {spotlights.map(({ group: other, goal: otherGoal, photo, hasFunding }) => {
              const name = t(other.state ?? other.country);
              return (
                <li key={other.id}>
                  <Link href={`${project100Path}/groups/${other.id}/plans`} className="p100-report-state"
                    aria-label={t("View {location} impact report", { location: name })}>
                    <div className="p100-report-state-cover" data-photo={photo ? true : undefined}>
                      {photo && <Image src={photo.src} alt={t(photo.alt)} fill sizes="(min-width: 768px) 250px, 300px" />}
                      <div>
                        <h3>{name}</h3>
                        {photo && <p>{t("Earlier school visit")}</p>}
                      </div>
                    </div>
                    <div className="p100-report-state-body">
                      {otherGoal ? (
                        <>
                          <p className="p100-report-state-target">{childrenLabel(otherGoal.children)} {t("to support")}</p>
                          <FundingProgress group={other} goal={otherGoal} />
                        </>
                      ) : (
                        <>
                          {hasFunding && <p><strong><Totals value={other.raised} /></strong> {t("raised")}</p>}
                          <p>{reportGoals ? t("No goal set yet") : t("Goal unavailable")}</p>
                        </>
                      )}
                      <span className="p100-report-state-action">{t("View report")} <ArrowUpRight size={15} aria-hidden="true" /></span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p100-muted">{onlyStates ? t("Other states will appear here as they set goals or raise funds.") : t("Other communities will appear here as they set goals or raise funds.")}</p>
        )}
      </section>

      <section className="p100-report-deliveries" aria-labelledby="p100-report-deliveries">
        <div className="p100-report-section-heading">
          <h2 id="p100-report-deliveries" className="hub-panel-title">{t("Plans and deliveries")}</h2>
          <Link className="p100-report-text-link" href={`${groupPath}/updates`}>
            {t("Impact history")} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {view.projects.length || view.spending.length ? (
          <GroupContent view={view} group={group} panel="plan" reload={reload} />
        ) : (
          <p className="p100-muted">{t("No plans or deliveries recorded yet.")}</p>
        )}
      </section>
    </div>
  );
}

function FundingProgress({ group, goal, showBar = false }: { group: ImpactGroup; goal: ImpactReportGoal; showBar?: boolean }) {
  const { t, money } = useProject100Locale();
  const raised = group.raised[goal.currency];
  const otherCurrency = goal.currency === "NGN" ? "USD" : "NGN";
  return (
    <>
      <p className="p100-report-funding-line">
        <strong>{money(raised, goal.currency)}</strong> {t("of {amount} raised", { amount: money(goal.targetMinor, goal.currency) })}
      </p>
      {showBar && <Progress raised={raised} target={goal.targetMinor}
        label={t("{location} funding progress in {currency}", { location: t(group.state ?? group.country), currency: goal.currency })} />}
      {group.raised[otherCurrency] > 0 && <p className="p100-report-other-funding">{money(group.raised[otherCurrency], otherCurrency)} {t("also raised")}</p>}
    </>
  );
}
