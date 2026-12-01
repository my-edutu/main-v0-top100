import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import Image from "@/components/safe-image";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { MemberAvatar } from "../member-avatar";
import {
  isProject100GroupDetail,
  project100GroupDetails,
  project100Path,
  type Project100GroupDetail,
  type project100GroupTabs,
} from "@/lib/project100/impact/navigation";
import type { RecordKey } from "@/lib/project100/impact/records";
import type { ImpactGroup, ImpactView } from "@/lib/project100/impact/types";
import { Project100CampaignCountdown } from "./campaign-countdown";
import { Project100CommunityReminders } from "./community-reminders";
import { Project100CommunityTools } from "./community-tools";
import { ContributionForm } from "./contribution-form";
import { GroupContent } from "./group-content";
import { Project100JourneyPhotos } from "./journey-photos";
import { Project100ImpactReport } from "./impact-report";
import { Project100ImpactJourney } from "./impact-journey";
import { Project100CandidateForm } from "./candidate-form";
import { UpdateComposer } from "./update-composer";

export type WorkspaceScreen = (typeof project100GroupTabs)[number]["id"] | Project100GroupDetail;

type WorkspaceData = {
  group: ImpactGroup;
  view: ImpactView;
  memberId: string;
  reload: () => Promise<void>;
  recordKey?: RecordKey;
};

const artwork = {
  overview: "school",
  contribute: "school-kit",
  community: "community-table",
} as const;

export function Project100GroupWorkspace({ screen, group, view, memberId, reload, recordKey, homeGroupPath }: WorkspaceData & {
  screen: WorkspaceScreen;
  homeGroupPath?: string;
}) {
  const location = group.state ?? (group.slug === "cd" ? "DR Congo" : group.country);
  const isOwnGroup = view.membership?.group_id === group.id;
  const groupPath = `${project100Path}/groups/${group.id}`;
  const overviewPath = homeGroupPath ?? groupPath;
  const visitingAnotherGroup = overviewPath !== groupPath;
  const otherGroupPath = view.membership ? `${project100Path}/groups/${view.membership.group_id}` : null;
  const communityLink = otherGroupPath ?? `${project100Path}/groups`;

  if (screen === "plans") {
    return <Project100ImpactReport group={group} location={location} view={view} reload={reload} overviewPath={overviewPath} />;
  }

  if (isProject100GroupDetail(screen)) {
    const { title, tab } = project100GroupDetails[screen];
    const back = tab === "community" ? ["/community", "Back to community"]
      : tab === "contribute" ? ["/support", "Back to Give"]
      : ["", "Back to overview"];
    return (
      <>
        <header className="p100-workspace-detail-heading">
          <Link className="p100-back" href={visitingAnotherGroup ? overviewPath : `${groupPath}${back[0]}`}>
            {visitingAnotherGroup ? "Back to my community" : back[1]}
          </Link>
          <h1>{title}</h1>
          {screen !== "candidate" && <p className="p100-muted">{location}</p>}
        </header>
        <GroupDetail screen={screen} group={group} view={view} memberId={memberId} reload={reload} recordKey={recordKey} />
      </>
    );
  }

  const count = `${group.members} ${group.members === 1 ? "member" : "members"}`;
  if (screen === "overview") {
    const hasLagosLandmark = group.country === "Nigeria" && group.state === "Lagos";
    const impactLink = (
      <Link className="p100-overview-impact" href={`${groupPath}/journey`}>
        See your impact <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    );
    return (
      <div className="p100-overview">
        {hasLagosLandmark ? (
          <header className="p100-landmark-card">
            <div className="p100-landmark-hero">
              <Image
                className="p100-landmark-image"
                src="/project100/landmarks/lagos-lekki-ikoyi-link-bridge.jpg"
                alt="The illuminated Lekki–Ikoyi Link Bridge over the lagoon at night"
                fill
                sizes="(min-width: 808px) 460px, (min-width: 768px) 60vw, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
                loading="eager"
                fetchPriority="high"
              />
              <div className="p100-landmark-copy">
                <h1>{location}</h1>
                <p>{count}</p>
                {impactLink}
              </div>
              <small className="p100-landmark-credit">
                <a href="https://commons.wikimedia.org/wiki/File:Night-view-of-lekki-link-bridge.jpg" aria-label="Photo by S.aderogba">S.aderogba</a>
                <span aria-hidden="true"> · </span>
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
              </small>
            </div>
            <Project100CampaignCountdown />
          </header>
        ) : (
          <header className="p100-workspace-cover">
            <div>
              <h1>{location}</h1>
              <p>{count}</p>
              {impactLink}
            </div>
            <Image src={`/project100/illustrations/${artwork.overview}.svg`} alt="" width={320} height={208} unoptimized />
          </header>
        )}

        {isOwnGroup ? (
          <Project100CommunityTools key={group.id} group={group} memberId={memberId} section="goal-preview" />
        ) : (
          <HomeCard href={communityLink}
            title={otherGroupPath ? "Go to my community" : "Choose my community"}
            summary="Find your local Project100 group." />
        )}
        <section className="p100-overview-shortcuts" aria-labelledby="p100-overview-shortcuts">
          <h2 id="p100-overview-shortcuts">Explore the group</h2>
          <div className="p100-overview-shortcut-grid" data-photo-shortcut={isOwnGroup}>
            <OverviewShortcut href={`${groupPath}/plans`} title="Impact report" illustration={artwork.overview} />
            <OverviewShortcut href={`${groupPath}/support`} title="Contribute" illustration={artwork.contribute} />
            <OverviewShortcut href={`${groupPath}/community`} title="Community" illustration={artwork.community} />
            {isOwnGroup && <OverviewShortcut href={`${groupPath}/photos`} title="Upload photos" illustration="journey-photos" />}
          </div>
        </section>

        <div className="p100-overview-journey p100-home-links">
          <HomeCard href={`${groupPath}/journey`} title="Certificates and receipts" illustration="certificate"
            summary="Download your documents and track your contributions." />
          {isOwnGroup && group.active && (
            <HomeCard href={`${groupPath}/candidate`} title="Submit a candidate" illustration="school-kit"
              summary="Refer a child for school support or record support you provided." />
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="p100-workspace-cover" data-screen={screen}>
        <div>
          <h1>{screen === "contribute" ? "Contribute" : "Community"}</h1>
          <p>{screen === "community" ? `${location} · ${count}` : location}</p>
        </div>
        <Image src={`/project100/illustrations/${artwork[screen]}.svg`} alt="" width={320} height={208} unoptimized loading="eager" />
      </header>

      {screen === "community" && <CommunityProfileCard />}

      {screen === "contribute" && (
        <>
          {isOwnGroup || view.canSupportAnyGroup ? (
            <Link className="p100-primary p100-workspace-action" href={`${groupPath}/give`}>
              Give what you can <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          ) : (
            <Link className="p100-primary p100-workspace-action" href={communityLink}>
              {otherGroupPath ? "Go to my community" : "Choose my community"}
            </Link>
          )}
          <section className="p100-panel p100-give-supporters" aria-labelledby="p100-confirmed-contributions">
            <h2 id="p100-confirmed-contributions">Confirmed contributions</h2>
            <GroupContent view={view} group={group} panel="supporters" reload={reload} />
          </section>
          <HomeCard href={`${groupPath}/journey`} title="Your contribution history"
            summary="Get receipts and certificates in your impact journey." />
        </>
      )}

      {screen === "community" && (
        <div className="p100-home-links">
          {isOwnGroup && (
            <>
              <HomeCard href={`${groupPath}/leader`} title="Community leader"
                summary="See the current leader, stand for election, or vote." />
              <HomeCard href={`${groupPath}/forms`} title="Forms"
                summary="Write an impact update and attach a photo." />
              <HomeCard href={`${groupPath}/people`} title="People in your group"
                summary="See the profiles members have chosen to share." />

            </>
          )}
          {(isOwnGroup || view.canManageCommunity) && <HomeCard href={`${groupPath}/reminders`} title="Community updates"
            summary={view.canManageCommunity ? "Send an announcement to this group." : "Read group notifications and manage your email preference."} />}
          <HomeCard href={`${groupPath}/updates`} title="Impact history"
            summary={view.updates[0]?.caption ?? "Read updates and see photos from your community."} />
        </div>
      )}
    </>
  );
}

function CommunityProfileCard() {
  const { member } = useDashboardMember();

  return (
    <Link href="/dashboard/me/profile" className="p100-home-card p100-community-profile">
      <MemberAvatar src={member.avatarUrl} initials={member.avatarInitials} size={44} />
      <div className="p100-home-card-body">
        <h2>My profile</h2>
        <p className="p100-muted">{member.name}</p>
      </div>
      <span className="p100-home-chevron" aria-hidden="true" />
    </Link>
  );
}

function OverviewShortcut({ href, title, illustration }: { href: string; title: string; illustration: string }) {
  return (
    <Link href={href} className="p100-overview-shortcut" data-illustration={illustration}>
      <Image src={`/project100/illustrations/${illustration}.svg`} alt="" width={320} height={208} unoptimized />
      <h3>{title}</h3>
    </Link>
  );
}

function GroupDetail({ screen, group, view, memberId, reload, recordKey }: WorkspaceData & {
  screen: Exclude<Project100GroupDetail, "plans">;
}) {
  const groupPath = `${project100Path}/groups/${group.id}`;
  const isOwnGroup = view.membership?.group_id === group.id;

  if (screen === "updates") {
    return (
      <>
        <div className="p100-actions">
          {isOwnGroup && <Link className="p100-primary" href={`${groupPath}/forms`}>Write an update</Link>}
          <Link className="p100-secondary" href={`${groupPath}/plans`}>View impact report</Link>
        </div>
        <GroupContent view={view} group={group} memberId={memberId} panel="updates" reload={reload} />
      </>
    );
  }

  if (screen === "journey") {
    return <Project100ImpactJourney key={recordKey?.id ?? "history"} groupPath={groupPath} view={view} recordKey={recordKey} />;
  }

  if (screen === "give" && (isOwnGroup || view.canSupportAnyGroup)) {
    return <ContributionForm key={group.id} group={group} enabled={view.checkoutEnabled} preview={view.checkoutPreview} onConfirmed={reload} />;
  }

  if (screen === "reminders" && (isOwnGroup || view.canManageCommunity)) {
    return <Project100CommunityReminders key={group.id} groupId={group.id} active={group.active} />;
  }

  if (!isOwnGroup) {
    return (
      <section className="p100-panel p100-choice">
        <p>Join this community to use this section.</p>
        <Link className="p100-primary" href={`${project100Path}/groups`}>
          {view.membership ? "Go to my community" : "Choose my community"}
        </Link>
      </section>
    );
  }

  switch (screen) {
    case "candidate":
      return group.active ? <Project100CandidateForm key={group.id} group={group} groupPath={groupPath} preview={view.checkoutPreview} /> : (
        <p className="p100-notice">Candidate submissions are closed for this community.</p>
      );
    case "goal":
    case "leader":
      return <Project100CommunityTools key={group.id} group={group} memberId={memberId} section={screen} />;
    case "photos":
      return <Project100JourneyPhotos groupId={group.id} groupPath={groupPath} reload={reload}
        photos={view.updates.filter(update => update.author_id === memberId && (update.image_url || update.image_unavailable))} />;
    case "people": {
      const names = view.memberNames ?? [];
      return (
        <section className="p100-panel p100-choice">
          {names.length > 0 ? (
            <ul className="p100-people">
              {names.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}
            </ul>
          ) : <p className="p100-muted">No other visible member profiles yet.</p>}
        </section>
      );
    }
    case "forms":
      return (
        <>
          <section className="p100-panel p100-choice p100-workspace-forms" aria-labelledby="p100-record-impact">
            <h2 id="p100-record-impact">Record an impact update</h2>
            <UpdateComposer groupId={group.id} key={group.id} />
          </section>
          <HomeCard href={`${groupPath}/updates`} title="View impact history"
            summary="Read published updates and view photos." />
        </>
      );
  }
}

function HomeCard({ href, title, summary, illustration }: { href: string; title: string; summary: string; illustration?: string }) {
  return (
    <Link href={href} className="p100-home-card" data-artwork={illustration}>
      <div className="p100-home-card-body">
        <h2>{title}</h2>
        <p className="p100-muted">{summary}</p>
      </div>
      {illustration && <Image src={`/project100/illustrations/${illustration}.svg`} alt="" width={100} height={70} unoptimized />}
      <span className="p100-home-chevron" aria-hidden="true" />
    </Link>
  );
}
