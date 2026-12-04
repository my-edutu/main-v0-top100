"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "@/components/safe-image"
import useEmblaCarousel from "embla-carousel-react"
import { ArrowLeft, ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import type { Awardee } from "@/lib/awardees"

type SpotlightAwardee = Pick<Awardee, "slug" | "name" | "country"> & { avatar_url: string }

const control = "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-stone-300 px-3 text-sm font-semibold hover:bg-white focus-visible:outline-orange-700"

export default function ImpactAwardeeSpotlight({ awardees }: { awardees: SpotlightAwardee[] }) {
  const reducedMotion = usePrefersReducedMotion()
  const [viewport, api] = useEmblaCarousel({ align: "start", loop: true, duration: reducedMotion ? 0 : 24 })
  const [position, setPosition] = useState(0)
  const [stops, setStops] = useState<number[]>([])
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [failed, setFailed] = useState<string[]>([])
  const profiles = awardees.filter(person => !failed.includes(person.avatar_url))
  const playing = !paused && !reducedMotion

  useEffect(() => {
    if (!api) return
    const sync = () => {
      setPosition(api.selectedScrollSnap())
      setStops(api.scrollSnapList())
    }
    const stop = () => setPaused(true)
    sync()
    api.on("select", sync).on("reInit", sync).on("pointerDown", stop).on("slideFocus", stop)
    return () => { api.off("select", sync).off("reInit", sync).off("pointerDown", stop).off("slideFocus", stop) }
  }, [api])

  useEffect(() => {
    if (!api || stops.length < 2 || !playing || hovered) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        if (api.canScrollNext()) api.scrollNext()
        else api.scrollTo(0)
      }
    }, 8000)
    return () => window.clearInterval(timer)
  }, [api, stops.length, playing, hovered])

  function goTo(index: number) {
    setPaused(true)
    api?.scrollTo((index + stops.length) % stops.length)
  }

  return (
    <section id="leaders" aria-labelledby="portrait-title" className="scroll-mt-24 overflow-hidden bg-[#f3f4ee] py-10 sm:py-16">
      <div className="container" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        <div className="mb-6 flex items-end justify-between gap-4 border-t border-stone-300 pt-5">
          <h2 id="portrait-title" className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Faces of impact</h2>
          {stops.length > 1 && !reducedMotion && (
            <button type="button" className={control} aria-label={paused ? "Play portraits" : "Pause portraits"} onClick={() => setPaused(!paused)}>
              {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? "Play" : "Pause"}
            </button>
          )}
        </div>
        {profiles.length > 0 ? (
          <div role="region" aria-roledescription="carousel" aria-label="Awardee portraits">
            <div ref={viewport} className="overflow-hidden">
              <div className="-ml-4 flex touch-pan-y sm:-ml-6">
                {profiles.map(person => (
                  <div key={person.slug} className="min-w-0 flex-[0_0_82%] pl-4 sm:flex-[0_0_45%] sm:pl-6 lg:flex-[0_0_31%]">
                    <Link href={`/awardees/${encodeURIComponent(person.slug)}`} className="group relative block aspect-[3/4] overflow-hidden bg-stone-200 focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-orange-700">
                      <Image
                        src={person.avatar_url}
                        alt={`Portrait of ${person.name}`}
                        fill
                        sizes="(min-width: 1024px) 31vw, (min-width: 640px) 45vw, 82vw"
                        className="object-cover object-[center_28%]"
                        onError={() => setFailed(previous => [...previous, person.avatar_url])}
                      />
                      <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                        <div className="min-w-0 bg-[#ffdf88] px-3 py-2 text-stone-950">
                          {person.country && <p className="text-xs leading-5">{person.country}</p>}
                          <h3 className="break-words text-base font-semibold leading-tight sm:text-lg">{person.name}</h3>
                        </div>
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-stone-950"><ArrowUpRight size={18} aria-hidden="true" /></span>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : <p>Awardee spotlights are currently unavailable.</p>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          {stops.length > 1 && (
            <div className="flex items-center">
              <button type="button" aria-label="Previous portrait" className={control} onClick={() => goTo(position - 1)}><ArrowLeft size={18} /></button>
              <div className="flex px-1">
                {stops.map((_, i) => (
                  <button key={i} type="button" aria-label={`Go to portrait position ${i + 1}`} aria-current={position === i ? "true" : undefined} className="grid h-11 w-6 place-items-center focus-visible:outline-orange-700" onClick={() => goTo(i)}>
                    <span className={position === i ? "h-1.5 w-4 rounded-full bg-orange-700" : "size-1.5 rounded-full bg-stone-400"} />
                  </button>
                ))}
              </div>
              <button type="button" aria-label="Next portrait" className={control} onClick={() => goTo(position + 1)}><ArrowRight size={18} /></button>
            </div>
          )}
          <Link href="/awardees" className="inline-flex min-h-11 items-center gap-2 font-semibold underline decoration-orange-700 underline-offset-4">Meet all awardees <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  )
}
