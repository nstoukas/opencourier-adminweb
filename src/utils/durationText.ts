import type { TFunction } from 'i18next'

// Row 255: a wait in words a person can read at a glance. A count of minutes reads as it is up to an hour
// ("45 min"), in hours and minutes up to a day ("5 h 07 min"), and in days and hours beyond ("39 d 15 h"),
// never as "57117 min". Takes `t` (i18next's lookup function) so the words are the reader's language.
export function minutesText(minutes: number, t: TFunction): string {
  const whole = Math.max(0, Math.floor(minutes))
  if (whole < 60) return t('common.minutes', { count: whole })
  if (whole < 24 * 60) {
    return t('common.hoursMinutes', {
      hours: Math.floor(whole / 60),
      // Two digits, so "5 h 07 min" lines up with "5 h 17 min".
      minutes: String(whole % 60).padStart(2, '0'),
    })
  }
  return t('common.daysHours', { days: Math.floor(whole / (24 * 60)), hours: Math.floor((whole % (24 * 60)) / 60) })
}
