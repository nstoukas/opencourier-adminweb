import type { TFunction } from 'i18next'
import type { DispatchStopAdminDto, DispatchStopReason } from '@/backend-admin-sdk'
import { LOCALES, type Language } from '@/i18n/language'

// Spec 0014: every stop time is entered and shown in Athens time, whatever the admin's computer says.
export const INSTANCE_TIMEZONE = 'Europe/Athens'

// The reasons in the order the dialog lists them, each with its words' key (spec 0054: translated when shown).
export const REASON_KEYS: Record<DispatchStopReason, string> = {
  HEAT: 'dispatchStop.reason.HEAT',
  STORM: 'dispatchStop.reason.STORM',
  OTHER: 'dispatchStop.reason.OTHER',
}

// A reason in the reader's language ("Heat", "Καύσωνας"). A reason the backend added after these words
// is shown as its code (defaultValue is what i18next returns when the key does not exist).
export function reasonLabel(t: TFunction, reason: DispatchStopReason): string {
  return t(`dispatchStop.reason.${reason}`, { defaultValue: reason })
}

// Row 263: the reason with the admin's written words after it when there are some ("Other: road closed for the
// festival"). The written words stay as the admin wrote them; they are never translated.
export function reasonWithText(
  t: TFunction,
  stop: { reason: DispatchStopReason; reasonText?: string | null },
): string {
  const text = stop.reasonText?.trim()
  const label = reasonLabel(t, stop.reason)
  return text ? t('dispatchStop.reasonWithText', { reason: label, text }) : label
}

// "Sat 1 Nov, 12:00" (English) or "Σάβ 1 Νοε, 12:00" (Greek), in Athens time. `language` picks the
// words of the weekday and month (spec 0054). Required, so a caller cannot forget it (row 47 review).
export function athensDateTime(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: INSTANCE_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

// "12:00" in Athens time (the same digits in both languages; `language` is taken for symmetry).
export function athensTime(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(LOCALES[language], {
    timeZone: INSTANCE_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

// An end time, with its date only when it falls on another Athens day than `fromIso`
// ("17:00", or "Sun 2 Nov, 06:00").
export function athensEnd(fromIso: string, endIso: string, language: Language): string {
  return athensToday(new Date(fromIso)) === athensToday(new Date(endIso))
    ? athensTime(endIso, language)
    : athensDateTime(endIso, language)
}

// Today's date in Athens as YYYY-MM-DD, the default of the date fields. Not words, so not translated.
export function athensToday(now: Date = new Date()): string {
  // en-CA formats a date as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: INSTANCE_TIMEZONE }).format(now)
}

// Row 387: the day the plan a stop dialog opens on: today while 12:00 (Athens) is still ahead, else tomorrow, so the
// times it suggests are never already past.
export function plannedStopDay(now: Date = new Date()): string {
  const today = athensToday(now)
  // "HH:mm" on the 24 hour clock, so comparing the two as text compares the times.
  if (athensTime(now.toISOString(), 'en') < '12:00') return today
  // Noon plus one calendar day lands on tomorrow's date whatever the clock change does.
  const next = new Date(`${today}T12:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return next.toISOString().slice(0, 10)
}

// What happened to a stop, in words, for the history. It takes `t` (from useTranslation) because its
// sentence carries a time and a user, and the language for the time's words.
// Who ended or cancelled it is named by `adminLabel` (row 255: their email or username), else by the end of their
// user id, as who started it is (row 29 review).
export function stopOutcome(
  t: TFunction,
  language: Language,
  stop: DispatchStopAdminDto,
  adminLabel: (id: string) => string | null = () => null,
): string {
  const who = (id: string) => adminLabel(id) ?? id.slice(-6)
  if (stop.cancelledAt) {
    const time = athensDateTime(stop.cancelledAt, language)
    return stop.cancelledByUserId
      ? t('dispatchStop.outcome.cancelledBy', { time, user: who(stop.cancelledByUserId) })
      : t('dispatchStop.outcome.cancelled', { time })
  }
  if (stop.endedAt) {
    const time = athensDateTime(stop.endedAt, language)
    return stop.endedByUserId
      ? t('dispatchStop.outcome.restartedBy', { time, user: who(stop.endedByUserId) })
      : t('dispatchStop.outcome.restarted', { time })
  }
  if (stop.endWorkDoneAt) return t('dispatchStop.outcome.endedAsPlanned')
  if (stop.startedAt) return t('dispatchStop.outcome.on')
  return t('dispatchStop.outcome.scheduled')
}

// The end a stop really had or has: a restart, else the planned end, else none.
export function effectiveEnd(stop: DispatchStopAdminDto): string | null {
  return stop.endedAt ?? stop.endsAt
}

// "Dispatch is stopped until 21:30 (Storm)." for the panel on Dispatch and the line on Deliveries.
export function stoppedSentence(t: TFunction, language: Language, stop: DispatchStopAdminDto): string {
  const end = effectiveEnd(stop)
  const reason = reasonWithText(t, stop)
  return end
    ? t('dispatchStop.panel.stoppedUntil', { time: athensEnd(new Date().toISOString(), end, language), reason })
    : t('dispatchStop.panel.stoppedUntilRestart', { reason })
}
