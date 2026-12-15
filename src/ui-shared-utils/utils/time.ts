import dayjs from 'dayjs'

// The 24 hour clock, like every other time in admin (decision D6): "15:05", never "3:05 PM".
export function formatDateAsHourAndMinute(date: string | number | Date): string {
  return dayjs(date).format('HH:mm')
}

// A time to the second on the 24 hour clock, "15:05:42". For offers, which can last 20 s.
export function formatTimeWithSeconds(date: string | number | Date): string {
  return dayjs(date).format('HH:mm:ss')
}

// How a date and time read across admin: Greek order, day first, and the 24 hour clock,
// for example "30/09/2026, 23:25" (night run decision D6; request-web reads the same).
// Shown in the browser's own time zone, as before.
export const DATE_TIME_FORMAT = 'DD/MM/YYYY, HH:mm'

export function formatDate(date: Date | string) {
  return dayjs(date).format(DATE_TIME_FORMAT)
}

// For dates the API can legitimately leave unset. The generated SDK types several of them
// as a required `Date` and deserializes with a bare `new Date(json[...])` — and
// `new Date(null)` is the Unix epoch, which is why an unset date rendered as
// "January 1, 1970". A real delivery timestamp is never the epoch, so treat that
// value — like null, undefined or an unparseable date — as "not set".
export function formatOptionalDate(date: Date | string | null | undefined) {
  if (date == null) return '—'

  const parsed = dayjs(date)
  if (!parsed.isValid() || parsed.valueOf() === 0) return '—'

  return parsed.format(DATE_TIME_FORMAT)
}
