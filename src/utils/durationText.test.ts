import { createI18n } from '@/i18n/createI18n'
import { minutesWaiting } from '@/modules/deliveries/utils/offer'
import { minutesText } from './durationText'

// Row 255 (Done when: "durations in days and hours"): a wait reads in minutes up to an hour, in hours and
// minutes up to a day, and in days and hours beyond, in both languages, never as "57117 min".
const en = createI18n('en').t
const el = createI18n('el').t

describe('minutesText (row 255: durations in days and hours)', () => {
  it.each([
    [0, '0 min'],
    [1, '1 min'],
    [45, '45 min'],
    [59, '59 min'],
  ])('under an hour, %i minutes reads "%s"', (minutes, text) => {
    expect(minutesText(minutes, en)).toBe(text)
  })

  it.each([
    [60, '1 h 00 min'],
    [307, '5 h 07 min'],
    [317, '5 h 17 min'],
    [1439, '23 h 59 min'],
  ])('from an hour to a day, %i minutes reads "%s" (minutes two digits)', (minutes, text) => {
    expect(minutesText(minutes, en)).toBe(text)
  })

  it.each([
    [1440, '1 d 0 h'],
    [1500, '1 d 1 h'],
    [57117, '39 d 15 h'],
  ])('a day or more, %i minutes reads "%s"', (minutes, text) => {
    expect(minutesText(minutes, en)).toBe(text)
  })

  it('reads in Greek too: λεπτά under an hour, ώρ./λεπ. under a day, ημ./ώρ. beyond', () => {
    expect(minutesText(1, el)).toBe('1 λεπτό')
    expect(minutesText(45, el)).toBe('45 λεπτά')
    expect(minutesText(307, el)).toBe('5 ώρ. 07 λεπ.')
    expect(minutesText(57117, el)).toBe('39 ημ. 15 ώρ.')
  })

  it('never shows a raw count of minutes over an hour, in either language', () => {
    for (const t of [en, el]) {
      expect(minutesText(57117, t)).not.toContain('57117')
      expect(minutesText(11430, t)).not.toContain('11430')
      expect(minutesText(90, t)).not.toContain('90')
    }
  })

  it('rounds a fraction down and a negative wait up to zero', () => {
    expect(minutesText(59.9, en)).toBe('59 min')
    expect(minutesText(-5, en)).toBe('0 min')
  })
})

describe('minutesWaiting (row 255: the list and offer card use the same words)', () => {
  const now = new Date('2026-12-13T12:00:00.000Z')
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000)

  it('past an hour reads in hours, past a day in days, in English and Greek', () => {
    expect(minutesWaiting(ago(45), now, en)).toBe('45 min')
    expect(minutesWaiting(ago(307), now, en)).toBe('5 h 07 min')
    expect(minutesWaiting(ago(57117), now, en)).toBe('39 d 15 h')
    expect(minutesWaiting(ago(307), now, el)).toBe('5 ώρ. 07 λεπ.')
    expect(minutesWaiting(ago(57117), now, el)).toBe('39 ημ. 15 ώρ.')
  })

  it('still says under a minute for a fresh wait', () => {
    expect(minutesWaiting(new Date(now.getTime() - 10_000), now, en)).toBe('under 1 min')
  })
})
