'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { festivalRequest } from '@/lib/festival/client'
import { canAttendFestival } from '@/lib/festival/config'
import type { FestivalResponse } from '@/lib/festival/interest'
import {
  IWO_DISPATCH_ADDRESS_LIMIT, IWO_DISPATCH_DESTINATION, IWO_DISPATCH_POSTAL_CODE_LIMIT,
  IWO_DISPATCH_TYPE, iwoDispatchSchema,
} from '@/lib/festival/iwo-dispatch'
import { useDashboardMember } from '../_providers/dashboard-member'

const endpoint = '/api/member/festival-rsvp'
const backClass = 'inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-orange-800 underline underline-offset-4'
const fieldClass = 'block space-y-1.5 text-sm font-medium text-stone-800'

export function IwoDispatchRequest({ address, postalCode, onBack }: {
  address?: string
  postalCode?: string
  onBack?: () => void
}) {
  const { member } = useDashboardMember()
  const eligible = canAttendFestival(member.status)
  const [response, setResponse] = useState<FestivalResponse | null>()
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => { heading.current?.focus() }, [])

  useEffect(() => {
    if (!eligible) return
    const controller = new AbortController()
    festivalRequest<{ response: FestivalResponse | null }>(endpoint, { signal: controller.signal })
      .then(({ response }) => { if (!controller.signal.aborted) setResponse(response) })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Your dispatch request could not be loaded.')
      })
    return () => controller.abort()
  }, [eligible, member.id, retry])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const values = new FormData(event.currentTarget)
    const parsed = iwoDispatchSchema.safeParse({
      ...IWO_DISPATCH_DESTINATION,
      recipient: values.get('recipient'), phone: values.get('phone'),
      address: values.get('address'), postalCode: values.get('postalCode'),
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your delivery details.')
      return
    }
    busy.current = true
    setSaving(true)
    setError('')
    try {
      const saved = await festivalRequest<{ response: FestivalResponse }>(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iwoDispatch: parsed.data }),
      })
      setResponse(saved.response)
      setEditing(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your dispatch request could not be saved.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const previous = response?.dispatch
  const saved = previous?.requestType === IWO_DISPATCH_TYPE ? previous : null
  const previousIwoAddress = previous?.city === IWO_DISPATCH_DESTINATION.city && previous.region === IWO_DISPATCH_DESTINATION.region ? previous : null
  const backIcon = <ArrowLeft size={16} aria-hidden="true" />

  return (
    <section className="max-w-xl space-y-5" aria-labelledby="iwo-dispatch-title">
      {onBack ? <button type="button" className={backClass} onClick={onBack}>{backIcon} Back to delivery quotes</button>
        : <Link href="/dashboard/me/delivery" className={backClass}>{backIcon} Back to delivery quotes</Link>}
      <div className="space-y-2">
        <h1 ref={heading} tabIndex={-1} id="iwo-dispatch-title" className="text-2xl font-semibold tracking-tight text-stone-950">Doorstep delivery to Iwo</h1>
        <p className="text-sm leading-6 text-stone-700">Top100 will ask GIG Osogbo to confirm delivery to your address and send you the price before you pay.</p>
      </div>
      {!eligible ? <p className="text-sm text-stone-700">Approved Top100 awardees can submit a dispatch request.</p>
        : response === undefined ? (error ? <div className="space-y-2">
          <p role="alert" className="text-sm text-rose-800">{error}</p>
          <Button type="button" variant="outline" onClick={() => { setError(''); setRetry(value => value + 1) }}>Try again</Button>
        </div> : <p role="status" className="text-sm text-stone-600">Loading your delivery request…</p>)
        : saved && !editing ? (
          <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <h2 role="status" className="text-base font-semibold">Request received · awaiting quote</h2>
            <address className="break-words text-sm leading-6 not-italic text-stone-700">
              <span className="block font-medium">{saved.recipient}</span>
              <span className="block">{saved.phone}</span>
              {[saved.address, saved.city, saved.region, saved.postalCode, saved.country].filter(Boolean).join(', ')}
            </address>
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>Edit delivery details</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
            <fieldset disabled={saving} className="min-w-0 space-y-4">
              <p className="text-sm font-medium text-stone-800">Iwo, Osun, Nigeria</p>
              <label className={fieldClass}>Recipient name
                <Input className="min-h-11" name="recipient" autoComplete="shipping name" required maxLength={150} defaultValue={previous?.recipient ?? response?.awardee?.name ?? member.name} />
              </label>
              <label className={fieldClass}>Phone with country code
                <Input className="min-h-11" name="phone" type="tel" autoComplete="shipping tel" required placeholder="+2348031234567" defaultValue={previous?.phone ?? response?.awardee?.phone} />
              </label>
              <label className={fieldClass}>Street address and landmark
                <Textarea name="address" autoComplete="shipping street-address" required minLength={4} maxLength={IWO_DISPATCH_ADDRESS_LIMIT} rows={3} defaultValue={saved?.address ?? (address || previousIwoAddress?.address)} />
              </label>
              <label className={fieldClass}>Postal code (optional)
                <Input className="min-h-11" name="postalCode" autoComplete="shipping postal-code" maxLength={IWO_DISPATCH_POSTAL_CODE_LIMIT} defaultValue={saved?.postalCode ?? (postalCode || previousIwoAddress?.postalCode)} />
              </label>
            </fieldset>
            {previous && !saved && <p className="text-sm text-stone-600">Submitting this will replace your saved dispatch request.</p>}
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            <Button type="submit" disabled={saving} className="min-h-11 w-full bg-[#ffdf45] text-stone-950 hover:bg-[#ffd62b] sm:w-auto">
              {saving ? 'Saving…' : saved ? 'Save delivery details' : 'Request doorstep delivery'}
            </Button>
          </form>
        )}
    </section>
  )
}
