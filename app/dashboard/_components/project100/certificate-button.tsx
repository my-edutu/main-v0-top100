'use client'

import { documentHref, type RecordKey } from '@/lib/project100/impact/records'
import { CertificateDialog } from '../certificate-dialog'
import { useProject100Locale } from './language'

export function Project100CertificateButton({ source, id, className }: RecordKey & { className: string }) {
  const { language, t } = useProject100Locale()
  const title = source === 'candidate' ? 'Project100 Certificate of Service' : 'Project100 contribution certificate'

  return (
    <CertificateDialog href={documentHref('certificate', source, id)} title={t(title)} lang={language} t={t}>
      <button type="button" className={className}>{t('View certificate')}</button>
    </CertificateDialog>
  )
}
