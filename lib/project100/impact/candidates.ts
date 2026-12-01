import { z } from "zod";

export const candidateConsentVersion = 1;
export const candidateConsentStatement = "I obtained permission from an authorised school, organisation, or parent or guardian to share this child’s information with the Project100 team. I can provide a record of that permission on request.";
export const candidateConsentSources = {
  school: "School",
  organisation: "Organisation",
  guardian: "Parent or guardian",
} as const;
export const candidateSupportOptions = {
  fees: "School fees",
  books: "Books and supplies",
  uniform: "School uniform",
  transport: "Transport",
  other: "Other school support",
} as const;
export const candidateStatusLabels = {
  submitted: "Submitted for review",
  approved: "Referral approved",
  verified: "Support verified",
  declined: "Closed by the team",
} as const;
export type CandidateStatus = keyof typeof candidateStatusLabels;

const requiredText = (label: string, limit: number) => z.string().trim().min(1, `Enter ${label}.`).max(limit);
export const candidateConsentSchema = z.strictObject({
  source: z.enum(Object.keys(candidateConsentSources) as (keyof typeof candidateConsentSources)[], { error: "Choose who gave consent." }),
  signature: z.string().trim().min(2, "Sign with your full name.").max(120),
  accepted: z.literal(true, { error: "Confirm you obtained consent before submitting." }),
  version: z.literal(candidateConsentVersion),
});
export const candidateSubmissionSchema = z.strictObject({
  submissionId: z.uuid(),
  groupId: z.uuid(),
  consent: candidateConsentSchema,
  candidateName: requiredText("the candidate’s name", 120),
  country: requiredText("the country", 90),
  state: z.string().trim().max(90),
  community: requiredText("the community", 120),
  school: requiredText("the proposed school", 160),
  stage: z.enum(["planned", "delivered"], { error: "Choose whether the support is planned or already delivered." }),
  support: z.array(z.enum(Object.keys(candidateSupportOptions) as (keyof typeof candidateSupportOptions)[])).min(1, "Choose at least one kind of support.")
    .max(Object.keys(candidateSupportOptions).length).transform(values => Array.from(new Set(values))),
  story: z.string().trim().max(2000),
});
export type CandidateSubmission = z.input<typeof candidateSubmissionSchema>;

export const candidateRecordFields = "id,group_id,stage,status,support,created_at,reviewed_at";
export type CandidateRecord = {
  id: string;
  group_id: string;
  stage: CandidateSubmission["stage"];
  status: CandidateStatus;
  support: CandidateSubmission["support"];
  created_at: string;
  reviewed_at: string | null;
};
export type CandidateReview = CandidateRecord & {
  member_id: string;
  candidate_name: string;
  country: string;
  state: string | null;
  community: string;
  school: string;
  story: string | null;
  consent_source: CandidateSubmission["consent"]["source"];
  consent_signature: string;
  consent_version: number;
  consent_at: string;
};
