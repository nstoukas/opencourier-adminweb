import {
  EnumCountryCodeAdmin,
  PickupAddressAdminInput,
  PartnerCreateAdminInput,
  PartnerUpdateAdminInput,
} from '../backend-admin-sdk/src/models'
import { buildPickupFormattedAddress } from './partnerPickupAddress'
import { keyMessage, type ShownMessage } from '@/i18n/shownMessage'
import { compactPhone } from './phone'

export type PickupAddressFormValues = {
  street: string
  houseNumber: string
  city: string
  state: string
  zipCode: string
  countryCode: string
  latitude: string
  longitude: string
}

export type PartnerCreateFormValues = {
  name: string
  phoneNumber?: string
  // Spec 0023: the usual prep time as typed (whole minutes, 0 to 90).
  usualPrepMinutes?: string
  email: string
  password: string
  pickupAddress?: PickupAddressFormValues
}

export type PartnerUpdateFormValues = {
  name?: string
  phoneNumber?: string | null
  logo?: string | null
  webhookUrl?: string | null
  usualPrepMinutes?: string
  pickupAddress?: PickupAddressFormValues
}

// Each error is a translation key with its values (src/i18n/shownMessage.ts), not words: the form
// dialog keeps them in state and translates them when it draws them, in the reader's language.
export type BuildResult<T> = { ok: true; value: T } | { ok: false; errors: ShownMessage[] }

const VALID_COUNTRY_CODES: string[] = Object.values(EnumCountryCodeAdmin)

// Spec 0023 (AC-9): the usual prep time a representative may set. The key of the backend's own
// sentence ("The usual prep time is a whole number of minutes from 0 to 90."), in the server's texts,
// so the form and a refusal from the server read the same in both languages.
export const USUAL_PREP_MINUTES_KEY = 'server.error.USUAL_PREP_MINUTES'

// The usual prep time as typed, as a number, or null when it is not a whole number from 0 to 90.
export function parseUsualPrepMinutes(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const minutes = Number(trimmed)
  return minutes >= 0 && minutes <= 90 ? minutes : null
}

// Validates and transforms pickup address form fields into a backend-ready PickupAddressAdminInput object.
export function buildPickupAddressInput(
  v?: PickupAddressFormValues,
): BuildResult<PickupAddressAdminInput | undefined> {
  if (!v) {
    return { ok: true, value: undefined }
  }

  const street = v.street.trim()
  const houseNumber = v.houseNumber.trim()
  const city = v.city.trim()
  const state = v.state.trim()
  const zipCode = v.zipCode.trim()
  const countryCode = v.countryCode.trim().toUpperCase()
  const rawLat = v.latitude.trim()
  const rawLng = v.longitude.trim()

  // The Country dropdown always holds a value (it defaults to GR), so a country code on its
  // own never means the admin is adding an address — judge emptiness on the other fields.
  const isEmpty = !street && !houseNumber && !city && !state && !zipCode && !rawLat && !rawLng

  if (isEmpty) {
    return { ok: true, value: undefined }
  }

  const errors: ShownMessage[] = []

  if (!street) {
    errors.push(keyMessage('partners.validation.streetRequired'))
  }
  if (!city) {
    errors.push(keyMessage('partners.validation.cityRequired'))
  }
  if (!countryCode) {
    errors.push(keyMessage('partners.validation.countryRequired'))
  } else if (!VALID_COUNTRY_CODES.includes(countryCode)) {
    errors.push(
      keyMessage('partners.validation.countryInvalid', { code: countryCode, allowed: VALID_COUNTRY_CODES.join(', ') }),
    )
  }

  let latNum: number | undefined
  if (!rawLat) {
    errors.push(keyMessage('partners.validation.latitudeRequired'))
  } else {
    latNum = Number(rawLat)
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      errors.push(keyMessage('partners.validation.latitudeInvalid', { value: rawLat }))
    }
  }

  let lngNum: number | undefined
  if (!rawLng) {
    errors.push(keyMessage('partners.validation.longitudeRequired'))
  } else {
    lngNum = Number(rawLng)
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      errors.push(keyMessage('partners.validation.longitudeInvalid', { value: rawLng }))
    }
  }

  // The two `=== undefined` tests are how TypeScript learns what the branches above already
  // guarantee: every path that leaves a coordinate unset also pushes an error. Without them
  // it cannot narrow latNum/lngNum to `number` for the returned value below.
  if (errors.length > 0 || latNum === undefined || lngNum === undefined) {
    return { ok: false, errors }
  }

  const formattedAddress = buildPickupFormattedAddress({
    street,
    houseNumber: houseNumber || undefined,
    city,
    state: state || undefined,
    zipCode: zipCode || undefined,
    countryCode,
  })

  return {
    ok: true,
    value: {
      street,
      houseNumber: houseNumber || undefined,
      city,
      state: state || undefined,
      zipCode: zipCode || undefined,
      countryCode: countryCode as EnumCountryCodeAdmin,
      latitude: latNum,
      longitude: lngNum,
      formattedAddress: formattedAddress || undefined,
    },
  }
}

// Validates restaurant creation form input before submitting to the admin API.
export function buildPartnerCreateInput(v: PartnerCreateFormValues): BuildResult<PartnerCreateAdminInput> {
  const errors: ShownMessage[] = []

  const name = v.name.trim()
  if (!name) {
    errors.push(keyMessage('partners.validation.restaurantNameRequired'))
  }

  const email = v.email.trim()
  if (!email || !email.includes('@')) {
    errors.push(keyMessage('partners.validation.emailInvalid'))
  }

  const password = v.password
  if (!password || password.length < 8) {
    errors.push(keyMessage('partners.validation.passwordTooShort'))
  }

  let pickupAddress: PickupAddressAdminInput | undefined
  if (v.pickupAddress) {
    const addressRes = buildPickupAddressInput(v.pickupAddress)
    if (!addressRes.ok) {
      errors.push(...addressRes.errors)
    } else {
      pickupAddress = addressRes.value
    }
  }

  // Not sent at all, the backend's default (15) applies. A box the admin emptied is refused, as on edit.
  let usualPrepMinutes: number | undefined
  if (v.usualPrepMinutes !== undefined) {
    const parsed = parseUsualPrepMinutes(v.usualPrepMinutes)
    if (parsed === null) errors.push(keyMessage(USUAL_PREP_MINUTES_KEY))
    else usualPrepMinutes = parsed
  }

  // Row 264: saved without spaces, dashes or brackets; refused when it is not a phone number.
  const phoneNumber = compactPhone(v.phoneNumber ?? '')
  if (phoneNumber === null) errors.push(keyMessage('partners.validation.phoneInvalid'))

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    value: {
      name,
      email,
      password,
      phoneNumber: phoneNumber || undefined,
      pickupAddress,
      ...(usualPrepMinutes !== undefined && { usualPrepMinutes }),
    },
  }
}

// Validates restaurant update form input before submitting to the admin API.
export function buildPartnerUpdateInput(v: PartnerUpdateFormValues): BuildResult<PartnerUpdateAdminInput> {
  const errors: ShownMessage[] = []
  const result: PartnerUpdateAdminInput = {}

  if (v.name !== undefined) {
    const trimmedName = v.name.trim()
    if (!trimmedName) {
      errors.push(keyMessage('partners.validation.restaurantNameEmpty'))
    } else {
      result.name = trimmedName
    }
  }

  if (v.phoneNumber !== undefined) {
    // Row 264: an empty box clears the phone; anything else is saved compact, or refused.
    const phoneNumber = compactPhone(v.phoneNumber ?? '')
    if (phoneNumber === null) errors.push(keyMessage('partners.validation.phoneInvalid'))
    else result.phoneNumber = phoneNumber || null
  }

  if (v.logo !== undefined) {
    result.logo = v.logo === null || !v.logo.trim() ? null : v.logo.trim()
  }

  if (v.webhookUrl !== undefined) {
    result.webhookUrl = v.webhookUrl === null || !v.webhookUrl.trim() ? null : v.webhookUrl.trim()
  }

  // Spec 0023 (AC-9): an emptied box is refused, never saved as 0.
  if (v.usualPrepMinutes !== undefined) {
    const parsed = parseUsualPrepMinutes(v.usualPrepMinutes)
    if (parsed === null) errors.push(keyMessage(USUAL_PREP_MINUTES_KEY))
    else result.usualPrepMinutes = parsed
  }

  if (v.pickupAddress !== undefined) {
    const addressRes = buildPickupAddressInput(v.pickupAddress)
    if (!addressRes.ok) {
      errors.push(...addressRes.errors)
    } else {
      result.pickupAddress = addressRes.value
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    value: result,
  }
}
