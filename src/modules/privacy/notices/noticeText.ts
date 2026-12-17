import type { PrivacyNoticeAudience, PrivacyNoticeMarkerAdminDto } from '@/backend-admin-sdk'

// Spec 0078 (AC-21 to AC-23): the three notices, in the order the Privacy page lists them, and the name each has in
// its address, on this site and on the backend's public pages.
export const NOTICE_AUDIENCES: PrivacyNoticeAudience[] = ['RIDER', 'RESTAURANT', 'CUSTOMER']
export const NOTICE_PATHS: Record<PrivacyNoticeAudience, string> = {
  RIDER: 'riders',
  RESTAURANT: 'restaurants',
  CUSTOMER: 'customers',
}

// The audience a page address names, or null for one that names none.
export function audienceOfPath(path: string): PrivacyNoticeAudience | null {
  return NOTICE_AUDIENCES.find((audience) => NOTICE_PATHS[audience] === path) ?? null
}

// The backend's public page of a notice in one language. The backend's address is the one the admin SDK talks to.
export function publicNoticeUrl(audience: PrivacyNoticeAudience, language: 'el' | 'en'): string {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? '').replace('/v1', '').replace(/\/$/, '')
  return `${base}/privacy/${NOTICE_PATHS[audience]}?lang=${language}`
}

// Matches {{anything}} without braces inside; group 1 is what stands between the braces. The backend's own pattern
// (notice-markers.ts), so the preview fills exactly what readers will see filled.
const MARKER_PATTERN = /\{\{([^{}]*)\}\}/g

// The text as a reader will see it: each marker with a value replaced by it, any other left as written, as the
// backend does.
export function fillNoticeMarkers(
  text: string,
  markers: PrivacyNoticeMarkerAdminDto[],
  language: 'el' | 'en',
): string {
  return text.replace(MARKER_PATTERN, (whole, name: string) => {
    const marker = markers.find((candidate) => candidate.name === name)
    return (marker && marker[language]) || whole
  })
}

// What approval would refuse, found here first so the admin sees it while writing: markers that do not exist, and
// markers whose setting is empty. The backend checks again and has the last word.
export function markerProblems(
  texts: string[],
  markers: PrivacyNoticeMarkerAdminDto[],
): { unknown: string[]; empty: string[] } {
  const names = new Set(texts.flatMap((text) => Array.from(text.matchAll(MARKER_PATTERN), (match) => match[1] ?? '')))
  const unknown: string[] = []
  const empty: string[] = []
  names.forEach((name) => {
    const marker = markers.find((candidate) => candidate.name === name)
    if (!marker) unknown.push(name)
    else if (marker.en === '') empty.push(name)
  })
  return { unknown, empty }
}
