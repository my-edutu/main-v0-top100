import type { ImpactGroup } from "./types";

export type Project100CommunityBrand = Pick<ImpactGroup, "id" | "slug" | "country" | "state">;

export type Project100WelcomeView = {
  completed: boolean;
  community: Project100CommunityBrand | null;
};

const landmarks = {
  cameroon: {
    key: "cameroon",
    src: "/project100/landmarks/mount-cameroon-from-buea.webp",
    alt: "Mount Cameroon above the rooftops and trees of Buea",
    author: "Adesolive",
    source: "https://commons.wikimedia.org/wiki/File:Mount_Cameroon_National_Park_02.jpg",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  lagos: {
    key: "lagos",
    src: "/project100/landmarks/lagos-lekki-ikoyi-link-bridge.jpg",
    alt: "The illuminated Lekki–Ikoyi Link Bridge over the lagoon at night",
    author: "S.aderogba",
    source: "https://commons.wikimedia.org/wiki/File:Night-view-of-lekki-link-bridge.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
} as const;

export function project100CommunityName(group: Project100CommunityBrand) {
  return group.state ?? (group.slug === "cd" ? "DR Congo" : group.country);
}

export function project100CommunityLandmark(group: Project100CommunityBrand) {
  if (group.country === "Cameroon") return landmarks.cameroon;
  if (group.country === "Nigeria" && group.state === "Lagos") return landmarks.lagos;
  return null;
}
