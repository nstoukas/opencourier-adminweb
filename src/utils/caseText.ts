import type { TFunction } from 'i18next'

// Spec 0078 (AC-7): what stands where someone's own words were in a case (a complaint, a request, a report, an SOS):
// the words, or "(text erased)" once the co-op's period has passed, or null when there were none.
// `textErasedAt` is undefined when the server is older than this field; then everything reads as before.
export function caseText(
  text: string | null,
  textErasedAt: Date | string | null | undefined,
  t: TFunction,
): string | null {
  return textErasedAt ? t('common.textErased') : text
}
