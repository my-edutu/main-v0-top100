'use client'

import Link from 'next/link'
import Image from '@/components/safe-image'
import { ArrowRight, Eye, Medal, ScrollText } from 'lucide-react'
import { awardCertificateDownloadPath } from '@/lib/award-certificates/download'
import { project100Path } from '@/lib/project100/impact/navigation'
import { awardLettersPath, canCreateAwardLetters, letterOptions } from '../_lib/award-letters'
import { useDashboardMember } from '../_providers/dashboard-member'
import { CertificateDialog } from './certificate-dialog'

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2'

const awardHomeLinks = [
  {
    href: awardLettersPath,
    icon: ScrollText,
    title: 'Your award letters and certificates',
    description: 'Recommendation letters, invitations and certificate PDFs',
  },
  {
    href: '/dashboard/me/award',
    icon: Medal,
    title: 'Get your award',
    description: 'Physical award and delivery options',
  },
]

const letterBanners = [
  {
    title: letterOptions.recommendation.title,
    href: `${awardLettersPath}/recommendation`,
    surface: 'bg-[linear-gradient(108deg,#FFDD38_0%,#FFE870_57%,#FFF2B4_100%)] text-[#261D06]',
    artwork: '/images/award-letters/recommendation.webp',
    description: 'Create a recommendation for a scholarship, job or programme, or reopen a saved letter.',
    action: 'Open recommendations',
  },
  {
    title: letterOptions.invitation.title,
    href: `${awardLettersPath}/invitation`,
    surface: 'bg-[linear-gradient(108deg,#DAD4FF_0%,#E5DDFF_57%,#F5E6F9_100%)] text-[#281C4D]',
    artwork: '/images/award-letters/invitation.webp',
    description: 'Download your festival invitation for travel or sponsorship.',
    action: 'Create invitation',
  },
  {
    title: 'Digital award certificate',
    href: awardCertificateDownloadPath,
    surface: 'bg-[linear-gradient(108deg,#AFE6D4_0%,#C9EDE1_57%,#E6F6EF_100%)] text-[#173830]',
    artwork: '/illustrations/promo-award.svg',
    description: 'Your personalized Top100 Africa Future Leaders certificate.',
    action: 'View certificate',
  },
  {
    title: 'Project100 Scholarship Certificate of Service',
    href: project100Path,
    surface: 'bg-[linear-gradient(108deg,#F8DEB3_0%,#FBE8CE_57%,#FFF2E2_100%)] text-[#3C2A17]',
    artwork: '/images/award-letters/certificate.webp',
    description: 'Join your local group and help children return to school.',
    action: 'Open Project100',
  },
] as const

export function AwardHomeCards() {
  const { member } = useDashboardMember()
  const links = canCreateAwardLetters(member) ? awardHomeLinks : [{
    ...awardHomeLinks[0],
    title: 'Your certificates',
    description: 'Top100 award and Project100 service certificates',
  }]

  return (
    <div className="col-span-full grid auto-rows-fr gap-3">
      {links.map(({ href, icon: Icon, title, description }) => (
        <Link key={href} href={href} className={`group flex min-w-0 items-center gap-4 rounded-2xl border border-[#EBDDCA] bg-[#FFF8E7] p-4 text-[#171412] transition-colors hover:border-[#D68A38] hover:bg-[#FFF1D0] sm:p-5 ${focus}`}>
          <span className="grid size-12 shrink-0 place-items-center rounded-[14px] border border-[#E9CB68] bg-[#FFE991] text-[#674413]">
            <Icon size={25} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold leading-tight tracking-tight">{title}</span>
            <span className="mt-1 block text-sm leading-5 text-[#625449]">{description}</span>
          </span>
          <ArrowRight size={20} className="shrink-0" aria-hidden="true" />
        </Link>
      ))}
    </div>
  )
}

export function AwardLetterCards() {
  const { member } = useDashboardMember()
  const canCreateLetters = canCreateAwardLetters(member)
  const banners = canCreateLetters ? letterBanners : letterBanners.slice(2)
  return (
    <section className="mx-auto max-w-4xl py-1 text-[#171412]" aria-label="Letters and certificates">
      <p className="text-sm leading-6 text-[#625449] sm:text-base">
        {canCreateLetters ? 'Create letters on Top100 letterhead or download your certificates.' : 'Download your Top100 award and Project100 service certificates.'}
      </p>
      <div className="mt-4 grid gap-3 sm:gap-4">
        {banners.map(banner => {
          const { title, href, surface, artwork, description, action } = banner
          const isCertificate = href === awardCertificateDownloadPath
          const ActionIcon = isCertificate ? Eye : ArrowRight
          const Title = isCertificate ? 'span' : 'h2'
          const Description = isCertificate ? 'span' : 'p'
          const cardClass = `group relative isolate grid min-h-[172px] min-w-0 grid-cols-[minmax(0,1fr)_minmax(76px,30%)] items-center overflow-hidden rounded-[24px] px-4 py-5 text-left sm:min-h-[205px] sm:grid-cols-[minmax(0,1fr)_minmax(130px,33%)] sm:px-8 sm:py-6 ${surface} ${focus}`
          const cardContent = (
            <>
              <span className="relative z-10 min-w-0">
                <Title className="block text-lg font-bold leading-tight tracking-tight sm:text-[1.65rem]">{title}</Title>
                <Description className="mt-2 block max-w-md text-sm leading-5 sm:text-base sm:leading-6">{description}</Description>
                <span className="mt-4 inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold leading-tight text-[#171412] sm:gap-2 sm:px-4 sm:text-sm">
                  {action}
                  <ActionIcon size={15} className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </span>
              <span className="pointer-events-none absolute inset-y-1 right-0 w-[29%] sm:inset-y-0 sm:right-3 sm:w-[34%]" aria-hidden="true">
                <Image src={artwork} alt="" fill sizes="(max-width: 639px) 29vw, 305px" className="object-contain motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.04]" />
              </span>
            </>
          )
          return isCertificate ? (
            <CertificateDialog key={href} href={href} title={title}>
              <button type="button" className={cardClass} aria-label={`${action} · ${title}`}>{cardContent}</button>
            </CertificateDialog>
          ) : (
            <Link key={href} href={href} prefetch={href === project100Path ? true : undefined} className={cardClass}>
              {cardContent}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
