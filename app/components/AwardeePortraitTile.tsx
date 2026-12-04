import type { ReactNode } from "react"

type Props = {
  name: string
  compact?: boolean
  children: ReactNode
}

export default function AwardeePortraitTile({ name, compact = false, children }: Props) {
  return (
    <>
      <div className={`relative overflow-hidden bg-stone-100 ${compact ? "aspect-square" : "aspect-[4/5]"}`}>
        {children}
      </div>
      <h3 className="mt-1.5 w-fit max-w-full break-words bg-[#ffdf88] px-2.5 py-1.5 text-sm font-semibold leading-tight text-stone-950">
        {name}
      </h3>
    </>
  )
}
