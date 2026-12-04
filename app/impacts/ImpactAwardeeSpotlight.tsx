"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import Image from "@/components/safe-image"
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import styles from "./spotlight.module.css"

type SpotlightAwardee = { slug: string; name: string; country: string | null; avatar_url: string | null }

function Portrait({ person }: { person: SpotlightAwardee }) {
  const [failed, setFailed] = useState(false)
  return (
    <Link href={`/awardees/${encodeURIComponent(person.slug)}`} prefetch={false} className="group relative block aspect-[4/5] overflow-hidden bg-stone-200 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-orange-700">
      {person.avatar_url && !failed ? (
        <Image src={person.avatar_url} alt={`Portrait of ${person.name}`} fill sizes="(min-width: 640px) 30vw, 48vw" className="object-cover object-[center_28%]" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true" className="grid h-full place-items-center bg-[#f5e4cc] pb-6 text-4xl font-medium text-[#86502b]">
          {person.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("")}
        </span>
      )}
      <div className="absolute inset-x-2 bottom-2 w-fit max-w-[calc(100%-1rem)] bg-[#ffdf88] px-2.5 py-1.5 text-stone-950">
        {person.country && <p className="text-xs">{person.country}</p>}
        <h3 className="break-words text-sm font-semibold leading-tight group-hover:underline sm:text-base">{person.name}</h3>
      </div>
    </Link>
  )
}

const control = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-stone-300 px-3 text-sm font-semibold focus-visible:outline-orange-700"

export default function ImpactAwardeeSpotlight({ awardees }: { awardees: SpotlightAwardee[] }) {
  const reducedMotion = usePrefersReducedMotion()
  const viewport = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [paused, setPaused] = useState(false)
  const [column, setColumn] = useState(0)
  const count = awardees.length
  const rotating = count > 6

  useEffect(() => {
    if (!viewport.current || !rotating) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [rotating])

  // Two rows, with just one incoming column beyond the widest viewport.
  const windowSize = rotating ? 8 : count
  const first = count ? ((column * 2) % count + count) % count : 0
  const profiles = Array.from({ length: windowSize }, (_, i) => awardees[(first + i) % count])

  function advance(direction: number) {
    setPaused(true)
    setColumn(previous => previous + direction)
  }

  return (
    <section id="leaders" aria-labelledby="portrait-title" className="scroll-mt-24 overflow-hidden bg-[#f3f4ee] py-10 sm:py-16">
      <div className="container">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-t border-stone-300 pt-5">
          <h2 id="portrait-title" className="text-3xl font-semibold tracking-tight sm:text-5xl">Faces of impact</h2>
          {rotating && !reducedMotion && (
            <button type="button" className={control} onClick={() => setPaused(value => !value)} aria-label={paused ? "Play portraits" : "Pause portraits"}>
              {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? "Play" : "Pause"}
            </button>
          )}
        </div>
        {count ? (
          <div ref={viewport} role="region" aria-label="Awardee portraits" className="overflow-hidden" onFocus={() => setPaused(true)}>
            <div className={rotating ? styles.track : "grid grid-cols-2 gap-3 sm:grid-cols-3"}
              data-playing={visible && !paused && !reducedMotion}
              onAnimationIteration={() => setColumn(previous => previous + 1)}>
              {profiles.map((person, i) => <Portrait key={`${(first + i) % count}-${i >= count}`} person={person} />)}
            </div>
          </div>
        ) : <p>Awardee spotlights are currently unavailable.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Link href="/awardees?year=all" className="inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-orange-700 underline-offset-4">Meet all awardees <ArrowRight size={17} /></Link>
          {rotating && <div className="flex gap-2">
            <button type="button" aria-label="Previous portraits" className={control} onClick={() => advance(-1)}><ArrowLeft size={17} /></button>
            <button type="button" aria-label="Next portraits" className={control} onClick={() => advance(1)}><ArrowRight size={17} /></button>
          </div>}
        </div>
      </div>
    </section>
  )
}
