import type { TFunction } from 'i18next'
import type { HarshWeather, WeatherSupplementPeriodAdminDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { showMessage } from '@/i18n/shownMessage'
import { endChangeLine, onSentence, periodEnd, WEATHER_KEYS } from './weatherSupplementDisplay'
import { stateRefusal } from './stateRefusal'

const en = createI18n('en').t as TFunction
const el = createI18n('el').t as TFunction

// Fixed clock: 2026-07-15 12:00 UTC = 15:00 Athens time (summer, UTC+3).
const NOW = new Date('2026-07-15T12:00:00Z')

describe('weatherSupplementDisplay and stateRefusal (spec 0112, AC-3, AC-4, AC-6, AC-20, AC-21)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(NOW)
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  describe('off sentence (New sentences table)', () => {
    it('matches the spec word for word in English and Greek', () => {
      expect(en('weatherSupplement.off', { percent: 20 })).toBe('Harsh weather supplement is off (20%)')
      expect(en('weatherSupplement.off', { percent: 0 })).toBe('Harsh weather supplement is off (0%)')
      expect(el('weatherSupplement.off', { percent: 20 })).toBe('Η προσαύξηση κακοκαιρίας δεν ισχύει (20%)')
      expect(el('weatherSupplement.off', { percent: 0 })).toBe('Η προσαύξηση κακοκαιρίας δεν ισχύει (0%)')
    })
  })

  describe('onSentence (New sentences table, AC-20, AC-21)', () => {
    // 14:00 UTC on 2026-07-15 is 17:00 Athens time (same Athens day as NOW).
    const sameDayEnd = '2026-07-15T14:00:00Z'

    it('matches the spec table word for word for rain with same-day end in both languages', () => {
      const period = { weather: 'RAIN' as HarshWeather, percent: 20, endsAt: sameDayEnd }
      expect(onSentence(en, 'en', period)).toBe('Harsh weather supplement: on (rain), +20%, until 17:00')
      expect(onSentence(el, 'el', period)).toBe('Προσαύξηση κακοκαιρίας: ισχύει (βροχή), +20%, έως 17:00')
    })

    it.each([
      ['RAIN', 'rain', 'βροχή'],
      ['WIND', 'wind', 'άνεμος'],
      ['COLD_SNOW', 'cold or snow', 'κρύο ή χιόνι'],
      ['HEAT', 'heat', 'ζέστη'],
    ] as const)('uses the spec weather word for %s in English and Greek', (weather, enWord, elWord) => {
      const open = { weather, percent: 15, endsAt: null }
      expect(onSentence(en, 'en', open)).toBe(`Harsh weather supplement: on (${enWord}), +15%`)
      expect(onSentence(el, 'el', open)).toBe(`Προσαύξηση κακοκαιρίας: ισχύει (${elWord}), +15%`)
    })

    it('leaves out brackets for OTHER in both languages, with and without an end time', () => {
      const otherOpen = { weather: 'OTHER' as HarshWeather, percent: 20, endsAt: null }
      expect(onSentence(en, 'en', otherOpen)).toBe('Harsh weather supplement: on, +20%')
      expect(onSentence(el, 'el', otherOpen)).toBe('Προσαύξηση κακοκαιρίας: ισχύει, +20%')
      expect(onSentence(en, 'en', otherOpen)).not.toMatch(/[()]/)
      expect(onSentence(el, 'el', otherOpen)).not.toMatch(/[()]/)

      const otherWithEnd = { weather: 'OTHER' as HarshWeather, percent: 20, endsAt: sameDayEnd }
      expect(onSentence(en, 'en', otherWithEnd)).toBe('Harsh weather supplement: on, +20%, until 17:00')
      expect(onSentence(el, 'el', otherWithEnd)).toBe('Προσαύξηση κακοκαιρίας: ισχύει, +20%, έως 17:00')
    })

    it('shows the date beside the time when the end is on another Athens day', () => {
      // 2026-07-16 14:00 UTC = Thu 16 Jul, 17:00 Athens time (tomorrow).
      const tomorrowEnd = '2026-07-16T14:00:00Z'
      const period = { weather: 'RAIN' as HarshWeather, percent: 20, endsAt: tomorrowEnd }
      expect(onSentence(en, 'en', period)).toBe('Harsh weather supplement: on (rain), +20%, until Thu 16 Jul, 17:00')
      const greek = onSentence(el, 'el', period)
      expect(greek).toContain('Προσαύξηση κακοκαιρίας: ισχύει (βροχή), +20%, έως ')
      expect(greek).toContain('16')
      expect(greek).toContain('17:00')

      // Across Athens midnight in winter (UTC+2): 2026-11-01 21:30 UTC is 23:30 Athens Nov 1;
      // 22:15 UTC is 00:15 Athens Nov 2 -> must show the date even though it is 45 minutes away.
      jest.setSystemTime(new Date('2026-11-01T21:30:00Z'))
      const afterMidnight = { weather: 'WIND' as HarshWeather, percent: 10, endsAt: '2026-11-01T22:15:00Z' }
      expect(onSentence(en, 'en', afterMidnight)).toBe('Harsh weather supplement: on (wind), +10%, until Mon 2 Nov, 00:15')
    })

    it('lists every weather key in WEATHER_KEYS with non-empty labels in both languages', () => {
      const keys = Object.keys(WEATHER_KEYS) as HarshWeather[]
      expect(keys).toEqual(['RAIN', 'WIND', 'COLD_SNOW', 'HEAT', 'OTHER'])
      for (const k of keys) {
        expect(en(WEATHER_KEYS[k])).not.toBe(WEATHER_KEYS[k])
        expect(el(WEATHER_KEYS[k])).not.toBe(WEATHER_KEYS[k])
      }
    })
  })

  describe('periodEnd and endChangeLine (AC-3, AC-4)', () => {
    const basePeriod: WeatherSupplementPeriodAdminDto = {
      id: 'p-1',
      weather: 'RAIN',
      percent: 20,
      startsAt: '2026-07-15T09:00:00Z',
      endsAt: null,
      endedAt: null,
      startedBy: 'Eleni',
      endedBy: null,
      endChanges: [],
    }

    it('shows switched off time and admin name when endedAt is set', () => {
      const period = { ...basePeriod, endedAt: '2026-07-15T11:30:00Z', endedBy: 'Nikos' }
      expect(periodEnd(en, 'en', period)).toBe('Wed 15 Jul, 14:30, switched off by Nikos')
      expect(periodEnd(el, 'el', period)).toContain('απενεργοποίηση από Nikos')
    })

    it('treats a period whose endsAt is now or past as ended by itself (AC-3)', () => {
      // Exact boundary: endsAt === NOW is already off.
      const atExactEnd = { ...basePeriod, endsAt: NOW.toISOString() }
      expect(periodEnd(en, 'en', atExactEnd)).toBe('Wed 15 Jul, 15:00, at its end time')
      expect(periodEnd(el, 'el', atExactEnd)).toContain('στην ώρα λήξης')

      // Still in the future: On now.
      const futureEnd = { ...basePeriod, endsAt: '2026-07-15T12:00:01Z' }
      expect(periodEnd(en, 'en', futureEnd)).toBe('On now')
      expect(periodEnd(el, 'el', futureEnd)).toBe('Ισχύει τώρα')

      // No end time and no endedAt: On now.
      expect(periodEnd(en, 'en', basePeriod)).toBe('On now')
    })

    it('formats end time changes with Athens times and "no end time" for nulls', () => {
      const removed = endChangeLine(en, 'en', {
        at: '2026-07-15T11:00:00Z',
        from: '2026-07-15T14:00:00Z',
        to: null,
        by: 'Eleni',
      })
      expect(removed).toBe('Wed 15 Jul, 14:00, Eleni changed the end time: Wed 15 Jul, 17:00 → no end time')

      const added = endChangeLine(el, 'el', {
        at: '2026-07-15T11:00:00Z',
        from: null,
        to: '2026-07-15T14:00:00Z',
        by: 'Eleni',
      })
      expect(added).toContain('χωρίς ώρα λήξης →')
      expect(added).toContain('Eleni')
    })
  })

  describe('stateRefusal (AC-1, AC-6)', () => {
    it.each([
      [
        'WEATHER_SUPPLEMENT_ALREADY_ON',
        'The harsh weather supplement is already on.',
        'Η προσαύξηση κακοκαιρίας ισχύει ήδη.',
      ],
      [
        'WEATHER_SUPPLEMENT_ALREADY_OFF',
        'The harsh weather supplement is already off.',
        'Η προσαύξηση κακοκαιρίας έχει ήδη σταματήσει.',
      ],
      [
        'WEATHER_SUPPLEMENT_PERCENT_NOT_SET',
        'Set the harsh weather percentage first.',
        'Ορίστε πρώτα το ποσοστό κακοκαιρίας.',
      ],
      [
        'WEATHER_SUPPLEMENT_NOT_FOUND',
        'This harsh weather period was not found.',
        'Αυτή η περίοδος κακοκαιρίας δεν βρέθηκε.',
      ],
    ])('recognizes %s as a state refusal with the spec wording in EN and EL', (code, expectedEn, expectedEl) => {
      const msg = stateRefusal({ code, statusCode: 409 })
      expect(msg).not.toBeNull()
      expect(showMessage(msg!, en)).toBe(expectedEn)
      expect(showMessage(msg!, el)).toBe(expectedEl)
    })

    it('returns null for input errors (END_PAST, NO_SUCH_TIME) and non-state errors', () => {
      expect(stateRefusal({ code: 'WEATHER_SUPPLEMENT_END_PAST', statusCode: 400 })).toBeNull()
      expect(stateRefusal({ code: 'WEATHER_SUPPLEMENT_NO_SUCH_TIME', statusCode: 400 })).toBeNull()
      expect(stateRefusal({ statusCode: 500 })).toBeNull()
      expect(stateRefusal(null)).toBeNull()
      expect(stateRefusal('string-error')).toBeNull()
    })
  })
})
