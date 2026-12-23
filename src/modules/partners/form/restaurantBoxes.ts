import type { TFunction } from 'i18next'
import { USUAL_PREP_MINUTES_KEY, parseUsualPrepMinutes, type PickupAddressFormValues } from '@/utils/partnerFormInput'
import { compactPhone } from '@/utils/phone'
import { isValidEmail } from '@/modules/couriers/courierAccountRules'

// Everything the two pages can hold, as typed. Add shows no logo or webhook, Edit no email or password.
export type RestaurantValues = {
  name: string
  phoneNumber: string
  usualPrepMinutes: string
  email: string
  password: string
  logo: string
  webhookUrl: string
  // Its latitude and longitude are '' until the pin has a place.
  pickupAddress: PickupAddressFormValues
}

export const EMPTY_RESTAURANT: RestaurantValues = {
  name: '',
  phoneNumber: '',
  // Spec 0023: a new restaurant starts at 15 minutes, the backend's default.
  usualPrepMinutes: '15',
  email: '',
  password: '',
  logo: '',
  webhookUrl: '',
  pickupAddress: {
    street: '',
    houseNumber: '',
    city: '',
    state: '',
    zipCode: '',
    countryCode: 'GR',
    latitude: '',
    longitude: '',
  },
}

// Each part that can be wrong, in the order they stand on the page, with its id there.
export const RESTAURANT_BOXES = {
  name: 'restaurant-name',
  phoneNumber: 'restaurant-phone',
  usualPrepMinutes: 'restaurant-prep',
  email: 'restaurant-email',
  password: 'restaurant-password',
  pin: 'restaurant-pin',
  street: 'restaurant-street',
  city: 'restaurant-city',
} as const
export type RestaurantBox = keyof typeof RESTAURANT_BOXES
// `Partial<Record<…>>`: a message for some of the boxes, none for the others.
export type RestaurantProblems = Partial<Record<RestaurantBox, string>>

// Whether any part of the address or the pin is there. The country does not count: it always has a value.
export function hasAddress(address: PickupAddressFormValues): boolean {
  return Object.entries(address).some(([part, value]) => part !== 'countryCode' && value.trim() !== '')
}

// What is wrong, in words, by box (AC-4, AC-13). The rules are the ones `buildPartnerCreateInput` checks.
export function restaurantProblems(values: RestaurantValues, isNew: boolean, t: TFunction): RestaurantProblems {
  const problems: RestaurantProblems = {}
  if (!values.name.trim()) problems.name = t('partners.validation.restaurantNameRequired')
  if (compactPhone(values.phoneNumber) === null) problems.phoneNumber = t('partners.validation.phoneInvalid')
  if (parseUsualPrepMinutes(values.usualPrepMinutes) === null) problems.usualPrepMinutes = t(USUAL_PREP_MINUTES_KEY)
  if (isNew) {
    if (!isValidEmail(values.email)) problems.email = t('partners.validation.emailInvalid')
    if (values.password.length < 8) problems.password = t('partners.validation.passwordTooShort')
  }
  const address = values.pickupAddress
  if (hasAddress(address)) {
    if (!address.latitude) problems.pin = t('partners.validation.pinRequired')
    if (!address.street.trim()) problems.street = t('partners.validation.streetRequired')
    if (!address.city.trim()) problems.city = t('partners.validation.cityRequired')
  }
  return problems
}

// Whether two addresses differ in any part, the pin included.
export function addressChanged(a: PickupAddressFormValues, b: PickupAddressFormValues): boolean {
  return (Object.keys(a) as (keyof PickupAddressFormValues)[]).some((part) => a[part] !== b[part])
}
