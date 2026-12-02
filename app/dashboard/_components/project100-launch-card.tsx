'use client'

import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'

import Image from '@/components/safe-image'
import { project100CommunityLandmark, project100CommunityName } from '@/lib/project100/impact/community-brand'
import { project100Path } from '@/lib/project100/impact/navigation'
import { useDashboardMember } from '../_providers/dashboard-member'
import { useProject100Locale } from './project100/language'
import { useProject100Welcome } from './project100/welcome-state'

export function Project100LaunchCard() {
  const { member } = useDashboardMember()
  const { language, t } = useProject100Locale()
  const { completed, community } = useProject100Welcome(member.status === 'approved')
  const showLaunch = !community && completed === false && !member.project100Language
  const landmark = community && project100CommunityLandmark(community)
  const art = landmark?.key ?? (showLaunch ? 'launch' : 'school')
  const href = community ? `${project100Path}/groups/${community.id}`
    : completed ? `${project100Path}/groups` : project100Path
  const title = community ? t(project100CommunityName(community))
    : t(showLaunch ? 'Project100 Scholarship has been launched' : 'Project100 Scholarship')
  const action = t(community ? 'Go to my community' : completed ? 'Choose my community' : 'Explore Project100')

  return (
    <section className="hub-project100-promo" data-art={art} data-landmark={Boolean(landmark)} lang={language}>
      <Link href={href} prefetch className="hub-project100-promo-link">
        <span className="hub-project100-promo-art">
          <Image
            key={art}
            src={landmark?.src ?? (showLaunch ? '/project100/outreach/17-delta.webp' : '/project100/illustrations/school.svg')}
            alt=""
            fill
            sizes={art === 'school' ? '200px' : '(min-width: 1280px) 1000px, (min-width: 1024px) 78vw, 100vw'}
            fetchPriority={art === 'school' ? 'auto' : 'high'}
          />
        </span>
        <div className="hub-project100-promo-copy">
          {community && <span className="hub-project100-promo-label">{t('Project100 Scholarship')}</span>}
          <h2>{title}</h2>
          <span className="hub-project100-promo-action">
            {action} <ArrowUpRight size={16} aria-hidden="true" />
          </span>
        </div>
      </Link>
      {landmark && (
        <small className="hub-project100-promo-credit">
          <a href={landmark.source} aria-label={t('Photo by {author}', { author: landmark.author })}>{landmark.author}</a>
          <span aria-hidden="true"> · </span>
          <a href={landmark.licenseUrl}>{landmark.license}</a>
        </small>
      )}
    </section>
  )
}
