import PageHeader from "../../components/PageHeader";
import { OperationsManagerQueue } from "./queue";

export default function OperationsManagersPage() {
  return <div className="space-y-5">
    <PageHeader title="Community operations managers" description="Review applicants, appoint one current manager for each community, and send the leaders group invite by email." />
    <OperationsManagerQueue />
  </div>;
}
