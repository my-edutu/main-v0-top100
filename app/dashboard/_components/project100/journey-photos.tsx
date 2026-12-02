import { useProject100Locale } from "./language";
import Link from 'next/link'
import Image from '@/components/safe-image'
import type { ImpactUpdate } from '@/lib/project100/impact/types'
import { UpdateComposer } from './update-composer'
import './journey-photos.css'

export function Project100JourneyPhotos({ groupId, groupPath, photos, reload }: {
  groupId: string
  groupPath: string
  photos: ImpactUpdate[]
  reload: () => Promise<void>
}) {
  const { t, date } = useProject100Locale();
  return (
    <>
      <section className="p100-photo-upload" aria-label={t("Upload a journey photo")}>
        <p className="p100-muted">{t("Photos you share here are visible to your Project100 group.")}</p>
        <UpdateComposer groupId={groupId} photoOnly onSaved={reload} />
      </section>
      <section className="p100-journey-section p100-photos-library" aria-labelledby="p100-my-photos">
        <div className="p100-journey-title">
          <h2 id="p100-my-photos">{t("Your photos")}</h2>
          <Link className="p100-back" href={`${groupPath}/updates`}>{t("View impact history")}</Link>
        </div>
        {photos.length ? (
          <ul className="p100-photo-gallery">
            {photos.map(photo => (
              <li key={photo.id}>
                {photo.image_url ? <Image src={photo.image_url} alt="" width={460} height={320} unoptimized />
                  : <p className="p100-photo-unavailable p100-muted">{t("Photo temporarily unavailable.")}</p>}
                <p className="p100-photo-caption">{photo.caption}</p>
                <time dateTime={photo.created_at} className="p100-fine">{date(photo.created_at)}</time>
              </li>
            ))}
          </ul>
        ) : <p className="p100-muted">{t("Photos you upload will appear here.")}</p>}
      </section>
    </>
  )
}
