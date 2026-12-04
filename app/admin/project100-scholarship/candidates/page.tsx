import { requireAdmin } from "@/lib/api/require-admin";
import { loadCandidateQueue } from "@/lib/project100/impact/candidate-queue";
import CandidateReviewPanel from "./candidate-review-panel";

export default async function CandidateReviewPage() {
  const auth = await requireAdmin();
  if ("error" in auth) return <p role="alert">Admin access is required to review referrals.</p>;
  const queue = await loadCandidateQueue("submitted", 0).catch(() => null);
  return <CandidateReviewPanel initialResult={queue} />;
}
