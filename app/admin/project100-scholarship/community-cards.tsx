import Link from "next/link";
import { ArrowUpRight, MapPin, Users } from "lucide-react";
import Image from "@/components/safe-image";
import { regionPhoto } from "@/app/initiatives/project100/region-photos";
import { Totals } from "@/app/dashboard/_components/project100/shared";
import { impactMoney, type ImpactGroup, type ImpactReportGoals } from "@/lib/project100/impact/types";

export function CommunityCards({ groups, goals }: {
  groups: ImpactGroup[];
  goals: ImpactReportGoals | null | undefined;
}) {
  const cards = groups.map(group => ({ group, photo: regionPhoto(group) }));
  return <>
    <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
      {cards.map(({ group, photo }) => {
        const goal = goals?.[group.id];
        const goalStatus = goals ? "No team goal yet" : "Goal unavailable";
        return <li key={group.id} className="min-w-0">
          <Link href={`/admin/project100-scholarship/communities/${group.id}`} prefetch={false}
            aria-label={`Open ${group.name}`}
            className="admin-panel group flex h-full flex-col gap-3 p-3.5 text-zinc-950 hover:ring-1 hover:ring-orange-300">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-orange-50 text-orange-700">
                {photo ? <Image src={photo.src} alt="" fill sizes="44px" className="object-cover" /> : <MapPin size={18} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold leading-tight">{group.name}</h3>
                <span className="mt-1 flex items-center gap-1 text-xs text-zinc-600">
                  <Users size={13} aria-hidden="true" />{group.members.toLocaleString()} joined
                </span>
              </div>
              <ArrowUpRight size={16} aria-hidden="true" className="shrink-0 text-zinc-500 group-hover:text-orange-700" />
            </div>
            <div className="flex flex-1 flex-col gap-3">
              {goal ? <dl className="grid grid-cols-2 gap-2 rounded-lg bg-stone-50 px-2.5 py-2">
                <div><dt className="text-xs text-zinc-600">Children planned</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{goal.children.toLocaleString()}</dd></div>
                <div><dt className="text-xs text-zinc-600">Team target</dt>
                  <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">{impactMoney(goal.targetMinor, goal.currency)}</dd></div>
              </dl> : <dl className="rounded-lg bg-stone-50 px-2.5 py-2">
                <dt className="text-xs text-zinc-600">Sponsorship goal</dt>
                <dd className="mt-0.5 text-sm font-medium">{goalStatus}</dd>
              </dl>}
              <dl className="mt-auto flex items-baseline justify-between gap-2 border-t border-stone-200 pt-2">
                <dt className="shrink-0 text-xs text-zinc-600">Funds raised</dt>
                <dd className="min-w-0 text-right text-sm font-semibold tabular-nums"><Totals value={group.raised} zeroCurrency={goal?.currency} /></dd>
              </dl>
            </div>
          </Link>
        </li>;
      })}
    </ul>
    {cards.some(({ photo }) => photo?.credit) && <details className="mt-2 text-xs text-zinc-600">
      <summary className="w-fit cursor-pointer">Photo credits</summary>
      <ul className="mt-2 space-y-1">
        {cards.map(({ group, photo }) => photo?.credit && <li key={group.id}>
          <a className="underline" href={photo.credit.source}>{photo.caption}</a> · {photo.credit.author} · <a className="underline" href={photo.credit.licenseUrl}>{photo.credit.license}</a>
        </li>)}
      </ul>
      <p>Landmark photographs are cropped for display.</p>
    </details>}
  </>;
}
