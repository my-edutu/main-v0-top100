import { useProject100Locale } from "./language";
import Link from "next/link";
import Image from "@/components/safe-image";
import type { ImpactGroup, ImpactView } from "@/lib/project100/impact/types";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { initialsFromName } from "@/lib/groups/types";
import { MemberAvatar } from "../member-avatar";
import { GroupContent } from "./group-content";
import { Totals } from "./shared";

const shortcutArt = { leader: "community-ballot", notices: "community-notice" } as const;

export function CommunityShortcut({ href, title, summary, kind }: {
  href: string; title: string; summary: string; kind: keyof typeof shortcutArt;
}) {
  return (
    <Link href={href} className="p100-community-shortcut" data-kind={kind}>
      <div className="p100-community-shortcut-art">
        <Image src={`/project100/illustrations/${shortcutArt[kind]}.svg`} alt="" width={200} height={132} unoptimized />
        <span className="p100-home-chevron" aria-hidden="true" />
      </div>
      <div>
        <h2>{title}</h2>
        <p>{summary}</p>
      </div>
    </Link>
  );
}

export function CommunityJoinWelcome({ groupPath, location }: { groupPath: string; location: string }) {
  const { t } = useProject100Locale();
  const { member } = useDashboardMember();
  const firstName = member.name.trim().split(/\s+/)[0];
  return (
    <section className="p100-panel p100-community-section p100-community-welcome" aria-labelledby="p100-join-welcome">
      <h2 id="p100-join-welcome">{firstName
        ? t("Welcome to {location}, {name}", { location, name: firstName })
        : t("Welcome to {location}", { location })}</h2>
      <p className="p100-muted">{t("Start with one learner near you. Ask their family or school about fees or books, then invite someone to help.")}</p>
      <Link className="p100-primary justify-self-start" href={`${groupPath}/community`} replace scroll={false}>
        {t("Continue to community")}
      </Link>
    </section>
  );
}

export function CommunityPeople({ group, groupPath, names, overview = false }: {
  group: ImpactGroup;
  groupPath: string;
  names: string[];
  overview?: boolean;
}) {
  const { t } = useProject100Locale();
  const { member } = useDashboardMember();
  const visibleNames = overview ? names.slice(0, 4) : names;
  const profile = (
    <>
      <MemberAvatar src={member.avatarUrl} initials={member.avatarInitials} size={40} />
      <span className="p100-home-card-body">
        <strong>{member.name}</strong>
        <span className="p100-muted p100-community-profile-label">{t(member.project100Guest ? "Project100 member" : "My profile")}</span>
      </span>
    </>
  );
  return (
    <section className="p100-member-directory" aria-label={t("Community members")}>
      {overview && (
        <div className="p100-community-section-heading">
          <h2>{t("People in your group")}</h2>
          <Link href={`${groupPath}/people`}>{t("View members")}</Link>
        </div>
      )}
      {member.project100Guest ? (
        <div className="p100-directory-row">{profile}</div>
      ) : (
        <Link href="/dashboard/me/profile" className="p100-directory-row">
          {profile}
          <span className="p100-home-chevron" aria-hidden="true" />
        </Link>
      )}
      {visibleNames.length > 0 ? (
        <ul className="p100-directory-list" aria-label={t("Other members with public profiles")}>
          {visibleNames.map((name, index) => <li className="p100-directory-row" key={`${name}-${index}`}>
            <MemberAvatar initials={initialsFromName(name)} />
            <span>{name}</span>
          </li>)}
        </ul>
      ) : (
        <p className="p100-muted">{group.members === 1
          ? t("You’re the first member.")
          : t("Other members’ names appear when they share a public profile.")}</p>
      )}
      {!overview && <Link className="p100-secondary justify-self-start" href={`${groupPath}/invite`}>{t("Invite someone")}</Link>}
    </section>
  );
}

export function CommunityFunding({ group, groupPath, view }: {
  group: ImpactGroup;
  groupPath: string;
  view: ImpactView;
}) {
  const { t, money } = useProject100Locale();
  const currency = group.country === "Nigeria" ? "NGN" : "USD";
  const total = group.raised.NGN || group.raised.USD ? <Totals value={group.raised} /> : money(0, currency);
  return (
    <section className="p100-panel p100-community-section p100-community-funding-card" aria-labelledby="p100-community-funding">
      <div className="p100-community-funding-hero">
        <div>
          <h2 id="p100-community-funding">{t("Community funding")}</h2>
          <dl className="p100-community-funding">
            <dt>{t("Confirmed contributions")}</dt><dd>{total}</dd>
          </dl>
        </div>
        <Image src="/project100/illustrations/community-funding.svg" alt="" width={200} height={132} unoptimized />
      </div>
      {view.supporters.length > 0 && (
        <div>
          <h3>{t("Recent contributions")}</h3>
          <ul className="p100-community-funding-list">
            {view.supporters.slice(0, 2).map(supporter => (
              <li key={supporter.id}><span>{supporter.display_name === "Anonymous supporter" ? t("Anonymous supporter") : supporter.display_name}</span><strong>{money(supporter.amount_minor, supporter.currency)}</strong></li>
            ))}
          </ul>
        </div>
      )}
      <div className="p100-community-links">
        <Link href={`${groupPath}/support`}>{t("See contributions")}</Link>
        <Link href={`${groupPath}/plans`}>{t("View impact report")}</Link>
      </div>
    </section>
  );
}

export function CommunityActivity({ view, group, groupPath, canPost, reload }: {
  view: ImpactView;
  group: ImpactGroup;
  groupPath: string;
  canPost: boolean;
  reload: () => Promise<void>;
}) {
  const { t } = useProject100Locale();
  return (
    <section className="p100-panel p100-community-section p100-community-activity" aria-labelledby="p100-community-activity">
      <div className="p100-community-section-heading">
        <h2 id="p100-community-activity">{t("Recent updates")}</h2>
        <Link href={`${groupPath}/updates`}>{t("View history")}</Link>
      </div>
      <div className="p100-community-activity-preview" data-empty={view.updates.length === 0}>
        <GroupContent group={group} view={{ ...view, updates: view.updates.slice(0, 2) }} panel="updates" reload={reload} />
        {view.updates.length === 0 && <Image src="/project100/illustrations/journey-photos.svg" alt="" width={200} height={132} unoptimized />}
      </div>
      {canPost && (
        <div className="p100-community-links">
          <Link href={`${groupPath}/forms`}>{t("Write an update")}</Link>
          <Link href={`${groupPath}/photos`}>{t("Upload photos")}</Link>
        </div>
      )}
    </section>
  );
}
