import { EnumCountryCodeAdmin } from '@/backend-admin-sdk'

// Row 264: the pickup address's country list, Greece first (the co-op works in Greece), then the rest by
// name in the reader's language: "Ελλάδα", "Αυστραλία", … rather than "GR (Gr)" with the US on top.
// Intl.DisplayNames is the browser's own list of country names; a code it does not know shows as the code.
export function countryOptions(language: string): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([language], { type: 'region' })
  const all = Object.values(EnumCountryCodeAdmin).map((code) => ({ code, name: names.of(code) ?? code }))
  const greece = all.filter((option) => option.code === 'GR')
  const rest = all.filter((option) => option.code !== 'GR').sort((a, b) => a.name.localeCompare(b.name, language))
  return [...greece, ...rest]
}
