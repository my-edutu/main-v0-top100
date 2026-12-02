export const project100Path = "/dashboard/me/project100-scholarship";

export const project100GroupTabs = [
  { id: "overview", label: "Home", suffix: "" },
  { id: "contribute", label: "Give", suffix: "/support" },
  { id: "community", label: "Group", suffix: "/community" },
] as const;

type GroupTab = (typeof project100GroupTabs)[number]["id"];

export const project100GroupDetails = {
  invite: { title: "Special invite", tab: "overview" },
  photos: { title: "Upload photos", tab: "overview" },
  give: { title: "Make a contribution", tab: "contribute" },
  history: { title: "My impact records", tab: "contribute" },
  journey: { title: "My impact profile", tab: "overview" },
  candidate: { title: "Submit a candidate", tab: "overview" },
  goal: { title: "Community goal", tab: "overview" },
  plans: { title: "Impact report", tab: "overview" },
  updates: { title: "Impact history", tab: "community" },
  leader: { title: "Community leader", tab: "community" },
  reminders: { title: "Community updates", tab: "community" },
  people: { title: "People in your group", tab: "community" },
  forms: { title: "Forms", tab: "community" },
} as const satisfies Record<string, { title: string; tab: GroupTab }>;

export type Project100GroupDetail = keyof typeof project100GroupDetails;

export function isProject100GroupDetail(section: string): section is Project100GroupDetail {
  return Object.hasOwn(project100GroupDetails, section);
}

export function getProject100GroupNavigation(pathname: string, homeGroupId?: string | null) {
  const resolve = (viewedGroupPath: string, active: GroupTab) => {
    const groupPath = homeGroupId ? `${project100Path}/groups/${homeGroupId}` : viewedGroupPath;
    return { groupPath, active: groupPath === viewedGroupPath ? active : null };
  };
  const record = pathname.match(/^(\/dashboard\/me\/project100-scholarship\/groups\/[^/]+)\/journey\/(candidate|contribution)\/[^/]+\/?$/);
  if (record) return resolve(record[1], record[2] === "contribution" ? "contribute" : project100GroupDetails.journey.tab);
  const match = pathname.match(/^(\/dashboard\/me\/project100-scholarship\/groups\/[^/]+)(?:\/([^/]+))?\/?$/);
  if (!match) return null;
  const [, groupPath, section] = match;
  if (section && isProject100GroupDetail(section))
    return resolve(groupPath, project100GroupDetails[section].tab);
  const tab = project100GroupTabs.find(item => item.suffix === (section ? `/${section}` : ""));
  return tab ? resolve(groupPath, tab.id) : null;
}

export function isProject100GroupHome(pathname: string) {
  return getProject100GroupNavigation(pathname)?.groupPath === pathname.replace(/\/$/, "");
}
