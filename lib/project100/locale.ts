export const project100Languages = ["en", "fr"] as const;
export type Project100Language = (typeof project100Languages)[number];

export function isProject100Language(value: unknown): value is Project100Language {
  return value === "en" || value === "fr";
}
