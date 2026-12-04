"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "@/components/safe-image";
import type { RegionPhoto } from "./region-photos";
import { ArrowRight, Search } from "lucide-react";
import s from "./programme.module.css";

type Card = {
  slug: string;
  photo?: RegionPhoto;
  name: string;
  country: string;
  state: string | null;
  goal: number | null;
  latest: string | null;
};

const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

export function CommunityCards({ groups, statesFirst }: { groups: Card[]; statesFirst: boolean }) {
  const countries = groups.filter(group => !group.state);
  const states = groups.filter(group => group.state);
  const [scope, setScope] = useState(statesFirst || countries.length === 0 ? "states" : "countries");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);
  const query = search.trim().toLowerCase();
  const category = scope === "states" ? states : countries;
  const matches = query ? groups.filter(group => [group.name, group.country, group.state === "Federal Capital Territory" ? "FCT Abuja" : ""].some(value => value.toLowerCase().includes(query))) : category;
  const visible = expanded || query ? matches : matches.slice(0, 6);
  return (
    <div>
      <div className={s.tools}>
        <div className={s.tabs} role="group" aria-label="Community regions">
          {([["countries", "Countries", countries.length], ["states", "Nigerian states & FCT", states.length]] as const).map(([value, label, count]) =>
            <button key={value} aria-pressed={!query && scope === value} onClick={() => { setScope(value); setSearch(""); setExpanded(false); }}>
              {label} <span>{count}</span>
            </button>
          )}
        </div>
        <label className={s.search}><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search all communities" placeholder="Search communities" value={search} onChange={e => setSearch(e.target.value)} /></label>
      </div>
      {query && matches.length > 0 && <p className={s.resultCount} role="status">{matches.length} {matches.length === 1 ? "community" : "communities"} found</p>}
      <ul className={s.cards}>
        {visible.map(group => (
          <li key={group.slug}>
            <Link prefetch={false} className={s.card} href={"/initiatives/project100/communities/" + encodeURIComponent(group.slug)}>
              {group.photo && <span className={s.cardPhoto}>
                <Image src={group.photo.src} alt="" fill sizes="(max-width: 540px) 92vw, (max-width: 850px) 45vw, 360px" />
              </span>}
              <span className={s.cardBody}>
                <strong>{group.name}</strong>
                <ArrowRight className={s.cardArrow} size={19} aria-hidden="true" />
                {group.photo && <span>{group.photo.caption}</span>}
                {group.latest
                  ? <small>Updated {shortDate.format(new Date(group.latest))}</small>
                  : group.goal !== null && <small>Goal · {group.goal} {group.goal === 1 ? "child" : "children"}</small>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!matches.length && <p role="status">No communities found. {query && <button className={s.textLink} onClick={() => setSearch("")}>Clear search</button>}</p>}
      {!query && matches.length > 6 && <button className={s.more} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer communities" : "Show all " + matches.length + " communities"}</button>}
      {visible.some(entry => entry.photo?.credit) && <details className={s.credits}>
        <summary>Photo credits</summary>
        <ul>{visible.map(({ slug, photo }) => photo?.credit && <li key={slug}>
          <a href={photo.credit.source}>{photo.caption}</a> — {photo.credit.author} · <a href={photo.credit.licenseUrl}>{photo.credit.license}</a>
        </li>)}</ul>
        <p>Landmark photos are resized and cropped for display.</p>
      </details>}
    </div>
  );
}
