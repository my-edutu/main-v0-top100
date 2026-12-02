import { z } from "zod";
import type { ImpactCurrency } from "./types";
import { currencySchema, impactAmountSchema } from "./validation";

export const leaderGoalError = "Only the elected community leader can set the goal.";

export const communityGoalInput = z.object({
  children: z.string().regex(/^[1-9]\d{0,3}$/, "Enter a whole number of children.").transform(Number).pipe(z.number().max(1000)),
  cost: impactAmountSchema,
  currency: currencySchema,
  revision: z.number().int().nonnegative(),
}).strict().transform(({ cost, children, ...rest }) => ({
  ...rest,
  children,
  costMinor: cost,
  targetMinor: cost * children,
})).refine(goal => goal.targetMinor <= 100_000_000_000, "The total goal exceeds the supported amount.");

const groupInput = { groupId: z.guid() };
const communityActions = (candidateId: z.ZodType<string>) => z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("complete-welcome") }),
  z.strictObject({ action: z.literal("set-goal"), ...groupInput, goal: communityGoalInput }),
  z.strictObject({ action: z.literal("stand"), ...groupInput }),
  z.strictObject({ action: z.literal("withdraw"), ...groupInput }),
  z.strictObject({ action: z.literal("vote"), ...groupInput, candidateId }),
]);

export const communityAction = communityActions(z.guid());
export const devCommunityAction = communityActions(z.string().min(1).max(100));

export type CommunityGoal = {
  children: number;
  costMinor: number;
  currency: ImpactCurrency;
  targetMinor: number;
  revision: number;
};
export type CommunityCandidate = { id: string; name: string; votes: number };
export type CommunityView = {
  active: boolean;
  goal: CommunityGoal | null;
  candidates: CommunityCandidate[];
  myVote: string | null;
};
export function communityLeader(candidates: CommunityCandidate[]) {
  const highest = Math.max(0, ...candidates.map(candidate => candidate.votes));
  const leaders = candidates.filter(candidate => candidate.votes === highest);
  return highest > 0 && leaders.length === 1 ? leaders[0] : null;
}
