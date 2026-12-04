'use client'

import { useId, useState } from 'react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, CheckCircle, AlertCircle, Mail } from 'lucide-react'
import LegalConsent from '@/app/components/LegalConsent'

export function shouldShowNewsletterConsent(email: string) {
  return email.trim().length > 0
}

export default function NewsletterForm({ compact = false }: { compact?: boolean }) {
  const consentId = useId()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email || !email.includes('@')) {
      setStatus('error')
      setMessage('Please enter a valid email address')
      return
    }

    setStatus('loading')
    setMessage('')

    try {
      const response = await fetch('/api/brevo/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })

      const data = await response.json()

      if (response.ok) {
        setStatus('success')
        setMessage(data.message || 'You’re subscribed to the newsletter.')
        setEmail('')
        // Reset to idle after 5 seconds
        setTimeout(() => {
          setStatus('idle')
          setMessage('')
        }, 5000)
      } else {
        setStatus('error')
        setMessage(data.error || 'Something went wrong. Please try again.')
      }
    } catch (error) {
      console.error('Newsletter subscription error:', error)
      setStatus('error')
      setMessage('Network error. Please check your connection.')
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className={compact ? "flex gap-2" : "flex flex-col gap-3 sm:flex-row"}>
          <div className="relative min-w-0 flex-1">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400" aria-hidden="true" />
            <Input
              type="email"
              placeholder="Enter your email"
              aria-label="Email address"
              aria-invalid={status === 'error'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status === 'loading' || status === 'success'}
              className={cn(
                "w-full bg-white pl-12 pr-3 text-base focus-visible:ring-2 focus-visible:ring-orange-500",
                compact ? "h-11" : "rounded-2xl border-0 py-6 pr-4 shadow-sm shadow-black/5 focus-visible:ring-offset-0",
              )}
            />
          </div>
          <Button
            type="submit"
            disabled={status === 'loading' || status === 'success'}
            className={cn(
              "bg-gradient-to-r from-orange-500 to-amber-500 text-sm font-bold hover:brightness-105 disabled:opacity-70",
              compact ? "h-11 shrink-0 px-4 text-stone-950" : "rounded-2xl px-8 py-6 uppercase tracking-wider text-white shadow-lg shadow-orange-200 hover:from-orange-600 hover:to-amber-600 hover:scale-105 active:scale-95",
            )}
          >
            {status === 'loading' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Subscribing...
              </>
            ) : status === 'success' ? (
              <>
                <CheckCircle className="h-4 w-4 mr-2" />
                Subscribed!
              </>
            ) : (
              'Subscribe'
            )}
          </Button>
        </div>

        {shouldShowNewsletterConsent(email) ? (
          <div className="animate-in fade-in slide-in-from-top-1 duration-200">
            <LegalConsent
              id={consentId}
              extra="I consent to receiving the newsletter until I unsubscribe."
            />
          </div>
        ) : null}
      </form>

      {/* Status Message */}
      {message && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-2 text-sm font-medium animate-in fade-in slide-in-from-top-2 ${status === 'success' ? 'text-emerald-600' : 'text-rose-500'
          }`}
        >
          {status === 'success' ? (
            <CheckCircle className="h-4 w-4" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
          )}
          {message}
        </div>
      )}
    </div>
  )
}
