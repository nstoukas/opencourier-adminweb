import type { TFunction } from 'i18next'

// Row 255: a pay policy's name in words. The co-op names its policies itself; the three built in names
// (FULL_COMPENSATION, HALF_COMPENSATION, NO_COMPENSATION) have words in both languages, as the rider app shows them,
// and any other name written as a code ("STORM_RULE") reads "Storm rule". A name typed as words stays as typed.
export function payoutPolicyName(t: TFunction, name: string): string {
  // Only a code (capitals, digits and underscores) is turned into words.
  const fallback = /^[A-Z0-9_]+$/.test(name)
    ? name.charAt(0) + name.slice(1).toLowerCase().replace(/_/g, ' ')
    : name
  // defaultValue is what i18next returns when there is no such key.
  return t(`settings.policyNames.${name}`, { defaultValue: fallback })
}
