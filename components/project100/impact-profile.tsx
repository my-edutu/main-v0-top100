import { MemberAvatar } from "@/app/dashboard/_components/member-avatar";
import { project100Locales } from "@/app/dashboard/_components/project100/messages";
import { initialsFromName } from "@/lib/groups/types";
import type { Project100Language } from "@/lib/project100/locale";
import type { ReactNode } from "react";
import "./impact-profile.css";

export type ProfileStory = { id: string; caption: string; image_url: string | null; created_at: string };
export type ImpactProfileData = {
  name: string; bio: string; avatar: string | null; community: string; children: number | null; stories: ProfileStory[];
};

export function ImpactProfile({ profile, language, actions, storyAction, bioEditor, goalUnavailable }: {
  profile: ImpactProfileData; language: Project100Language; actions?: ReactNode; bioEditor?: ReactNode; storyAction?: ReactNode; goalUnavailable?: boolean;
}) {
  const { t, number, date } = project100Locales[language];
  return <div className="impact-portrait">
    <section className="impact-portrait-cover">
      <div className="impact-portrait-person">
        <MemberAvatar src={profile.avatar} initials={initialsFromName(profile.name)} size={64} />
        <div><h2>{profile.name}</h2><p>{t("Project100 community · {place}", { place: t(profile.community) })}</p></div>
      </div>
      {(profile.bio || bioEditor) && <div className="impact-portrait-bio">
        {bioEditor ?? <p>{profile.bio}</p>}
      </div>}
      <div className="impact-portrait-goal">
        <div><h3>{t("Community school goal")}</h3>
          {profile.children === null ? <p>{t(goalUnavailable ? "The community goal is unavailable." : "No goal set yet.")}</p>
            : <p><strong>{number(profile.children)}</strong> {t(profile.children === 1 ? "child to support back into school" : "children to support back into school")}</p>}
        </div>
        <img src="/project100/illustrations/school.svg" alt="" width={120} height={78} />
      </div>
    </section>
    {actions}
    <section className="impact-portrait-stories">
      <h2>{t("Community stories")}</h2>
      {profile.stories.length ? profile.stories.map(story => <article key={story.id}>
        {story.image_url && <img src={story.image_url} alt={story.caption.slice(0,160)} loading="lazy" referrerPolicy="no-referrer" />}
        <time dateTime={story.created_at}>{date(story.created_at)}</time>
        <p>{story.caption}</p>
      </article>) : <p>{t("No community stories to show yet.")}</p>}
      {storyAction}
    </section>
  </div>;
}
