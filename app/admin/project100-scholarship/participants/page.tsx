import Link from "next/link";
import Form from "next/form";
import PageHeader from "../../components/PageHeader";
import { requireAdmin } from "@/lib/api/require-admin";
import { createAdminClient } from "@/lib/supabase/server";
import { impactMoney } from "@/lib/project100/impact/types";

const path = "/admin/project100-scholarship/participants";
const kinds = ["Awardee", "Guest", "Top100 member"];
const pageSize = 30;

export default async function ParticipantsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; kind?: string; page?: string }>;
}) {
  const auth = await requireAdmin();
  if ("error" in auth) return <p role="alert">Sign in with an admin account to view Project100 participants.</p>;
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const kind = params.kind && kinds.includes(params.kind) ? params.kind : "";
  const page = Math.min(1000000, Math.max(1, Number.parseInt(params.page ?? "", 10) || 1));
  let query = createAdminClient().from("project100_admin_participants")
    .select("id,name,kind,community,payments,ngn,usd", { count: "exact" });
  if (kind) query = query.eq("kind", kind);
  if (q) query = query.ilike("name", "%" + q.replace(/[\\%_]/g, "\\$&") + "%");
  const { data, count, error } = await query.order("name").order("id").range((page - 1) * pageSize, page * pageSize - 1);
  function pageLink(next: number) {
    return path + "?" + new URLSearchParams({ q, kind, page: String(next) });
  }
  return <div className="mx-auto max-w-6xl space-y-6">
    <PageHeader title="Project100 participants" backHref="/admin/project100-scholarship" backLabel="Project100 overview"
      description="See each participant’s current community and confirmed giving across all communities." />
    <Form key={JSON.stringify([q, kind])} action={path} className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm">Participant name<input name="q" type="search" defaultValue={q} maxLength={100} className="min-h-11 rounded-lg border px-3" /></label>
      <label className="grid gap-1 text-sm">Account type<select name="kind" defaultValue={kind} className="min-h-11 rounded-lg border px-3"><option value="">All participants</option>{kinds.map(k => <option key={k}>{k}</option>)}</select></label>
      <button className="min-h-11 rounded-lg bg-amber-300 px-5 font-medium">Apply filters</button>
    </Form>
    {error ? <p role="alert">Couldn’t load the participant report. <Link href={pageLink(1)} className="underline">Reload report</Link></p> : <>
      <h2 className="text-lg font-semibold">{count ?? 0} {(count === 1) ? "participant" : "participants"}</h2>
      {!data?.length ? <p>No participants on this page. <Link href={path} className="underline">Show all participants</Link></p> :
        <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm">
          <caption className="sr-only">Participant funding by currency</caption>
          <thead className="bg-stone-50"><tr>{["Participant", "Community", "Confirmed payments", "Naira raised", "US dollars raised"].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
          <tbody>{data.map(row => <tr key={row.id} className="border-t">
            <th scope="row" className="p-3 font-medium"><Link href={path + "/" + row.id} className="underline underline-offset-4">{row.name}</Link><span className="block text-xs font-normal text-stone-600">{row.kind}</span></th>
            <td className="p-3">{row.community ?? "No community joined"}</td><td className="p-3">{row.payments}</td>
            <td className="whitespace-nowrap p-3 tabular-nums">{impactMoney(row.ngn, "NGN")}</td>
            <td className="whitespace-nowrap p-3 tabular-nums">{impactMoney(row.usd, "USD")}</td>
          </tr>)}</tbody>
        </table></div>}
      <nav aria-label="Participant pages" className="flex gap-5 text-sm underline">
        {page > 1 && <Link href={pageLink(page - 1)}>Previous page</Link>}
        {page * pageSize < (count ?? 0) && <Link href={pageLink(page + 1)}>Next page</Link>}
      </nav>
    </>}
  </div>;
}
