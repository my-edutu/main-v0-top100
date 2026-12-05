import { z } from "zod";
import { currencySchema, impactAmountSchema } from "./impact/validation";

export const donationDraftSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().trim().toLowerCase().max(254),
  amount: z.string().max(13),
  currency: currencySchema,
  organisation: z.string().trim().max(120),
  credit: z.enum(["private", "group", "public"]),
}).superRefine((draft, ctx) => {
  const minor = impactAmountSchema.safeParse(draft.amount);
  if (!minor.success || minor.data < (draft.currency === "NGN" ? 100000 : 100))
    ctx.addIssue({ code: "custom", path: ["amount"], message: "Minimum donation is ₦1,000 or US$1." });
  if (draft.credit === "public" && !draft.organisation)
    ctx.addIssue({ code: "custom", path: ["organisation"], message: "Enter an organisation name for public credit." });
});
export type DonationDraft = z.infer<typeof donationDraftSchema>;
