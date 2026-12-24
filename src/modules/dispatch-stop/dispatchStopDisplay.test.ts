import type { DispatchStopAdminDto } from '@/backend-admin-sdk'
import {
  INSTANCE_TIMEZONE,
  reasonLabel,
  reasonWithText,
  athensDateTime as rawAthensDateTime,
  athensEnd as rawAthensEnd,
  athensTime as rawAthensTime,
  athensToday,
  effectiveEnd,
  plannedStopDay,
  stopOutcome as rawStopOutcome,
} from './dispatchStopDisplay'
import { createI18n } from '@/i18n/createI18n'

const t = createI18n('en').t
const athensDateTime = (iso: string) => rawAthensDateTime(iso, 'en')
const athensTime = (iso: string) => rawAthensTime(iso, 'en')
const athensEnd = (fromIso: string, endIso: string) => rawAthensEnd(fromIso, endIso, 'en')
const stopOutcome = (stop: DispatchStopAdminDto) => rawStopOutcome(t, 'en', stop)

describe('dispatchStopDisplay (spec 0014, AC-1, AC-2, AC-8)', () => {
  const baseStop: DispatchStopAdminDto = {
    id: 'stop-test-1',
    reason: 'HEAT',
    startsAt: '2026-07-15T09:00:00Z',
    endsAt: '2026-07-15T15:00:00Z',
    createdByUserId: 'usr-admin-123456',
    createdAt: '2026-07-15T08:00:00Z',
    startedAt: null,
    endedAt: null,
    endedByUserId: null,
    cancelledAt: null,
    cancelledByUserId: null,
    endWorkDoneAt: null,
  }

  describe('timezone handling (Athens time)', () => {
    it('pins INSTANCE_TIMEZONE as Europe/Athens', () => {
      expect(INSTANCE_TIMEZONE).toBe('Europe/Athens')
    })

    it('always passes timeZone: Europe/Athens to Intl.DateTimeFormat so formatting never falls back to machine zone', () => {
      const spy = jest.spyOn(Intl, 'DateTimeFormat')
      athensTime('2026-07-15T09:00:00Z')
      expect(spy).toHaveBeenLastCalledWith(
        'en-GB',
        expect.objectContaining({ timeZone: 'Europe/Athens' })
      )

      athensDateTime('2026-07-15T09:00:00Z')
      expect(spy).toHaveBeenLastCalledWith(
        'en-GB',
        expect.objectContaining({ timeZone: 'Europe/Athens' })
      )

      athensToday(new Date('2026-07-15T09:00:00Z'))
      expect(spy).toHaveBeenLastCalledWith(
        'en-CA',
        expect.objectContaining({ timeZone: 'Europe/Athens' })
      )

      spy.mockRestore()
    })

    it('athensTime and athensDateTime show Athens time whatever the machine zone (summer: UTC+3, winter: UTC+2)', () => {
      // In Athens:
      // July 15 is summer time (EEST, UTC+3): 09:00:00Z is 12:00 Athens time
      // January 15 is winter time (EET, UTC+2): 10:00:00Z is 12:00 Athens time
      const summerUtc = '2026-07-15T09:00:00Z'
      const winterUtc = '2026-01-15T10:00:00Z'

      // Check time formatting
      expect(athensTime(summerUtc)).toBe('12:00')
      expect(athensTime(winterUtc)).toBe('12:00')

      // Check date and time formatting
      expect(athensDateTime(summerUtc)).toBe('Wed 15 Jul, 12:00')
      expect(athensDateTime(winterUtc)).toBe('Thu 15 Jan, 12:00')
    })

    it('athensToday returns Athens current date as YYYY-MM-DD across midnight UTC boundary', () => {
      // 2026-10-31 at 23:30:00 UTC is already 2026-11-01 at 01:30:00 in Athens (UTC+2)
      const lateNightUtc = new Date('2026-10-31T23:30:00.000Z')
      expect(athensToday(lateNightUtc)).toBe('2026-11-01')

      // 2026-10-31 at 21:30:00 UTC is 2026-10-31 at 23:30:00 in Athens (UTC+2)
      const earlierNightUtc = new Date('2026-10-31T21:30:00.000Z')
      expect(athensToday(earlierNightUtc)).toBe('2026-10-31')

      // Default argument uses current system date formatted as YYYY-MM-DD
      expect(athensToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })
  })

  describe('athensEnd', () => {
    it('returns only time when from and end fall on the same Athens day', () => {
      // Both July 15, 2026 in Athens
      expect(athensEnd('2026-07-15T09:00:00Z', '2026-07-15T15:00:00Z')).toBe('18:00')
    })

    it('returns date and time when end falls on a different Athens day', () => {
      // July 15 vs July 16, 2026 in Athens
      expect(athensEnd('2026-07-15T09:00:00Z', '2026-07-16T15:00:00Z')).toBe('Thu 16 Jul, 18:00')
    })

    describe('cases either side of Athens midnight', () => {
      it('winter (UTC+2, Athens midnight at 22:00 UTC): handles 1 minute before vs 1 minute after midnight', () => {
        // from: Nov 1 at 20:00 UTC = Nov 1 at 22:00 Athens time
        const fromIso = '2026-11-01T20:00:00Z'

        // 1 minute before Athens midnight: 21:59 UTC = 23:59 Athens on Nov 1 (same day)
        const beforeMidnight = '2026-11-01T21:59:00Z'
        expect(athensEnd(fromIso, beforeMidnight)).toBe('23:59')

        // 1 minute after Athens midnight: 22:01 UTC = 00:01 Athens on Nov 2 (next day)
        const afterMidnight = '2026-11-01T22:01:00Z'
        expect(athensEnd(fromIso, afterMidnight)).toBe('Mon 2 Nov, 00:01')
      })

      it('summer (UTC+3, Athens midnight at 21:00 UTC): handles 1 minute before vs 1 minute after midnight', () => {
        // from: Jul 15 at 19:00 UTC = Jul 15 at 22:00 Athens time
        const fromIso = '2026-07-15T19:00:00Z'

        // 1 minute before Athens midnight: 20:59 UTC = 23:59 Athens on Jul 15 (same day)
        const beforeMidnight = '2026-07-15T20:59:00Z'
        expect(athensEnd(fromIso, beforeMidnight)).toBe('23:59')

        // 1 minute after Athens midnight: 21:01 UTC = 00:01 Athens on Jul 16 (next day)
        const afterMidnight = '2026-07-15T21:01:00Z'
        expect(athensEnd(fromIso, afterMidnight)).toBe('Thu 16 Jul, 00:01')
      })

      it('handles UTC midnight boundary where both timestamps are the same day in Athens', () => {
        // 23:30 UTC Nov 1 = 01:30 Athens Nov 2
        // 02:00 UTC Nov 2 = 04:00 Athens Nov 2
        // Different dates in UTC, but identical dates in Athens -> shows time only
        const fromIso = '2026-11-01T23:30:00Z'
        const endIso = '2026-11-02T02:00:00Z'
        expect(athensEnd(fromIso, endIso)).toBe('04:00')
      })
    })
  })

  describe('stopOutcome (AC-8: the record)', () => {
    it('returns "Cancelled <date> by <last 6 of cancelledByUserId>" when cancelledAt and cancelledByUserId are set', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        cancelledAt: '2026-07-15T09:00:00Z',
        cancelledByUserId: 'usr-admin-cancel',
      }
      expect(stopOutcome(stop)).toBe('Cancelled Wed 15 Jul, 12:00 by cancel')
    })

    it('returns "Cancelled <date>" without "by" when cancelledByUserId is missing', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        cancelledAt: '2026-07-15T09:00:00Z',
        cancelledByUserId: null,
      }
      expect(stopOutcome(stop)).toBe('Cancelled Wed 15 Jul, 12:00')
    })

    it('returns "Restarted <date> by <last 6 of endedByUserId>" when endedAt and endedByUserId are set', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T10:30:00Z',
        endedByUserId: 'usr-admin-restart',
      }
      expect(stopOutcome(stop)).toBe('Restarted Wed 15 Jul, 13:30 by estart')
    })

    it('returns "Restarted <date>" without "by" when endedByUserId is missing', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        startedAt: '2026-07-15T09:00:00Z',
        endedAt: '2026-07-15T10:30:00Z',
        endedByUserId: null,
      }
      expect(stopOutcome(stop)).toBe('Restarted Wed 15 Jul, 13:30')
    })

    it('returns "Ended as planned" when endWorkDoneAt is set with no manual end or cancel', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        startedAt: '2026-07-15T09:00:00Z',
        endWorkDoneAt: '2026-07-15T15:00:00Z',
      }
      expect(stopOutcome(stop)).toBe('Ended as planned')
    })

    it('returns "On" when startedAt is set with no end or cancel', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        startedAt: '2026-07-15T09:00:00Z',
      }
      expect(stopOutcome(stop)).toBe('On')
    })

    it('returns "Scheduled" when no start, end or cancel has occurred', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
      }
      expect(stopOutcome(stop)).toBe('Scheduled')
    })
  })

  describe('effectiveEnd', () => {
    it('prefers endedAt over planned endsAt', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        endsAt: '2026-07-15T15:00:00Z',
        endedAt: '2026-07-15T13:00:00Z',
      }
      expect(effectiveEnd(stop)).toBe('2026-07-15T13:00:00Z')
    })

    it('falls back to planned endsAt when endedAt is null', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        endsAt: '2026-07-15T15:00:00Z',
        endedAt: null,
      }
      expect(effectiveEnd(stop)).toBe('2026-07-15T15:00:00Z')
    })

    it('returns null when both endedAt and endsAt are null (until restarted)', () => {
      const stop: DispatchStopAdminDto = {
        ...baseStop,
        endsAt: null,
        endedAt: null,
      }
      expect(effectiveEnd(stop)).toBeNull()
    })
  })

  describe('reasonLabel', () => {
    it('maps all enum values to human labels', () => {
      expect(reasonLabel(t, 'HEAT')).toBe('Heat')
      expect(reasonLabel(t, 'STORM')).toBe('Storm')
      expect(reasonLabel(t, 'OTHER')).toBe('Other')
    })
  })

  // Row 263: a stop may carry the admin's own written reason. It is shown after the reason's word
  // ("Other: road closed for the festival"), as the admin wrote it, never translated; with no words the
  // stop reads with the reason's word alone, as before.
  describe('reasonWithText (row 263)', () => {
    const el = createI18n('el').t

    it('puts the written words after the reason word in English: "Other: road closed for the festival"', () => {
      expect(reasonWithText(t, { reason: 'OTHER', reasonText: 'road closed for the festival' })).toBe(
        'Other: road closed for the festival'
      )
      expect(reasonWithText(t, { reason: 'HEAT', reasonText: '41 degrees in the shade' })).toBe(
        'Heat: 41 degrees in the shade'
      )
    })

    it('puts the written words after the Greek reason word, and leaves the words as written (not translated)', () => {
      expect(reasonWithText(el, { reason: 'OTHER', reasonText: 'road closed for the festival' })).toBe(
        'Άλλο: road closed for the festival'
      )
      expect(reasonWithText(el, { reason: 'STORM', reasonText: 'Κλειστός ο παραλιακός' })).toBe(
        'Καταιγίδα: Κλειστός ο παραλιακός'
      )
      // Greek words written by the admin stay Greek on an English page.
      expect(reasonWithText(t, { reason: 'STORM', reasonText: 'Κλειστός ο παραλιακός' })).toBe(
        'Storm: Κλειστός ο παραλιακός'
      )
    })

    it('trims the written words before showing them', () => {
      expect(reasonWithText(t, { reason: 'OTHER', reasonText: '   road closed   ' })).toBe('Other: road closed')
    })

    it('reads as the reason word alone when there are no written words (null, absent, empty or spaces)', () => {
      expect(reasonWithText(t, { reason: 'OTHER', reasonText: null })).toBe('Other')
      expect(reasonWithText(t, { reason: 'HEAT' })).toBe('Heat')
      expect(reasonWithText(t, { reason: 'STORM', reasonText: '' })).toBe('Storm')
      expect(reasonWithText(t, { reason: 'OTHER', reasonText: '    ' })).toBe('Other')
      expect(reasonWithText(el, { reason: 'OTHER', reasonText: null })).toBe('Άλλο')
      expect(reasonWithText(el, { reason: 'HEAT', reasonText: '   ' })).toBe('Καύσωνας')
    })
  })
})

// Row 387: the plan a stop dialog suggests 12:00 to 17:00, so it must open on a day where 12:00 is still ahead.
describe('plannedStopDay (row 387)', () => {
  it.each([
    ['today at 11:59 Athens (winter)', '2026-12-10T09:59:00Z', '2026-12-10'],
    ['tomorrow at 12:00 Athens', '2026-12-10T10:00:00Z', '2026-12-11'],
    ['tomorrow at 23:30 Athens', '2026-12-10T21:30:00Z', '2026-12-11'],
    ['today just after Athens midnight, still yesterday in UTC', '2026-12-10T22:30:00Z', '2026-12-11'],
    ['today at 11:59 Athens (summer)', '2026-07-10T08:59:00Z', '2026-07-10'],
    ['the last day of a month', '2026-04-30T12:00:00Z', '2026-05-01'],
    ['the last day of a year', '2026-12-31T12:00:00Z', '2027-01-01'],
    ['23:30 on the Saturday before the March change', '2026-03-28T21:30:00Z', '2026-03-29'],
    ['the day of the March change, after noon', '2026-03-29T12:00:00Z', '2026-03-30'],
    ['the day of the October change, after noon', '2026-10-25T12:00:00Z', '2026-10-26'],
    ['23:30 on the Saturday before the October change', '2026-10-24T20:30:00Z', '2026-10-25'],
  ])('%s', (_name, now, day) => {
    expect(plannedStopDay(new Date(now))).toBe(day)
  })

  // The computer may be in any time zone: none of its own clock fields may be read.
  it('reads none of the computer\'s local clock fields', () => {
    const spies = (['getHours', 'getMinutes', 'getDate', 'getMonth', 'getFullYear', 'setDate', 'setHours'] as const).map(
      (name) =>
        jest.spyOn(Date.prototype, name).mockImplementation(() => {
          throw new Error(`local ${name} read`)
        }),
    )
    try {
      expect(plannedStopDay(new Date('2026-12-10T10:00:00Z'))).toBe('2026-12-11')
    } finally {
      spies.forEach((spy) => spy.mockRestore())
    }
  })
})
