import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

import Image from '@/components/safe-image'

export function Project100LaunchCard() {
  return (
    <Link
      href="/dashboard/me/project100-scholarship"
      prefetch
      className="relative isolate col-span-full flex min-h-[184px] items-end overflow-hidden rounded-[20px] bg-[#23180e] px-[18px] pb-4 pt-12 text-[#fff] min-[800px]:min-h-[220px] min-[800px]:px-7 min-[800px]:pb-6"
    >
      <Image
        src="/project100/outreach/17-delta.webp"
        alt=""
        fill
        sizes="(min-width: 1280px) 1000px, (min-width: 1024px) 78vw, 100vw"
        className="object-cover object-[50%_45%]"
        fetchPriority="high"
      />
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#17120e] via-[#17120e]/65 to-transparent" />
      <div className="relative grid gap-2">
        <h2 className="max-w-[460px] text-balance text-[21px] font-semibold leading-[1.15] tracking-tight min-[800px]:text-[26px]">
          Project100 Scholarship has been launched
        </h2>
        <span className="inline-flex items-center gap-2 text-sm">
          Explore Project100 <ArrowUpRight size={16} aria-hidden="true" />
        </span>
      </div>
    </Link>
  )
}
