'use client'

import { Award, Download, ExternalLink, Share2 } from 'lucide-react'
import { useEffect, useState, type ReactElement } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

type CertificateDialogProps = {
  href: string
  title: string
  children: ReactElement
  lang?: string
  t?: (message: string) => string
}

const english = (message: string) => message
const prepareError = 'Your certificate could not be prepared. Please try again.'
const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-[12px] px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2'
const secondaryClass = `${actionClass} border border-neutral-300 bg-white hover:bg-neutral-100`

export function CertificateDialog({ href, title, children, lang = 'en', t = english }: CertificateDialogProps) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent lang={lang} closeLabel={t('Close')} className="z-[9992] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] overflow-y-auto rounded-[24px] border-neutral-200 bg-white p-5 text-neutral-900 sm:rounded-[24px] sm:p-6" overlayClassName="z-[9991] bg-[rgba(23,20,18,0.58)]">
        <div className="grid gap-2 pr-10">
          <span className="grid size-11 place-items-center rounded-[12px] bg-amber-100 text-amber-800">
            <Award size={22} aria-hidden="true" />
          </span>
          <DialogTitle className="text-xl leading-tight">{title}</DialogTitle>
          <DialogDescription className="leading-relaxed text-neutral-600">
            {t('Open, download or share your certificate as a PDF.')}
          </DialogDescription>
        </div>
        {open && <CertificateActions key={href} href={href} t={t} />}
      </DialogContent>
    </Dialog>
  )
}

function CertificateActions({ href, t }: { href: string; t: NonNullable<CertificateDialogProps['t']> }) {
  const [attempt, setAttempt] = useState(0)
  const [pdf, setPdf] = useState<{ file: File; url: string } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined

    async function prepare() {
      const response = await fetch(href, { signal: controller.signal, cache: 'no-store' })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        if (!controller.signal.aborted) {
          setLoadError(typeof body?.message === 'string' && body.message ? body.message : prepareError)
        }
        return
      }
      const blob = await response.blob()
      if (blob.type !== 'application/pdf' || !blob.size) throw new Error()
      if (controller.signal.aborted) return
      const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/i)?.[1] ?? 'certificate.pdf'
      const file = new File([blob], filename, { type: 'application/pdf' })
      url = URL.createObjectURL(file)
      setPdf({ file, url })
    }

    void prepare().catch(() => {
      if (!controller.signal.aborted) setLoadError(prepareError)
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [href, attempt])

  async function share() {
    if (!pdf) return
    setFeedback('')
    const data = { files: [pdf.file] }
    try {
      if (navigator.share && navigator.canShare?.(data)) {
        // The file is already loaded so sharing runs within the tap's user activation.
        await navigator.share(data)
        return
      }
      setFeedback('Download the PDF, then attach it in the app you want to share it with.')
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setFeedback('Sharing could not open. You can still download the PDF.')
      }
    }
  }

  if (loadError) {
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="text-sm text-red-800">{t(loadError)}</p>
        <button type="button" className={secondaryClass} onClick={() => {
          setLoadError('')
          setAttempt(value => value + 1)
        }}>{t('Try again')}</button>
      </div>
    )
  }

  if (!pdf) return <p role="status" className="text-sm text-neutral-600">{t('Preparing your certificate…')}</p>

  return (
    <div className="grid gap-3 border-t border-neutral-200 pt-4">
      <div className="grid grid-cols-2 gap-2">
        <a href={pdf.url} download={pdf.file.name} className={`${actionClass} bg-[#FFDF45] text-neutral-900 hover:bg-[#FFE66C]`}
          onClick={() => setFeedback('Check your browser’s downloads for the PDF.')}>
          <Download size={17} className="shrink-0" aria-hidden="true" /> {t('Download PDF')}
        </a>
        <button type="button" className={secondaryClass} onClick={() => void share()}>
          <Share2 size={17} className="shrink-0" aria-hidden="true" /> {t('Share PDF')}
        </button>
      </div>
      <a href={pdf.url} target="_blank" rel="noopener noreferrer" className={`${actionClass} -ml-3 w-fit underline underline-offset-4 hover:bg-neutral-100`}>
        {t('Open PDF')} <ExternalLink size={15} aria-hidden="true" />
      </a>
      <p className="text-sm leading-relaxed text-neutral-600">{t('On iPhone, tap Share PDF and choose Save to Files to keep a copy.')}</p>
      <div role="status" className="text-sm text-neutral-700 empty:hidden">{feedback && t(feedback)}</div>
    </div>
  )
}
