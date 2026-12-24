import { shortId } from './shortId'

// An id as the backend makes them (a cuid: "c", then 24 lowercase letters and digits). Nobody types one. The same rule
// as request-web's restaurantReferenceOf (row 241).
const MACHINE_ID = /^c[a-z0-9]{24}$/

/** The restaurant's own number for the order, or null when it has none: a quote id the system stored there is not shown. */
export function shownReference(reference: string | null | undefined): string | null {
  const text = (reference ?? '').trim()
  if (!text || MACHINE_ID.test(text)) return null
  // "typed#quoteId", the reference the legs of a split order share: the typed part only.
  const cut = text.lastIndexOf('#')
  if (cut > 0 && MACHINE_ID.test(text.slice(cut + 1))) return text.slice(0, cut).trim()
  return text
}

/**
 * One order in one piece of text, for a place with no short code beside it: the restaurant's number as typed; the number
 * and the short code when an id was cut off it (the legs of a split share the number); the short code alone when there
 * is no number. Empty when there is neither.
 */
export function orderName(reference: string | null | undefined, deliveryId: string | null | undefined): string {
  const shown = shownReference(reference)
  if (shown && shown === (reference ?? '').trim()) return shown
  // filter(Boolean) drops the empty ones.
  return [shown, shortId(deliveryId ?? '')].filter(Boolean).join(' · ')
}
