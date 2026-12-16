import type { TFunction } from 'i18next'
import type { CourierAdminDto } from '@/backend-admin-sdk'

// How a rider takes offers, in words (spec 0012). NONE reads "Not set". A setting added on the
// server later has no words here yet, so it shows as sent rather than as "undefined".
// `t` comes from the component (useTranslation), so the words follow the reader's language.
export function deliverySettingLabel(value: CourierAdminDto['deliverySetting'], t: TFunction): string {
  // defaultValue is what i18next returns when the language files have no key for this value.
  return t(`couriers.deliverySetting.${value}`, { defaultValue: value })
}

// "March 2026": moved to src/utils so the restaurants pages share it (spec 0024); kept here too,
// so the couriers pages and their tests read it where they always did. The couriers pages now show
// the month through useFormat().monthYear, in the reader's language.
export { memberSince } from '@/utils/memberSince'

// What the server leaves of a former rider's name once their record period is over (spec 0078, AC-11): always this Greek
// name, in both languages, so every screen that prints a name keeps working. A copy of FORMER_RIDER_NAME in the
// backend's src/domains/privacy/former-people.ts.
const FORMER_RIDER_NAME = 'Πρώην διανομέας'

// Whether a rider who left has had their personal data erased. The server sends no date for it, so the fixed name says
// so, and only on a deactivated rider.
export function isErasedRider(courier: Pick<CourierAdminDto, 'firstName' | 'lastName' | 'deactivatedAt'>): boolean {
  return !!courier.deactivatedAt && courier.firstName === FORMER_RIDER_NAME && !courier.lastName
}

// The rider's full name, or "Courier" when both parts are empty.
export function courierName(courier: Pick<CourierAdminDto, 'firstName' | 'lastName'>, t: TFunction): string {
  return `${courier.firstName} ${courier.lastName}`.trim() || t('couriers.fallbackName')
}
