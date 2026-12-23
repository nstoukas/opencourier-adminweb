import { createElement, type ReactElement } from 'react'
import { render } from '@testing-library/react'
import {
  BoxCard,
  FairnessCard,
  InstanceCard,
  MatchingCard,
  OffersCard,
  PricingCard,
  PrivacyCard,
  PublicPagesCard,
  RestaurantDelaysCard,
  ReviewRequestsCard,
  RiderPayCard,
  ServiceAreaCard,
  ShiftsCard,
  TimeWorkedCard,
  TwoOrdersCard,
  type CardProps,
} from './cards/SettingsCards'
import { RemovalReasonsCard } from './cards/RemovalReasonsCard'
import { FIRST_SECTION, SECTIONS, sectionInHash, sectionOf } from './settingSections'
import { EMPTY_FORM, SETTINGS, type SettingKey } from './settingsDiff'
import { createI18n } from '@/i18n/createI18n'

jest.mock('../../api/removalRequestApi', () => ({
  useGetRemovalReasonsQuery: () => ({ data: [] }),
  useCreateRemovalReasonMutation: () => [jest.fn(), {}],
  useUpdateRemovalReasonMutation: () => [jest.fn(), {}],
  useRemoveRemovalReasonMutation: () => [jest.fn(), {}],
}))

const t = createI18n('en').t

// The spec's order: today's, unchanged (AC-1).
const ORDER = [
  'pricing',
  'matching',
  'box',
  'fairness',
  'offers',
  'two-orders',
  'rider-pay',
  'removal-reasons',
  'restaurant-delays',
  'shifts',
  'time-worked',
  'review-requests',
  'service-area',
  'instance',
  'privacy',
  'public-pages',
  'change-history',
]

const cardProps: CardProps = {
  form: { ...EMPTY_FORM },
  set: jest.fn(),
  options: { courierMatcherType: ['NEAREST_COURIER', 'FAIRNESS'] },
  loaded: true,
  saved: null,
}

// Every card that holds a setting, each drawn on its own.
const cards: (() => ReactElement)[] = [
  () => createElement(PricingCard, cardProps),
  () => createElement(MatchingCard, cardProps),
  () => createElement(BoxCard, cardProps),
  () => createElement(FairnessCard, cardProps),
  () => createElement(OffersCard, cardProps),
  () => createElement(TwoOrdersCard, cardProps),
  () => createElement(RiderPayCard, { ...cardProps, policyEditor: null, payoutPolicies: {} }),
  () => createElement(RemovalReasonsCard, cardProps),
  () => createElement(RestaurantDelaysCard, cardProps),
  () => createElement(ShiftsCard, cardProps),
  () => createElement(TimeWorkedCard, cardProps),
  () => createElement(ReviewRequestsCard, cardProps),
  () => createElement(ServiceAreaCard, { map: createElement('div', { id: 'region' }) }),
  () => createElement(InstanceCard, { ...cardProps, linkLocked: false }),
  () => createElement(PrivacyCard, cardProps),
  () => createElement(PublicPagesCard, { onEdit: jest.fn() }),
]

// The control of one setting inside a section: the same ids the save bar's link lands on.
function controlsIn(section: Element, key: SettingKey): number {
  if (key === 'courierMatcherType') return section.querySelector('[role=radio]') ? 1 : 0
  if (key === 'name') return section.querySelectorAll('#instanceName').length
  const own = section.querySelectorAll(`#${key}`).length
  return own || section.querySelectorAll(`#${key}-add`).length
}

describe('settingSections (spec 0102, AC-1 and AC-17)', () => {
  it('AC-1: lists the 17 sections once each, in the spec order, with Pricing first', () => {
    expect(SECTIONS.map((section) => section.id)).toEqual(ORDER)
    expect(new Set(SECTIONS.map((section) => section.id)).size).toBe(17)
    expect(new Set(SECTIONS.map((section) => section.titleKey)).size).toBe(17)
    expect(FIRST_SECTION).toBe('pricing')
    for (const section of SECTIONS) expect(t(section.titleKey)).not.toBe(section.titleKey)
  })

  it('AC-17: every setting of the save bar has a section, and no other key does', () => {
    expect(Object.keys(sectionOf).sort()).toEqual(SETTINGS.map((setting) => setting.key).sort())
  })

  it('AC-17: each setting stands in the section sectionOf names, and only there', () => {
    const found = new Map<SettingKey, string[]>()
    for (const card of cards) {
      const view = render(card())
      for (const section of Array.from(view.container.querySelectorAll('[data-section]'))) {
        const id = section.getAttribute('data-section') as string
        for (const { key } of SETTINGS) {
          const count = controlsIn(section, key)
          if (count) found.set(key, [...(found.get(key) ?? []), ...Array<string>(count).fill(id)])
        }
      }
      view.unmount()
    }
    const drawn = Object.fromEntries(SETTINGS.map(({ key }) => [key, found.get(key) ?? []]))
    const named = Object.fromEntries(SETTINGS.map(({ key }) => [key, [sectionOf[key]]]))
    expect(drawn).toEqual(named)
  })

  it('AC-1: an address names its section', () => {
    for (const id of ORDER) expect(sectionInHash(`#${id}`)).toBe(id)
  })

  it('AC-1: an unknown name, an empty one or a bare # counts as none', () => {
    for (const hash of ['', '#', '#main', '#Pricing', 'pricing', '#pricing/x']) {
      expect(sectionInHash(hash)).toBeUndefined()
    }
  })
})
