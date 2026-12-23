import type { AddressPartsAdminDto, AddressSearchResultAdminDto } from '@/backend-admin-sdk'

// The rules for a found address. `typedHouseNumber`, `townOf` and the way two results count as the same are the ones of
// request-web's `src/modules/manual-request/utils/address.ts` (spec 0071): a change to one belongs in the other.

// A letter after a number, Greek or Latin ("12Α", "12a").
const LETTER = '[A-Za-z\\u0370-\\u03FF\\u1F00-\\u1FFF]'
// One number: 1 to 4 digits and at most one letter.
const ONE = `\\d{1,4}${LETTER}?`
// A Greek postcode written with its space ("382 21"), taken out before looking for a number.
const POSTCODE = /(^|[\s,])\d{3}\s\d{2}(?=[\s,.;]|$)/gu
// A number that stands alone, or a range ("20-22"), optionally after "αρ." or "Νο". "28ης" is a street's name, not one.
const NUMBER = new RegExp(`(^|[\\s,])((?:(?:αρ|no|νο)\\.?\\s*)?)(${ONE}(?:\\s*[-–/]\\s*${ONE})?)(?=[\\s,.;]|$)`, 'giu')
const ANY_LETTER = new RegExp(LETTER, 'u')

// The house number in what the admin typed, or null: the first that follows a word. One at the very start belongs to the
// street's name ("25 Μαρτίου").
export function typedHouseNumber(text: string): string | null {
  const cleaned = text.replace(POSTCODE, '$1 ')
  for (const match of Array.from(cleaned.matchAll(NUMBER))) {
    const before = cleaned.slice(0, (match.index ?? 0) + (match[1]?.length ?? 0))
    const prefixed = (match[2] ?? '').length > 0
    if (match[3] && (prefixed || ANY_LETTER.test(before))) return match[3]
  }
  return null
}

function townOf(a: AddressPartsAdminDto): string {
  return (
    a.city?.trim() ||
    a.town?.trim() ||
    a.village?.trim() ||
    a.suburb?.trim() ||
    a.neighbourhood?.trim() ||
    a.city_district?.trim() ||
    ''
  )
}

// A result as two lines: the street over the town and postcode, or the whole line when it has no street.
export function resultRows(result: AddressSearchResultAdminDto): { street: string; place: string } {
  const a = result.address
  const road = a.road?.trim() ?? ''
  if (!road) return { street: result.display_name.trim(), place: '' }
  return {
    street: [road, a.house_number?.trim()].filter(Boolean).join(' '),
    place: [townOf(a), a.postcode?.trim()].filter(Boolean).join(' '),
  }
}

// Lower case, no accents, single spaces: how two results are compared.
const folded = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,\s]+/g, ' ')
    .trim()

const MAX_RESULTS = 5

// Each place once, in the service's order, at most five: it gives the same street several times.
export function distinctResults(results: AddressSearchResultAdminDto[]): AddressSearchResultAdminDto[] {
  const seen = new Set<string>()
  return results
    .filter((result) => {
      const { street, place } = resultRows(result)
      const key = folded(`${street} ${place}`)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MAX_RESULTS)
}

// What choosing a result puts in the form. Not the region: the service gives the decentralised administration
// ("Αποκεντρωμένη Διοίκηση …"), which is no part of a Greek address and would fill the line riders read.
// `numberFromTyping`: the map has no number there, so the typed one was kept.
export type PickedAddress = {
  street: string
  houseNumber: string
  city: string
  zipCode: string
  // Two capital letters, or '' when the service gave none.
  countryCode: string
  latitude: number
  longitude: number
  numberFromTyping: boolean
}

// Null when the service gave a place with no usable point.
export function pickedAddress(result: AddressSearchResultAdminDto, typed: string): PickedAddress | null {
  const latitude = parseFloat(result.lat)
  const longitude = parseFloat(result.lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  const a = result.address
  const street = a.road?.trim() ?? ''
  const found = a.house_number?.trim() ?? ''
  const kept = !found && street ? typedHouseNumber(typed) : null
  return {
    street,
    houseNumber: found || kept || '',
    city: townOf(a),
    zipCode: a.postcode?.trim() ?? '',
    countryCode: a.country_code?.trim().toUpperCase() ?? '',
    latitude,
    longitude,
    numberFromTyping: kept !== null,
  }
}
