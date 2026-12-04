import PageHeader from "../../components/PageHeader";
import { Project100ReferralLinks } from "../referral-links";
import "@/app/dashboard/_components/project100/impact.css";

export default function InvitationsPage() {
  return <div className="space-y-4"><PageHeader title="Project100 invitations" />
    <div className="p100 p100-admin"><Project100ReferralLinks /></div>
  </div>;
}
