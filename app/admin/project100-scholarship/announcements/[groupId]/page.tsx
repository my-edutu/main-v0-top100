import { notFound } from 'next/navigation'
import PageHeader from '@/app/admin/components/PageHeader'
import { Project100AnnouncementComposer } from '@/app/dashboard/_components/project100/community-announcement'
import { announcementGroup } from '@/lib/project100/impact/announcements'
import '@/app/dashboard/_components/project100/impact.css'
import '@/app/dashboard/_components/project100/group-workspace.css'

export default async function Project100AdminAnnouncements({ params }: {
  params: Promise<{ groupId: string }>
}) {
  const { groupId } = await params
  if (!announcementGroup.safeParse(groupId).success) notFound()
  return (
    <div className="p100 p100-admin space-y-5">
      <PageHeader title="Community announcements" backHref={`/admin/project100-scholarship/communities/${groupId}`} backLabel="Back to community" />
      <Project100AnnouncementComposer key={groupId} groupId={groupId} showGroupName />
    </div>
  )
}
