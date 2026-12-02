import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadTurnstile } from '@/lib/auth/turnstile-script'

const script = () => ({
  src: '', async: false, onload: null as (() => void) | null,
  onerror: null as (() => void) | null, remove: vi.fn(),
})
let scripts: ReturnType<typeof script>[]

beforeEach(() => {
  vi.useFakeTimers()
  scripts = []
  vi.stubGlobal('window', { setTimeout })
  vi.stubGlobal('document', {
    createElement: script,
    head: { appendChild: (element: ReturnType<typeof script>) => scripts.push(element) },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each(['network failure', 'timeout'])('can download the SDK again after a %s', async reason => {
  const first = loadTurnstile()
  expect(loadTurnstile()).toBe(first)
  expect(scripts).toHaveLength(1)
  if (reason === 'timeout') vi.advanceTimersByTime(20_000)
  else scripts[0].onerror?.()
  await expect(first).rejects.toThrow()
  expect(scripts[0].remove).toHaveBeenCalledOnce()

  const second = loadTurnstile()
  expect(scripts).toHaveLength(2)
  const sdk = { render: vi.fn() }
  Object.assign(window, { turnstile: sdk })
  scripts[1].onload?.()
  await expect(second).resolves.toBe(sdk)
  await expect(loadTurnstile()).resolves.toBe(sdk)
  expect(scripts).toHaveLength(2)
})
