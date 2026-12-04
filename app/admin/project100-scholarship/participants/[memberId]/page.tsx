import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/api/require-admin";
import { createAdminClient } from "@/lib/supabase/server";
import { impactMoney } from "@/lib/project100/impact/types";
import PageHeader from "../../../components/PageHeader";
import { AssignCommunity } from "./set-community";

export default async function ParticipantProfile({
  params,
}: {
  params: Promise<{ memberId: string }>;
}) {
  const auth = await requireAdmin();
  if ("error" in auth) return <p role="alert">Admin access required.</p>;
  const { memberId } = await params;
  if (!z.guid().safeParse(memberId).success) notFound();
  const db = createAdminClient();
  const [profile, membership, groups] = await Promise.all([
    db
      .from("project100_admin_participants")
      .select("name,kind,community,joined_at,payments,ngn,usd")
      .eq("id", memberId)
      .maybeSingle(),
    db
      .from("project100_support_memberships")
      .select("group_id")
      .eq("member_id", memberId)
      .maybeSingle(),
    db
      .from("project100_support_groups")
      .select("id,name")
      .eq("active", true)
      .order("name"),
  ]);
  if (profile.error || membership.error || groups.error)
    return (
      <p role="alert">
        Could not load participant details. Reload this page to try again.
      </p>
    );
  const person = profile.data;
  if (!person) notFound();
  return (
    <div className="space-y-4">
      <PageHeader
        title={person.name}
        description={person.kind}
        backHref="/admin/project100-scholarship/participants"
        backLabel="Participants"
      />
      <dl className="admin-panel grid grid-cols-2 gap-4 p-4 text-sm">
        {[
          ["Current community", person.community ?? "Unassigned"],
          [
            "Joined",
            person.joined_at
              ? new Date(person.joined_at).toLocaleDateString("en-GB", {
                  timeZone: "Africa/Lagos",
                })
              : "—",
          ],
          ["Confirmed donations", person.payments],
          [
            "Amount donated",
            impactMoney(person.ngn, "NGN") +
              " · " +
              impactMoney(person.usd, "USD"),
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <AssignCommunity
        key={membership.data?.group_id ?? "new"}
        memberId={memberId}
        previous={membership.data?.group_id ?? null}
        groups={groups.data ?? []}
      />
    </div>
  );
}
