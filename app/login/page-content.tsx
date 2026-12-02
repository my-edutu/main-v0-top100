'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Shield, Clock, AlertTriangle, Loader2 } from 'lucide-react';
import Image from '@/components/safe-image'
import { cn } from '@/lib/utils'
import { TurnstileCaptcha, verifyCaptcha } from '@/components/ui/turnstile'
import { Role, isAdminRole } from '@/lib/types/roles'
import { friendlySignInError, normalizeRole, profileCheckFeedback } from '@/lib/auth-utils'
import { sanitizeDashboardRedirect } from '@/lib/dashboard/redirect'
import { attemptLocalDashboardLogin } from '@/lib/dev-dashboard/login'
import { AuthHelpDialog } from '@/components/auth/auth-help-dialog'
import { DEV_DASHBOARD_EMAIL } from '@/lib/dev-dashboard/auth'

const securityMessages = {
  inactivity: { icon: <Clock />, message: 'You have been logged out due to inactivity. Please sign in again to continue.' },
  expired: { icon: <Shield />, message: 'Your session has expired. Please sign in again for security.' },
  security: { icon: <AlertTriangle />, message: 'For your security, please sign in again to access this page.' },
}

export default function SignInContent({ stats }: { stats: React.ReactNode }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaKey, setCaptchaKey] = useState(0)
  const isLocalDemo = process.env.NODE_ENV === 'development' && email.trim().toLowerCase() === DEV_DASHBOARD_EMAIL
  const needsVerification = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) && !captchaToken && !isLocalDemo
  const searchParams = useSearchParams()
  // No default here — when no explicit destination is requested, the redirect
  // is decided by role after sign-in (admin -> /admin, member -> /dashboard).
  const requestedPath = searchParams.get('from') || searchParams.get('redirect') || ''
  const redirectTo = sanitizeDashboardRedirect(requestedPath, '')
  const reason = searchParams.get('reason')
  const passwordWasReset = searchParams.get('passwordReset') === 'success' || searchParams.get('reset') === 'success'

  const securityMessage = reason === 'inactivity' || reason === 'expired' || reason === 'security'
    ? securityMessages[reason]
    : null

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword)
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || needsVerification) return
    setError('')
    setIsLoading(true)
    let navigating = false

    try {
      if (isLocalDemo) {
        const demo = await attemptLocalDashboardLogin(
          (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(12_000) }),
          { email, password }, redirectTo,
        )
        if (!demo.handled || 'error' in demo) {
          setError(demo.handled ? demo.error : 'Local demo unavailable. Please try again.')
          return
        }
        window.location.assign(demo.redirectTo)
        navigating = true
        return
      }

      if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
        const valid = await verifyCaptcha(captchaToken, 'login')
        // A verification attempt consumes the token even if the password is rejected.
        setCaptchaToken('')
        setCaptchaKey(key => key + 1)
        if (!valid) {
          setError('We couldn’t verify this attempt. Complete the new check and sign in again.')
          return
        }
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError || !data.session) {
        setError(friendlySignInError(signInError))
        return
      }

      // The server checks the new session cookie and resolves the role independently.
      const response = await fetch('/api/auth/check-profile', {
        method: 'POST',
        signal: AbortSignal.timeout(20_000),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(profileCheckFeedback(response.status, result))
        if ([401, 403, 404].includes(response.status)) await supabase.auth.signOut({ scope: 'local' })
        return
      }

      const role = normalizeRole(result?.profile?.role)
      if (!role || role === Role.GUEST) {
        setError('Access denied. This account does not have Top100 Awardee privileges.')
        await supabase.auth.signOut({ scope: 'local' })
        return
      }
      let destination = redirectTo
      if (!destination || destination === '/') destination = isAdminRole(role) ? '/admin' : '/dashboard'
      else if (destination.startsWith('/admin') && !isAdminRole(role)) destination = '/dashboard'
      window.location.assign(destination)
      navigating = true
    } catch {
      setError('We couldn’t finish signing you in. Check your connection and try again.')
    } finally {
      if (!navigating) setIsLoading(false)
    }
  }

  return (
    <main className="min-h-dvh bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel — desktop only. The site enforces a light theme globally
          (see html.light rules in globals.css), so this stays a warm light
          surface rather than a dark slab that the cascade would flatten. */}
      <aside className="relative hidden overflow-hidden border-r border-zinc-100 p-14 lg:flex lg:flex-col lg:justify-between">
        {/* Single warm light source, upper left */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(110% 80% at 4% 2%, rgba(249,115,22,0.20) 0%, rgba(251,146,60,0.08) 40%, rgba(255,255,255,0) 72%), linear-gradient(180deg, #fffaf5 0%, #fdfdfd 100%)',
          }}
        />
        {/* Grain, to keep the surface from reading as flat vector */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.5] mix-blend-multiply"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='0.05'/%3E%3C/svg%3E\")",
          }}
        />

        <Link href="/" className="relative w-fit transition-opacity hover:opacity-70">
          <Image
            src="/Top100 Africa Future leaders Logo .png"
            alt="Top100 Africa Future Leaders — back to home"
            width={160}
            height={160}
            className="h-11 w-auto object-contain"
            priority
          />
        </Link>

        <p className="relative max-w-[15ch] text-balance text-5xl font-semibold leading-[1.05] tracking-tight text-zinc-950 xl:text-6xl">
          The network behind Africa&apos;s next generation of leaders.
        </p>

        {stats}
      </aside>

      {/* Form panel */}
      <div className="flex min-h-dvh flex-col px-6 py-8 sm:px-10 lg:min-h-0 lg:px-16">
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">Sign in</h1>
            <p className="mt-2 text-sm text-zinc-500">
              Use the email linked to your Top100 profile.
            </p>
          </div>

          <form onSubmit={handleSignIn} className="mt-8 space-y-5">
            {process.env.NODE_ENV === 'development' && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
                <p className="font-semibold">Local dashboard demo</p>
                <p className="mt-1 font-mono text-xs leading-relaxed">
                  demo@top100.local<br />
                  Top100Demo!2026
                </p>
              </div>
            )}

            {securityMessage && (
              <div
                className="flex items-start gap-3 rounded-xl border border-amber-200/70 bg-amber-50 px-4 py-3 text-sm text-amber-800 animate-in slide-in-from-top-2"
              >
                <span className="mt-0.5 flex-shrink-0 [&>svg]:h-4 [&>svg]:w-4">{securityMessage.icon}</span>
                <span className="leading-snug">{securityMessage.message}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200/70 bg-rose-50 px-4 py-3 text-sm leading-snug text-rose-700"
              >
                {error}
              </div>
            )}

            {passwordWasReset && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-snug text-emerald-800"
              >
                Password updated. Sign in with your new password.
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium text-zinc-700">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="h-11 rounded-xl border-zinc-200 bg-white px-3.5 text-sm transition-colors placeholder:text-zinc-400 focus-visible:border-orange-500 focus-visible:ring-2 focus-visible:ring-orange-500/20"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="password" className="text-sm font-medium text-zinc-700">
                    Password
                  </Label>
                  <Link
                    href="/auth/forgot-password"
                    className="rounded text-xs font-semibold text-orange-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-700 focus-visible:ring-offset-2"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    className={cn(
                      'h-11 rounded-xl border-zinc-200 bg-white px-3.5 pr-11 transition-colors placeholder:text-sm placeholder:tracking-normal placeholder:text-zinc-400 focus-visible:border-orange-500 focus-visible:ring-2 focus-visible:ring-orange-500/20',
                      showPassword ? 'text-sm' : 'text-2xl tracking-[0.16em]'
                    )}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 h-8 w-8 -translate-y-1/2 rounded-lg p-0 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600"
                    onClick={togglePasswordVisibility}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </div>

            <div className="empty:hidden">
              <TurnstileCaptcha
                key={captchaKey}
                action="login"
                onVerify={setCaptchaToken}
                onError={() => setCaptchaToken('')}
                onExpire={() => setCaptchaToken('')}
              />
            </div>

            {/* globals.css forces `text-white` to dark slate under html.light,
                so the label colour is set explicitly here. orange-700 keeps the
                brand accent while clearing WCAG AA against white text. */}
            <Button
              type="submit"
              className="h-11 w-full rounded-xl bg-orange-700 text-sm font-semibold text-[#fff] shadow-sm shadow-orange-700/20 transition-all hover:bg-orange-800 active:scale-[0.99] disabled:opacity-60"
              disabled={isLoading || needsVerification}
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in…
                </span>
              ) : (
                'Sign in'
              )}
            </Button>
          </form>

          <p className="mt-8 text-sm text-zinc-500">
            Don&apos;t have an account?{' '}
            <Link
              href="/signup"
              className="font-medium text-orange-600 underline-offset-4 transition-colors hover:text-orange-700 hover:underline"
            >
              Sign up
            </Link>
          </p>
          <div className="mt-4">
            <AuthHelpDialog />
          </div>
        </div>
      </div>
    </main>
  )
}
