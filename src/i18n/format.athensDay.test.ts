import { isSameAthensDay } from './format'

// Row 255 (Done when: "dates on old times"): a time of day alone is only clear for today on Greek time.
describe('isSameAthensDay (row 255)', () => {
  const now = new Date('2026-12-13T12:00:00.000Z') // 14:00 in Athens

  it('is true for earlier the same Athens day', () => {
    expect(isSameAthensDay('2026-12-13T08:00:00.000Z', now)).toBe(true)
  })

  it('is false for an offer eight days old', () => {
    expect(isSameAthensDay(new Date(now.getTime() - 8 * 24 * 3_600_000), now)).toBe(false)
  })

  it('counts just after midnight Athens as today, though it is still the day before in UTC', () => {
    // 22:30 UTC on the 12th is 00:30 on the 13th in Athens (UTC+2 in December).
    expect(isSameAthensDay('2026-12-12T22:30:00.000Z', now)).toBe(true)
  })

  it('counts just before midnight Athens as yesterday, though it is the same UTC day as an early UTC time', () => {
    const earlyNow = new Date('2026-12-13T00:30:00.000Z') // 02:30 Athens on the 13th
    // 21:30 UTC on the 12th is 23:30 Athens on the 12th.
    expect(isSameAthensDay('2026-12-12T21:30:00.000Z', earlyNow)).toBe(false)
  })

  it('is false for an empty or invalid value', () => {
    expect(isSameAthensDay(null as unknown as string, now)).toBe(false)
    expect(isSameAthensDay('not a date', now)).toBe(false)
  })
})
