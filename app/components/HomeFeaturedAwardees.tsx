"use client"

import { useMemo, useState } from "react"
import Image from "@/components/safe-image"
import Link from "next/link"
import { ArrowRight, Pause, Play } from "lucide-react"

import { resolveSupabasePortrait } from "@/lib/media/remote-image-source"

type SpotlightAwardee = {
  slug: string
  name: string
  avatar_url?: string | null
}

type Props = {
  awardees: SpotlightAwardee[]
  cohortSize: number
}

const toSlug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")

export default function HomeFeaturedAwardees({ awardees, cohortSize }: Props) {
  const [paused, setPaused] = useState(false)
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set())

  const safeAwardees = useMemo(
    () =>
      awardees.map((entry) => ({
        ...entry,
        avatar_url: resolveSupabasePortrait(entry.avatar_url),
        slug: entry.slug && entry.slug.trim().length > 0 ? entry.slug : toSlug(entry.name),
      })).filter((entry) => entry.avatar_url && !imageErrors.has(entry.slug)),
    [awardees, imageErrors],
  )

  const rows = useMemo(
    () => Array.from({ length: 2 }, (_, rowIndex) => safeAwardees.filter((_, index) => index % 2 === rowIndex)).filter(row => row.length),
    [safeAwardees],
  )

  return (
    <section id="awardees" aria-labelledby="home-awardees-heading" className="scroll-mt-24 bg-white py-10 text-stone-950 sm:py-16">
      <div className="container space-y-7 sm:space-y-9">
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-t border-stone-300 pt-5">
          <h2 id="home-awardees-heading" className="max-w-[18ch] text-balance text-4xl font-semibold leading-none tracking-tight sm:text-5xl lg:text-6xl">
            Meet our 2026 Africa Future Leaders
          </h2>
          {cohortSize > 0 && (
            <p className="border-l-2 border-orange-600 pl-4">
              <strong className="block text-3xl font-semibold leading-none tracking-tight sm:text-5xl">{cohortSize.toLocaleString("en-GB")}</strong>
              <span className="mt-1 block text-sm text-stone-700">Public profiles in the 2026 cohort</span>
            </p>
          )}
        </header>

        <div className="space-y-3 sm:space-y-4" data-paused={paused}>
          {safeAwardees.length === 0 ? (
            <p className="border-y border-stone-200 py-6 text-stone-700">Portraits are currently unavailable. Explore the cohort in the directory below.</p>
          ) : rows.map((row, rowIndex) => row.length > 0 && (
            <div
              key={rowIndex}
              className="leader-marquee"
              role="region"
              aria-label={`Leader row ${rowIndex + 1} of ${rows.length}`}
            >
              <div
                className={`leader-marquee-track ${rowIndex % 2 === 1 ? "leader-marquee-track-reverse" : ""}`}
                style={{ animationDuration: `${row.length * 7}s`, animationName: row.length < 6 ? "none" : undefined }}
              >
                {(row.length < 6 ? [false] : [false, true]).map((isDuplicate) => (
                  <div
                    key={isDuplicate ? "duplicate" : "leaders"}
                    className="leader-marquee-group"
                    aria-hidden={isDuplicate || undefined}
                  >
                    {row.map((awardee, index) => (
                      <Link
                        key={awardee.slug}
                        href={`/awardees/${encodeURIComponent(awardee.slug)}`}
                        aria-label={`View ${awardee.name}'s profile`}
                        tabIndex={isDuplicate ? -1 : undefined}
                        prefetch={false}
                        className="group block w-[150px] shrink-0 focus-visible:outline focus-visible:outline-orange-700 sm:w-[180px] lg:w-[216px]"
                      >
                        <div className="relative aspect-[4/5] overflow-hidden bg-stone-100">
                          {awardee.avatar_url && !imageErrors.has(awardee.slug) ? (
                            <Image
                              src={awardee.avatar_url}
                              alt={`${awardee.name}, 2026 Africa Future Leader`}
                              fill
                              sizes="(max-width: 639px) 150px, (max-width: 1023px) 180px, 216px"
                              className="object-contain"
                              loading={!isDuplicate && index < 4 ? "eager" : "lazy"}
                              fetchPriority={!isDuplicate && rowIndex === 0 && index < 2 ? "high" : "auto"}
                              quality={90}
                              onError={() => setImageErrors((previous) => new Set(previous).add(awardee.slug))}
                            />
                          ) : null}
                        </div>
                        <div className="pt-1.5">
                          <h3 className="w-fit max-w-full break-words bg-[#ffdf88] px-2.5 py-1.5 text-sm font-semibold leading-tight text-stone-950">{awardee.name}</h3>
                        </div>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/awardees?year=2026"
            className="inline-flex min-h-11 items-center gap-3 font-semibold underline decoration-orange-700 underline-offset-4 focus-visible:outline-orange-700"
          >
            View all 2026 leaders
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          {rows.some(row => row.length >= 6) && (
            <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stone-300 px-4 text-sm font-semibold motion-reduce:hidden" onClick={() => setPaused(value => !value)}>
              {paused ? <Play size={15} /> : <Pause size={15} />}
              {paused ? "Play portraits" : "Pause portraits"}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
