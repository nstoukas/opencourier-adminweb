// Spec 0108 (AC-5, AC-6, AC-23): the restaurants' list and one restaurant's page, drawn for a dispatcher and for an admin.
// The real pages, store and RTK Query; only the server, the router, the map and the frame are faked.
import { askedFor, showAs } from '../../test-utils/asRole'
import { pass, resetListPages, router, server } from '../../test-utils/listPages'
import { fireEvent, screen } from '@testing-library/react'
import PartnersRoute from '../../pages/partners'
import PartnerRoute from '../../pages/partners/[partnerId]'

// Leaflet needs a real window size, so the map is a stand in.
jest.mock('next/dynamic', () => () => () => null)

const ASK_ADMIN = 'Its login was erased when it asked for it. Ask an admin to enable it.'
const createdAt = new Date('2026-03-15T10:00:00Z')
const BASE = {
  id: 'partner-1',
  name: 'Nosh',
  phoneNumber: '+302421012345',
  logo: null,
  pickupAddress: null,
  personalErasedAt: null,
  createdAt,
  updatedAt: createdAt,
}
const disabled = { disabledAt: new Date('2026-12-20T10:00:00Z'), disabledReason: 'Closed for works', busyExtraMinutes: 0 }
// What the server sends each role: a dispatcher's answer holds no login, key or webhook field, and says loginErased itself.
const forDispatcher = (more: object = {}) => ({ ...BASE, loginErased: false, availability: null, ...more })
const forAdmin = (more: object = {}) => ({
  ...BASE,
  userId: 'user-9',
  email: 'nosh@volos.test',
  webhookUrl: 'https://nosh.example/hook',
  hasApiKey: false,
  availability: null,
  ...more,
})

beforeEach(() => {
  resetListPages()
  server.answers['deliveries.getDeliveries'] = () => ({ data: [], pagination: { totalItems: 0, totalPages: 0 } })
  server.answers['partners.getPartnerAvailabilityChanges'] = () => []
})
afterEach(() => jest.useRealTimers())

async function showRestaurant(role: 'ADMIN' | 'DISPATCHER', partner: object) {
  router.pathname = '/partners/[partnerId]'
  router.query = { partnerId: 'partner-1' }
  server.answers['partners.getPartner'] = () => partner
  const shown = await showAs(role, PartnerRoute)
  await pass()
  return shown
}

const ALLOWED = [
  'deliveries.getDeliveries',
  'partners.getPartner',
  'partners.getPartnerAvailabilityChanges',
]

describe("a restaurant's page for a dispatcher (AC-6, AC-23)", () => {
  it('has no sign in email, updates address, Edit or Set New Password', async () => {
    await showRestaurant('DISPATCHER', forAdmin())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nosh')
    expect(screen.queryByText('nosh@volos.test')).toBeNull()
    expect(screen.queryByText('https://nosh.example/hook')).toBeNull()
    expect(screen.queryByRole('link', { name: /edit/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /password/i })).toBeNull()
    for (const name of [/api key/i, /own system/i, /^customers/i, /wait/i]) {
      expect(screen.queryByRole('heading', { name })).toBeNull()
    }
    expect(screen.queryByRole('link', { name: /charge|bill/i })).toBeNull()
  })

  it('asks for no customers, wait record, unbilled line or webhook messages, also after the polls', async () => {
    await showRestaurant('DISPATCHER', forDispatcher())
    await pass(61_000)
    expect(askedFor()).toEqual(ALLOWED)
  })

  it('an admin keeps them all, and their data is asked for', async () => {
    await showRestaurant('ADMIN', forAdmin())
    expect(screen.getByText('nosh@volos.test')).toBeInTheDocument()
    expect(screen.getByText('https://nosh.example/hook')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /edit/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /set new password/i })).toBeInTheDocument()
    expect(askedFor()).toEqual(
      expect.arrayContaining([
        ...ALLOWED,
        'partnerCharges.month',
        'partners.getPartnerWaitRecord',
        'partners.getPartnerWebhookMessages',
      ]),
    )
    expect(askedFor().some((call) => /customer/i.test(call))).toBe(true)
  })

  it('leaves Message usable when the answer says nothing about a login', async () => {
    await showRestaurant('DISPATCHER', forDispatcher())
    const message = screen.getByRole('button', { name: /message/i })
    expect(message).not.toBeDisabled()
    expect(message).not.toHaveAttribute('aria-disabled', 'true')
  })
})

describe('Disable and Enable for a dispatcher (AC-5)', () => {
  it('a dispatcher can disable a restaurant that is open', async () => {
    await showRestaurant('DISPATCHER', forDispatcher())
    expect(screen.getByRole('button', { name: 'Disable' })).toBeInTheDocument()
  })

  it('a disabled restaurant with a login is enabled without any email', async () => {
    await showRestaurant('DISPATCHER', forDispatcher({ availability: disabled }))
    server.answers['partners.enablePartner'] = () => forDispatcher()
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }))
    await pass()
    expect(server.asked('partners.enablePartner')).toEqual([[{ id: 'partner-1', email: undefined }]])
  })

  it('with an erased login there is "ask an admin" and no Enable button', async () => {
    await showRestaurant('DISPATCHER', forDispatcher({ availability: disabled, loginErased: true }))
    expect(screen.getByText(ASK_ADMIN)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('when the page was older than the erase, the refusal says ask an admin and opens no email dialog', async () => {
    await showRestaurant('DISPATCHER', forDispatcher({ availability: disabled }))
    server.answers['partners.enablePartner'] = () => {
      throw { statusCode: 409, code: 'RESTAURANT_NEEDS_EMAIL', message: 'needs email' }
    }
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }))
    await pass()
    expect(screen.getAllByText(ASK_ADMIN).length).toBeGreaterThan(0)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByLabelText('New sign-in email')).toBeNull()
  })

  it('an admin in the same case is asked for the new email', async () => {
    await showRestaurant('ADMIN', forAdmin({ availability: disabled }))
    server.answers['partners.enablePartner'] = () => {
      throw { statusCode: 409, code: 'RESTAURANT_NEEDS_EMAIL', message: 'needs email' }
    }
    fireEvent.click(screen.getByRole('button', { name: 'Enable' }))
    await pass()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('New sign-in email')).toBeInTheDocument()
  })
})

describe("the restaurants' list (AC-6, AC-23)", () => {
  beforeEach(() => {
    router.pathname = '/partners'
    server.answers['partners.getPartners'] = () => ({
      data: [forAdmin()],
      pagination: { totalItems: 1, page: 1, perPage: 10, totalPages: 1 },
    })
  })

  it('has no Add, no email column, and a search that does not offer email, for a dispatcher', async () => {
    await showAs('DISPATCHER', PartnersRoute)
    expect(screen.getByText('Nosh')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /add restaurant/i })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: /email/i })).toBeNull()
    expect(screen.queryByText('nosh@volos.test')).toBeNull()
    expect(screen.getByPlaceholderText('Name or street')).toBeInTheDocument()
  })

  it('keeps all three for an admin', async () => {
    await showAs('ADMIN', PartnersRoute)
    expect(screen.getByRole('link', { name: /add restaurant/i })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Name, street or email')).toBeInTheDocument()
  })
})
