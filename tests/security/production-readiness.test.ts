import { describe, expect, it } from 'vitest'

import {
  captchaVerificationAllowed,
  evaluateProductionReadiness,
  evaluateProject100Readiness,
  isAwardCheckoutEnabled,
  isMagazineCheckoutEnabled,
} from '@/lib/production-readiness'

const completeCoreEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://supabase.top100afl.com',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'server-secret-key',
  NEXT_PUBLIC_SITE_URL: 'https://www.top100afl.com',
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'turnstile-public-key',
  TURNSTILE_SECRET_KEY: 'turnstile-secret-key',
  BREVO_API_KEY: 'brevo-secret-key',
  BREVO_SENDER_EMAIL: 'hello@top100afl.com',
  ADMIN_NOTIFICATION_EMAIL: 'admin@top100afl.com',
}

describe('production readiness configuration', () => {
  it('checks live Project100 checkout and the selected guest verification transport independently', () => {
    const env = {
      ...completeCoreEnv, PROJECT100_CHECKOUT_ENABLED: 'true', BACHS_API_KEY: 'sk_live_fixture',
      BACHS_API_BASE_URL: 'https://api.bachs.io', BACHS_ORGANIZATION_ID: 'test-org',
      BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io', BACHS_PROJECT100_WEBHOOK_SECRET: 'test-project100',
    }
    expect(evaluateProject100Readiness(env)).toEqual({ ready: true, issues: [] })
    const sandbox = { ...env, BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io', BACHS_API_KEY: 'sk_sandbox_test' }
    expect(evaluateProject100Readiness(sandbox).ready).toBe(false)
    expect(evaluateProject100Readiness({ ...env, AWARD_OUTREACH_SMTP_HOST: 'smtp.example' }).ready).toBe(false)
    expect(evaluateProject100Readiness({ ...env, BACHS_AWARD_WEBHOOK_SECRET: 'test-project100' }).ready).toBe(false)
  })
  it('rejects hosted Supabase after the Contabo migration', () => {
    const result = evaluateProductionReadiness({ ...completeCoreEnv, NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.co' })
    expect(result.ready).toBe(false)
    expect(result.issues.some(issue => issue.key === 'NEXT_PUBLIC_SUPABASE_URL')).toBe(true)
  })
  it('reports every missing core launch setting without exposing values', () => {
    const result = evaluateProductionReadiness({})

    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'NEXT_PUBLIC_SITE_URL',
      'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
      'TURNSTILE_SECRET_KEY',
      'BREVO_SENDER_EMAIL',
      'ADMIN_NOTIFICATION_EMAIL',
      'BREVO_SMTP_LOGIN',
    ])
  })

  it('accepts a complete controlled-launch configuration with awards disabled', () => {
    expect(evaluateProductionReadiness(completeCoreEnv)).toEqual({ ready: true, issues: [] })
  })

  it('requires Bachs when award checkout is explicitly enabled', () => {
    const result = evaluateProductionReadiness({
      ...completeCoreEnv,
      AWARD_CHECKOUT_ENABLED: 'true',
    })

    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'BACHS_API_BASE_URL',
      'BACHS_API_KEY',
      'BACHS_ORGANIZATION_ID',
      'BACHS_CHECKOUT_HOSTS',
      'BACHS_AWARD_WEBHOOK_SECRET',
    ])
    expect(isAwardCheckoutEnabled({ ...completeCoreEnv, AWARD_CHECKOUT_ENABLED: 'true' })).toBe(false)
    expect(
      isAwardCheckoutEnabled({
        ...completeCoreEnv,
        AWARD_CHECKOUT_ENABLED: 'true',
        BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io',
        BACHS_API_KEY: 'sk_sandbox_test-key',
        BACHS_AWARD_WEBHOOK_SECRET: 'award-webhook-secret',
        BACHS_ORGANIZATION_ID: 'org-test',
        BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io',
      }),
    ).toBe(true)
  })

  it('requires the full GIG credential set when live courier pricing is enabled', () => {
    const result = evaluateProductionReadiness({ ...completeCoreEnv, GIG_ENABLED: 'true' })

    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'GIG_API_BASE_URL',
      'GIG_API_USERNAME',
      'GIG_API_PASSWORD',
      'GIG_SENDER_NAME',
      'GIG_SENDER_PHONE',
      'GIG_SENDER_ADDRESS',
      'GIG_SENDER_CITY',
      'GIG_SENDER_LATITUDE',
      'GIG_SENDER_LONGITUDE',
      'GEOAPIFY_API_KEY',
    ])
  })

  it('keeps magazine checkout independently gated and requires its own webhook secret', () => {
    const shared = {
      ...completeCoreEnv,
      BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io',
      BACHS_API_KEY: 'sk_sandbox_test-key',
      BACHS_ORGANIZATION_ID: 'org-test',
      BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io',
    }
    expect(isMagazineCheckoutEnabled({ ...shared, MAGAZINE_CHECKOUT_ENABLED: 'true' })).toBe(false)
    expect(isMagazineCheckoutEnabled({ ...shared, MAGAZINE_CHECKOUT_ENABLED: 'true', BACHS_MAGAZINE_WEBHOOK_SECRET: 'mag-secret' })).toBe(true)
    expect(isAwardCheckoutEnabled({ ...shared, MAGAZINE_CHECKOUT_ENABLED: 'true', BACHS_MAGAZINE_WEBHOOK_SECRET: 'mag-secret' })).toBe(false)
    const result = evaluateProductionReadiness({ ...shared, MAGAZINE_CHECKOUT_ENABLED: 'true' })
    expect(result.issues.map((issue) => issue.key)).toContain('BACHS_MAGAZINE_WEBHOOK_SECRET')
  })

  it('requires magazine checkout configuration when validating the magazine launch scope', () => {
    const result = evaluateProductionReadiness(completeCoreEnv, { requireMagazine: true })
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'MAGAZINE_CHECKOUT_ENABLED',
      'BACHS_API_BASE_URL',
      'BACHS_API_KEY',
      'BACHS_ORGANIZATION_ID',
      'BACHS_CHECKOUT_HOSTS',
      'BACHS_MAGAZINE_WEBHOOK_SECRET',
    ])
  })

  it('accepts an independent magazine-only launch configuration', () => {
    const result = evaluateProductionReadiness({
      ...completeCoreEnv,
      MAGAZINE_CHECKOUT_ENABLED: 'true',
      BACHS_API_BASE_URL: 'https://api.bachs.io',
      BACHS_API_KEY: 'sk_live_test-key',
      BACHS_MAGAZINE_WEBHOOK_SECRET: 'magazine-webhook-secret',
      BACHS_ORGANIZATION_ID: 'org-live',
      BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io',
    }, { requireMagazine: true })
    expect(result).toEqual({ ready: true, issues: [] })
  })

  it('requires the feature flag and Bachs settings for the full award-fee launch scope', () => {
    const result = evaluateProductionReadiness(completeCoreEnv, { requireAwards: true })

    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'AWARD_CHECKOUT_ENABLED',
      'BACHS_API_BASE_URL',
      'BACHS_API_KEY',
      'BACHS_ORGANIZATION_ID',
      'BACHS_CHECKOUT_HOSTS',
      'BACHS_AWARD_WEBHOOK_SECRET',
    ])
  })

  it('accepts the award-fee launch without requiring courier credentials', () => {
    const result = evaluateProductionReadiness(
      {
        ...completeCoreEnv,
        AWARD_CHECKOUT_ENABLED: 'true',
        BACHS_API_BASE_URL: 'https://api.bachs.io',
        BACHS_API_KEY: 'sk_live_test-key',
        BACHS_AWARD_WEBHOOK_SECRET: 'bachs-webhook-secret',
        BACHS_ORGANIZATION_ID: 'org-live',
        BACHS_CHECKOUT_HOSTS: 'checkout.bachs.io',
      },
      { requireAwards: true },
    )

    expect(result).toEqual({ ready: true, issues: [] })
  })

  it('fails CAPTCHA closed in production and permits the unconfigured local developer flow', () => {
    expect(captchaVerificationAllowed({}, 'production')).toBe(false)
    expect(captchaVerificationAllowed({}, 'development')).toBe(true)
    expect(captchaVerificationAllowed({ TURNSTILE_SECRET_KEY: 'secret' }, 'production')).toBe(true)
  })

  it('requires portfolio provider and storage configuration when image generation is enabled', () => {
    const result = evaluateProductionReadiness({
      ...completeCoreEnv,
      PORTFOLIO_IMAGE_GENERATION_ENABLED: 'true',
    }, { requirePortfolioImages: true })
    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'OPENAI_API_KEY',
      'PORTFOLIO_SOURCE_BUCKET',
      'PORTFOLIO_OPTION_BUCKET',
      'PORTFOLIO_COVER_BUCKET',
    ])
  })

  it('requires Cloudflare media and queue settings when R2 is selected', () => {
    const result = evaluateProductionReadiness({
      ...completeCoreEnv,
      MEDIA_STORAGE_PROVIDER: 'r2',
      PORTFOLIO_IMAGE_GENERATION_ENABLED: 'true',
      OPENAI_API_KEY: 'openai',
      PORTFOLIO_SOURCE_BUCKET: 'portfolio-sources',
      PORTFOLIO_OPTION_BUCKET: 'portfolio-options',
      PORTFOLIO_COVER_BUCKET: 'portfolio-covers',
    }, { requirePortfolioImages: true })
    expect(result.ready).toBe(false)
    expect(result.issues.map((issue) => issue.key)).toEqual([
      'CLOUDFLARE_R2_ACCOUNT_ID',
      'CLOUDFLARE_R2_ACCESS_KEY_ID',
      'CLOUDFLARE_R2_SECRET_ACCESS_KEY',
      'CLOUDFLARE_R2_BUCKET',
      'CLOUDFLARE_R2_PRIVATE_BUCKET',
      'CLOUDFLARE_R2_PUBLIC_URL',
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_QUEUE_ID',
      'CLOUDFLARE_API_TOKEN',
      'PORTFOLIO_WORKER_SECRET',
    ])
  })
})
