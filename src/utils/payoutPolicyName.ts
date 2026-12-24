import type { TFunction } from 'i18next'
import type { PayoutPolicyName } from '@/backend-admin-sdk'
import type { Language } from '@/i18n/language'

// Row 255: a pay policy's name in words. Row 390: the co-op names each policy in Greek and in English, and the names are
// saved by the policy's code. A policy with no saved name yet: the three built in ones (FULL_COMPENSATION,
// HALF_COMPENSATION, NO_COMPENSATION) have words in both languages, and any other code reads as English words.
export function payoutPolicyName(
  t: TFunction,
  code: string,
  names?: Record<string, PayoutPolicyName>,
  language: Language = 'el',
): string {
  const saved = names?.[code]?.[language]
  if (saved) return saved
  // defaultValue is what i18next returns when there is no such key.
  return t(`settings.policyNames.${code}`, { defaultValue: codeInWords(code) })
}

// "STORM_RULE" is "Storm rule". Only a code (capitals, digits and underscores) is turned into words; anything else stays.
export function codeInWords(code: string): string {
  return /^[A-Z0-9_]+$/.test(code) ? code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ') : code
}
