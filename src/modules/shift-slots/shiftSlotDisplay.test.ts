import {
  WEEKDAYS,
  addDays,
  athensDay,
  bookedText,
  changedDatesOf,
  clockToMinutes,
  dateStateText,
  describeDate,
  describeDateValues,
  describeOfflineShift,
  describeSlot as rawDescribeSlot,
  isDateValues,
  minutesToClock,
  ridersText,
  weekdayLabel as rawWeekdayLabel,
  weekdayOf,
} from './shiftSlotDisplay'
import type { ComingShiftAdminDto, ComingShiftsAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'

const t = createI18n('en').t
const tEl = createI18n('el').t
const weekdayLabel = (weekday: number) => rawWeekdayLabel(weekday, t, 'en')
const describeSlot = (slot: any) => rawDescribeSlot(slot, t, 'en')

// Spec 0026 (row 77): how slot times and days read in admin, and how a typed time becomes minutes.
describe('shiftSlotDisplay (spec 0026)', () => {
  describe('minutesToClock', () => {
    it.each([
      [0, '00:00'],
      [1, '00:01'],
      [59, '00:59'],
      [60, '01:00'],
      [545, '09:05'],
      [1140, '19:00'],
      [1439, '23:59'],
      [1440, '24:00'],
    ])('%i minutes reads %s', (minutes, clock) => {
      expect(minutesToClock(minutes)).toBe(clock)
    })
  })

  describe('clockToMinutes', () => {
    it.each([
      ['00:00', 0],
      ['00:01', 1],
      ['09:05', 545],
      ['19:00', 1140],
      ['23:59', 1439],
      [' 19:00 ', 1140],
    ])('%p is %i minutes, in either box', (text, minutes) => {
      expect(clockToMinutes(text, false)).toBe(minutes)
      expect(clockToMinutes(text, true)).toBe(minutes)
    })

    it('"24:00" is 1440 only where midnight is allowed (the End box)', () => {
      expect(clockToMinutes('24:00', true)).toBe(1440)
      expect(clockToMinutes('24:00', false)).toBeNull()
    })

    it.each(['7:00', '24:01', '25:00', '19:60', '19:5', '1900', '19.00', 'seven', '', '  ', '-1:00', '19:00:00'])(
      'refuses %p (null) in both boxes',
      (text) => {
        expect(clockToMinutes(text, false)).toBeNull()
        expect(clockToMinutes(text, true)).toBeNull()
      }
    )

    it('round-trips every whole minute of the day through minutesToClock', () => {
      for (let minutes = 0; minutes < 1440; minutes++) {
        expect(clockToMinutes(minutesToClock(minutes), false)).toBe(minutes)
      }
      expect(clockToMinutes(minutesToClock(1440), true)).toBe(1440)
    })
  })

  describe('weekdays', () => {
    it('WEEKDAYS is ISO, Monday first: 1 Monday to 7 Sunday', () => {
      expect(WEEKDAYS).toEqual([1, 2, 3, 4, 5, 6, 7])
    })

    it('weekdayLabel names each ISO day, and an unknown one as "Day N"', () => {
      expect(weekdayLabel(1)).toBe('Monday')
      expect(weekdayLabel(5)).toBe('Friday')
      expect(weekdayLabel(7)).toBe('Sunday')
      expect(weekdayLabel(0)).toBe('Day 0')
      expect(weekdayLabel(8)).toBe('Day 8')
    })
  })

  describe('describeSlot', () => {
    it('reads "Friday 19:00 to 23:00, 6 riders"', () => {
      expect(describeSlot({ weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6 })).toBe(
        'Friday 19:00 to 23:00, 6 riders'
      )
    })

    it('says "1 rider" for a cap of one, and 24:00 for a midnight end', () => {
      expect(describeSlot({ weekday: 7, startMinute: 1320, endMinute: 1440, riderCap: 1 })).toBe(
        'Sunday 22:00 to 24:00, 1 rider'
      )
    })

    it('reads a Monday early slot', () => {
      expect(describeSlot({ weekday: 1, startMinute: 0, endMinute: 120, riderCap: 50 })).toBe(
        'Monday 00:00 to 02:00, 50 riders'
      )
    })
  })

  // Row 124 (decisions 124.4, 124.7, 124.8): Offline shift description from ISO start/end
  describe('describeOfflineShift (row 124)', () => {
    it('words winter shift in Athens time with 24:00 midnight rule in English and Greek', () => {
      const event = {
        shiftDate: '2026-11-20',
        shiftStartsAt: '2026-11-20T18:00:00.000Z', // 20:00 Athens (UTC+2)
        shiftEndsAt: '2026-11-20T22:00:00.000Z', // 00:00 Athens next day -> 24:00
        shiftText: 'Fri 20 Nov, 20:00 to 24:00',
      }
      expect(describeOfflineShift(event, t, 'en')).toBe('Fri 20/11, 20:00 to 24:00')
      expect(describeOfflineShift(event, tEl, 'el')).toBe('Παρ 20/11, 20:00 έως 24:00')
    })

    it('words winter shift ending at 23:59 Athens in English and Greek', () => {
      const event = {
        shiftDate: '2026-11-20',
        shiftStartsAt: '2026-11-20T18:00:00.000Z',
        shiftEndsAt: '2026-11-20T21:59:00.000Z',
        shiftText: 'Fri 20 Nov, 20:00 to 23:59',
      }
      expect(describeOfflineShift(event, t, 'en')).toBe('Fri 20/11, 20:00 to 23:59')
      expect(describeOfflineShift(event, tEl, 'el')).toBe('Παρ 20/11, 20:00 έως 23:59')
    })

    it('words summer shift in Athens time (UTC+3) with 24:00 midnight rule', () => {
      const event = {
        shiftDate: '2026-07-17',
        shiftStartsAt: '2026-07-17T17:00:00.000Z', // 20:00 Athens
        shiftEndsAt: '2026-07-17T21:00:00.000Z', // 24:00 Athens
        shiftText: 'Fri 17 Jul, 20:00 to 24:00',
      }
      expect(describeOfflineShift(event, t, 'en')).toBe('Fri 17/07, 20:00 to 24:00')
      expect(describeOfflineShift(event, tEl, 'el')).toBe('Παρ 17/07, 20:00 έως 24:00')
    })

    it('words DST transition shifts correctly (before DST end in Oct and DST start in Mar)', () => {
      // Night before DST ends: Sat 24 Oct 2026 (UTC+3)
      const dstEnd = {
        shiftDate: '2026-10-24',
        shiftStartsAt: '2026-10-24T17:00:00.000Z',
        shiftEndsAt: '2026-10-24T21:00:00.000Z',
        shiftText: 'Sat 24 Oct, 20:00 to 24:00',
      }
      expect(describeOfflineShift(dstEnd, t, 'en')).toBe('Sat 24/10, 20:00 to 24:00')
      expect(describeOfflineShift(dstEnd, tEl, 'el')).toBe('Σάβ 24/10, 20:00 έως 24:00')

      // Night before DST starts: Sat 28 Mar 2026 (UTC+2)
      const dstStart = {
        shiftDate: '2026-03-28',
        shiftStartsAt: '2026-03-28T18:00:00.000Z',
        shiftEndsAt: '2026-03-28T22:00:00.000Z',
        shiftText: 'Sat 28 Mar, 20:00 to 24:00',
      }
      expect(describeOfflineShift(dstStart, t, 'en')).toBe('Sat 28/03, 20:00 to 24:00')
      expect(describeOfflineShift(dstStart, tEl, 'el')).toBe('Σάβ 28/03, 20:00 έως 24:00')
    })

    it('words shift starting at Athens midnight and shift ending after midnight (e.g. 00:30)', () => {
      const midnightStart = {
        shiftDate: '2026-11-21',
        shiftStartsAt: '2026-11-20T22:00:00.000Z', // 00:00 Athens
        shiftEndsAt: '2026-11-21T02:00:00.000Z', // 04:00 Athens
        shiftText: 'Sat 21 Nov, 00:00 to 04:00',
      }
      expect(describeOfflineShift(midnightStart, t, 'en')).toBe('Sat 21/11, 00:00 to 04:00')
      expect(describeOfflineShift(midnightStart, tEl, 'el')).toBe('Σάβ 21/11, 00:00 έως 04:00')

      const afterMidnightEnd = {
        shiftDate: '2026-11-20',
        shiftStartsAt: '2026-11-20T18:00:00.000Z',
        shiftEndsAt: '2026-11-20T22:30:00.000Z', // 00:30 Athens
        shiftText: 'Fri 20 Nov, 20:00 to 00:30',
      }
      expect(describeOfflineShift(afterMidnightEnd, t, 'en')).toBe('Fri 20/11, 20:00 to 00:30')
      expect(describeOfflineShift(afterMidnightEnd, tEl, 'el')).toBe('Παρ 20/11, 20:00 έως 00:30')
    })

    it('falls back to server shiftText when either date is missing, empty, or invalid', () => {
      const fallbackText = 'Fri 20 Nov, 20:00 to 23:59'
      const base = { shiftDate: '2026-11-20', shiftText: fallbackText }

      expect(describeOfflineShift({ ...base, shiftStartsAt: undefined, shiftEndsAt: '2026-11-20T22:00:00.000Z' }, t, 'en')).toBe(fallbackText)
      expect(describeOfflineShift({ ...base, shiftStartsAt: '2026-11-20T18:00:00.000Z', shiftEndsAt: undefined }, t, 'en')).toBe(fallbackText)
      expect(describeOfflineShift({ ...base, shiftStartsAt: '', shiftEndsAt: '2026-11-20T22:00:00.000Z' }, t, 'en')).toBe(fallbackText)
      expect(describeOfflineShift({ ...base, shiftStartsAt: 'invalid-date', shiftEndsAt: '2026-11-20T22:00:00.000Z' }, t, 'en')).toBe(fallbackText)
      expect(describeOfflineShift({ ...base, shiftStartsAt: '2026-11-20T18:00:00.000Z', shiftEndsAt: 'not-a-date' }, t, 'en')).toBe(fallbackText)
    })
  })

  // Spec 0111 (row 415): minimum wording, date helpers, booked counts, changed dates list, and date change history text.
  describe('spec 0111 helpers', () => {
    describe('ridersText and describeSlot with minimum (AC-7)', () => {
      it('adds the minimum only when set, in English and Greek', () => {
        expect(ridersText({ riderCap: 6, minRiders: null }, t)).toBe('6 riders')
        expect(ridersText({ riderCap: 6, minRiders: undefined }, t)).toBe('6 riders')
        expect(ridersText({ riderCap: 6, minRiders: 3 }, t)).toBe('6 riders, at least 3')
        expect(ridersText({ riderCap: 1, minRiders: 1 }, t)).toBe('1 rider, at least 1')

        expect(ridersText({ riderCap: 6, minRiders: null }, tEl)).toBe('6 διανομείς')
        expect(ridersText({ riderCap: 6, minRiders: 3 }, tEl)).toBe('6 διανομείς, τουλάχιστον 3')
      })

      it('describeSlot includes the minimum when set', () => {
        expect(rawDescribeSlot({ weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6, minRiders: 3 }, t, 'en')).toBe(
          'Friday 19:00 to 23:00, 6 riders, at least 3',
        )
        expect(rawDescribeSlot({ weekday: 5, startMinute: 1140, endMinute: 1380, riderCap: 6, minRiders: 3 }, tEl, 'el')).toBe(
          'Παρασκευή 19:00 έως 23:00, 6 διανομείς, τουλάχιστον 3',
        )
      })
    })

    describe('date text, ISO weekday, addDays and athensDay', () => {
      it('describeDate formats a YYYY-MM-DD day in English and Greek without shifting timezone', () => {
        expect(describeDate('2026-12-25', 'en')).toBe('Friday, 25 December 2026')
        expect(describeDate('2026-12-25', 'el')).toBe('Παρασκευή 25 Δεκεμβρίου 2026')
      })

      it('weekdayOf returns ISO weekday 1 (Monday) to 7 (Sunday)', () => {
        expect(weekdayOf('2026-12-21')).toBe(1) // Monday
        expect(weekdayOf('2026-12-25')).toBe(5) // Friday
        expect(weekdayOf('2026-12-27')).toBe(7) // Sunday
      })

      it('addDays adds exact calendar days across months, years and DST changes', () => {
        expect(addDays('2026-12-25', 0)).toBe('2026-12-25')
        expect(addDays('2026-12-25', 365)).toBe('2027-12-25')
        expect(addDays('2026-03-28', 2)).toBe('2026-03-30') // crosses spring DST
        expect(addDays('2026-10-24', 2)).toBe('2026-10-26') // crosses autumn DST
      })

      it('athensDay reads the date in Europe/Athens, not UTC', () => {
        // 22:30 UTC in winter (UTC+2) is already 00:30 the next day in Athens.
        expect(athensDay(new Date('2026-12-25T22:30:00.000Z'))).toBe('2026-12-26')
        expect(athensDay(new Date('2026-12-25T21:59:00.000Z'))).toBe('2026-12-25')
        // 21:30 UTC in summer (UTC+3) is already 00:30 the next day in Athens.
        expect(athensDay(new Date('2026-07-15T21:30:00.000Z'))).toBe('2026-07-16')
      })
    })

    describe('isDateValues, dateStateText and describeDateValues (AC-11, AC-17)', () => {
      it('isDateValues distinguishes one date values from a weekly slot and primitives', () => {
        expect(
          isDateValues({ date: '2026-12-25', startMinute: 1080, endMinute: 1380, closed: true, riderCap: null, note: null }),
        ).toBe(true)
        expect(isDateValues({ weekday: 5, startMinute: 1080, endMinute: 1380, riderCap: 6 })).toBe(false)
        expect(isDateValues(null)).toBe(false)
        expect(isDateValues('2026-12-25')).toBe(false)
      })

      it('dateStateText words closed, rider cap, as usual, and keeps the note as typed in both languages', () => {
        expect(dateStateText({ closed: true, riderCap: null, note: null }, t)).toBe('closed')
        expect(dateStateText({ closed: true, riderCap: null, note: 'Christmas' }, t)).toBe('closed (Christmas)')
        expect(dateStateText({ closed: false, riderCap: 1, note: null }, t)).toBe('up to 1 rider')
        expect(dateStateText({ closed: false, riderCap: 2, note: 'Storm' }, t)).toBe('up to 2 riders (Storm)')
        expect(dateStateText({ closed: false, riderCap: null, note: 'Extra busy' }, t)).toBe('as usual (Extra busy)')
        expect(dateStateText({ closed: false, riderCap: null, note: null }, t)).toBe('as usual')

        // Greek keeps the note verbatim, never translated.
        expect(dateStateText({ closed: true, riderCap: null, note: 'Christmas' }, tEl)).toBe('κλειστή (Christmas)')
        expect(dateStateText({ closed: false, riderCap: 1, note: null }, tEl)).toBe('έως 1 διανομέας')
        expect(dateStateText({ closed: false, riderCap: 2, note: null }, tEl)).toBe('έως 2 διανομείς')
        expect(dateStateText({ closed: false, riderCap: null, note: 'Busy night' }, tEl)).toBe('όπως συνήθως (Busy night)')
      })

      it('describeDateValues puts date, times and state into one line in English and Greek', () => {
        const values = {
          date: '2026-12-25',
          startMinute: 1080,
          endMinute: 1380,
          closed: true,
          riderCap: null,
          note: 'Christmas',
        }
        expect(describeDateValues(values, t, 'en')).toBe('Friday, 25 December 2026, 18:00 to 23:00: closed (Christmas)')
        expect(describeDateValues(values, tEl, 'el')).toBe('Παρασκευή 25 Δεκεμβρίου 2026, 18:00 έως 23:00: κλειστή (Christmas)')
      })
    })

    describe('bookedText (AC-2, AC-5, AC-16)', () => {
      it('words normal, over-limit, closed, and off-schedule shifts', () => {
        expect(bookedText({ placesTaken: 2, riderCap: 6, closed: false, onSchedule: true }, t)).toBe('2 of 6 booked')
        expect(bookedText({ placesTaken: 4, riderCap: 2, closed: false, onSchedule: true }, t)).toBe('4 booked, limit 2')
        expect(bookedText({ placesTaken: 4, riderCap: 0, closed: true, onSchedule: true }, t)).toBe('4 booked')
        expect(bookedText({ placesTaken: 1, riderCap: 0, closed: false, onSchedule: false }, t)).toBe('1 booked')
      })
    })

    describe('changedDatesOf (AC-24)', () => {
      const shift = (overrides: Partial<ComingShiftAdminDto>): ComingShiftAdminDto => ({
        shiftSlotId: 'slot-fri',
        date: '2026-12-25',
        startsAt: '2026-12-25T16:00:00.000Z',
        endsAt: '2026-12-25T21:00:00.000Z',
        startTime: '18:00',
        endTime: '23:00',
        started: false,
        onSchedule: true,
        closed: false,
        note: null,
        riderCap: 6,
        usualRiderCap: 6,
        minRiders: null,
        placesTaken: 0,
        placesFree: 6,
        cover: null,
        changeSeen: null,
        riders: [],
        ...overrides,
      })

      it('collects changed dates from both coming shifts and later changes for that slot only', () => {
        const coming: ComingShiftsAdminDto = {
          serverNow: '2026-12-23T10:00:00.000Z',
          shifts: [
            shift({ shiftSlotId: 'slot-fri', date: '2026-12-25', changeSeen: '2026-12-20T10:00:00.000Z', closed: true }),
            // Unchanged date: must not appear.
            shift({ shiftSlotId: 'slot-fri', date: '2027-01-01', changeSeen: null }),
            // Off-schedule shift even with changeSeen: already detached from schedule.
            shift({ shiftSlotId: 'slot-fri', date: '2026-12-24', onSchedule: false, changeSeen: '2026-12-19T10:00:00.000Z' }),
            // Another slot's changed date: must not appear.
            shift({ shiftSlotId: 'slot-sat', date: '2026-12-26', changeSeen: '2026-12-20T10:00:00.000Z', closed: true }),
          ],
          laterChanges: [
            {
              shiftSlotId: 'slot-fri',
              date: '2027-01-29',
              startTime: '18:00',
              endTime: '23:00',
              closed: true,
              riderCap: 0,
              usualRiderCap: 6,
              note: 'Holiday',
              changeSeen: '2026-12-20T11:00:00.000Z',
            },
            {
              shiftSlotId: 'slot-sat',
              date: '2027-01-30',
              startTime: '18:00',
              endTime: '23:00',
              closed: true,
              riderCap: 0,
              usualRiderCap: 6,
              note: null,
              changeSeen: '2026-12-20T11:00:00.000Z',
            },
          ],
        }
        expect(changedDatesOf(coming, 'slot-fri')).toEqual(['2026-12-25', '2027-01-29'])
        expect(changedDatesOf(coming, 'slot-mon')).toEqual([])
      })
    })
  })
})
