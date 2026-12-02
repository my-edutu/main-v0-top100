// lib/courier/shipbubble-http.ts
// Server-only transport for the Shipbubble adapter.
//
// Keep this module out of client component import graphs. Shipbubble API keys
// are bearer credentials and must never be sent to a browser bundle.

export type ShipbubbleHttpFailureKind = 'configuration' | 'network' | 'timeout' | 'http' | 'parse'

export type ShipbubbleHttpResult =
  | { ok: true; status: number; data: unknown }
  | {
      ok: false
      status: number | null
      data: unknown
      error: string
      kind: ShipbubbleHttpFailureKind
    }

export type ShipbubbleRequestOptions = {
  /** Extra attempts after the first. Never use a non-zero value for booking. */
  retries?: number
  timeoutMs?: number
  /** Tests and server callers may supply an explicit key without mutating env. */
  apiKey?: string
  baseUrl?: string
}

/** Read a string env var, falling back when unset or empty. */
export function shipbubbleEnv(name: string, fallback: string): string {
  const raw = process.env[name]
  return raw === undefined || raw.trim() === '' ? fallback : raw.trim()
}

/** Read a finite number env var; malformed values use the supplied fallback. */
export function shipbubbleEnvNumber(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Read a boolean-ish env var. */
export function shipbubbleEnvFlag(name: string, fallback: boolean): boolean {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase())
}

/** Join the documented `/v1` base URL and a relative endpoint. */
export function shipbubbleJoinUrl(baseUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

function isAbortError(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name
  return name === 'TimeoutError' || name === 'AbortError'
}

async function sleep(ms: number): Promise<void> {
  if (ms <= 0) return
  await new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Perform one JSON request against Shipbubble.
 *
 * 4xx responses are never retried. Address/rate/tracking callers may opt into
 * bounded retries for transient failures; booking deliberately passes
 * `retries: 0`, because repeating a successful-but-timed-out label request can
 * create a second physical shipment.
 */
export async function shipbubbleRequest(
  path: string,
  init: RequestInit = {},
  options: ShipbubbleRequestOptions = {},
): Promise<ShipbubbleHttpResult> {
  const apiKey = (options.apiKey ?? process.env.SHIPBUBBLE_API_KEY ?? '').trim()
  if (!apiKey) {
    return {
      ok: false,
      status: null,
      data: null,
      error: 'Shipbubble API key is not configured.',
      kind: 'configuration',
    }
  }

  const baseUrl = options.baseUrl ?? shipbubbleEnv('SHIPBUBBLE_API_BASE_URL', 'https://api.shipbubble.com/v1')
  const url = shipbubbleJoinUrl(baseUrl, path)
  const retries = Math.max(0, options.retries ?? shipbubbleEnvNumber('SHIPBUBBLE_RETRIES', 1))
  const timeoutMs = Math.max(1, options.timeoutMs ?? shipbubbleEnvNumber('SHIPBUBBLE_TIMEOUT_MS', 12_000))
  const retryBaseMs = Math.max(0, shipbubbleEnvNumber('SHIPBUBBLE_RETRY_BASE_MS', 300))

  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  if (!headers.has('Content-Type') && init.body !== undefined) headers.set('Content-Type', 'application/json')
  headers.set('Authorization', `Bearer ${apiKey}`)

  let last: ShipbubbleHttpResult = {
    ok: false,
    status: null,
    data: null,
    error: 'Shipbubble request was never attempted.',
    kind: 'network',
  }

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) await sleep(retryBaseMs * 2 ** (attempt - 1))

    try {
      const response = await fetch(url, {
        ...init,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      })
      const text = await response.text().catch(() => '')

      let data: unknown = null
      let parseFailed = false
      if (text.trim() !== '') {
        try {
          data = JSON.parse(text)
        } catch {
          parseFailed = true
          data = text
        }
      }

      if (response.ok) {
        if (parseFailed) {
          return {
            ok: false,
            status: response.status,
            data,
            error: 'Shipbubble returned a non-JSON body.',
            kind: 'parse',
          }
        }
        return { ok: true, status: response.status, data }
      }

      last = {
        ok: false,
        status: response.status,
        data,
        error: `Shipbubble responded with HTTP ${response.status}.`,
        kind: 'http',
      }
      // 4xx means the request or account configuration needs correction.
      if (response.status < 500) return last
    } catch (error) {
      last = isAbortError(error)
        ? {
            ok: false,
            status: null,
            data: null,
            error: `Shipbubble request timed out after ${timeoutMs}ms.`,
            kind: 'timeout',
          }
        : {
            ok: false,
            status: null,
            data: null,
            error: `Could not reach Shipbubble: ${(error as Error)?.message ?? 'unknown network error'}`,
            kind: 'network',
          }
    }
  }

  return last
}
