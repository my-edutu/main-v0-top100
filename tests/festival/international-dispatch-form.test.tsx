import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import type { FestivalDispatch, FestivalResponse } from '@/lib/festival/interest'

const fixture = vi.hoisted(() => ({
  response: null as FestivalResponse | null,
  stateIndex: 0,
  setters: [] as ReturnType<typeof vi.fn>[],
  request: vi.fn(),
  navigate: vi.fn(),
}))
vi.mock('react', async original => ({
  ...await original<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = fixture.stateIndex++
    const setValue = vi.fn()
    fixture.setters[index] = setValue
    return [index === 0 ? fixture.response : index === 2 ? false : initial, setValue]
  },
  useEffect: vi.fn(),
  useRef: (initial: unknown) => ({ current: initial }),
}))
vi.mock('@/app/dashboard/_providers/dashboard-member', () => ({
  useDashboardMember: () => ({ member: { id: 'member-1', name: 'Amina Kamau', status: 'approved' } }),
}))
vi.mock('@/lib/festival/client', () => ({ festivalRequest: fixture.request }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: fixture.navigate }) }))

import { FestivalResponseForm } from '@/app/dashboard/festival/festival-response-form'

const dispatch: FestivalDispatch = {
  recipient: 'Amina Kamau', phone: '+254712345678', country: 'Kenya',
  city: 'Nairobi', region: 'Nairobi County', address: '10 Example Street', postalCode: '',
}
const savedResponse: FestivalResponse = {
  attending: null, awardee: null, guest: null, pickup: 'dispatch', dispatch,
}

type Form = ReactElement<{ children?: unknown; onSubmit: (event: {
  preventDefault: () => void; currentTarget: unknown; nativeEvent: { submitter: null }
}) => Promise<void> }>
function findForm(node: unknown): Form | undefined {
  if (!node || typeof node !== 'object') return
  const element = node as Form
  if (element.type === 'form') return element
  for (const child of [element.props?.children].flat(2)) {
    const form = findForm(child)
    if (form) return form
  }
}

beforeEach(() => {
  fixture.response = null
  fixture.stateIndex = 0
  fixture.setters = []
  fixture.request.mockReset()
  fixture.navigate.mockReset()
})

it('collects the address and recipient contact before submitting the quote request', async () => {
  const form = FestivalResponseForm({ mode: 'international', initialCountry: 'Kenya' })
  expect(renderToStaticMarkup(form)).toContain('Request shipping quote')
  fixture.request.mockResolvedValue({ response: savedResponse })
  vi.stubGlobal('FormData', class {
    get(key: keyof FestivalDispatch) { return dispatch[key] }
  })
  try {
    await findForm(form)!.props.onSubmit({ preventDefault() {}, currentTarget: {}, nativeEvent: { submitter: null } })
  } finally {
    vi.unstubAllGlobals()
  }
  expect(fixture.request).toHaveBeenCalledWith('/api/member/festival-rsvp', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ internationalDispatch: dispatch }),
  }))
  expect(fixture.setters[0]).toHaveBeenCalledWith(savedResponse)
})

it('opens the saved delivery price after DHL returns an online quote', async () => {
  const form = FestivalResponseForm({ mode: 'international', initialCountry: 'Kenya', dhlOnline: true })
  expect(renderToStaticMarkup(form)).toContain('Get DHL quote')
  fixture.request.mockResolvedValue({ deliveryId: 'dhl-quote' })
  vi.stubGlobal('FormData', class {
    get(key: keyof FestivalDispatch) { return dispatch[key] }
  })
  try {
    await findForm(form)!.props.onSubmit({ preventDefault() {}, currentTarget: {}, nativeEvent: { submitter: null } })
  } finally {
    vi.unstubAllGlobals()
  }
  expect(fixture.request).toHaveBeenCalledWith('/api/member/award/delivery/dhl', expect.objectContaining({
    method: 'POST', body: JSON.stringify(dispatch),
  }))
  expect(fixture.navigate).toHaveBeenCalledWith('/dashboard/me/award/delivery')
})

it('shows the pending screen from the saved request on return', () => {
  fixture.response = savedResponse
  const html = renderToStaticMarkup(FestivalResponseForm({ mode: 'international' }))
  expect(html).toContain('International quote pending')
  expect(html).toContain(dispatch.address)
  expect(html).toContain('Edit delivery details')
  expect(html).not.toContain('<form')
})

it('keeps the recipient but leaves the address blank when switching from Nigerian delivery', () => {
  fixture.response = { ...savedResponse, dispatch: { ...dispatch, country: 'Nigeria', city: 'Lagos' } }
  const html = renderToStaticMarkup(FestivalResponseForm({ mode: 'international', initialCountry: 'Kenya' }))
  expect(html).toContain('value="Kenya" selected')
  expect(html).toContain(dispatch.recipient)
  expect(html).not.toContain(dispatch.address)
})
