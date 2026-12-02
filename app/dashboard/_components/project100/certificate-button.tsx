'use client'

import { documentHref, type RecordKey } from '@/lib/project100/impact/records'
import { CertificateDialog } from '../certificate-dialog'
import { useProject100Locale } from './language'

export function Project100CertificateButton({ id, className }: Pick<RecordKey, 'id'> & { className: string }) {
  const { language, t } = useProject100Locale()

  return (
    <CertificateDialog href={documentHref('certificate', 'candidate', id)} title={t('Project100 Certificate of Service')} lang={language} t={t}>
      <button type="button" className={className}>{t('View certificate')}</button>
    </CertificateDialog>
  )
}
