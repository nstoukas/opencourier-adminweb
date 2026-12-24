import {
  buildPayoutPolicyInput,
  policiesToRows,
} from './payoutPolicyForm'
import type { PayoutPolicyFormState, BuiltPayoutPolicies } from './payoutPolicyForm'
import { createI18n } from '@/i18n/createI18n'
import { showMessage } from '@/i18n/shownMessage'

const t = createI18n('en').t
const errorStrings = (result: BuiltPayoutPolicies) =>
  result.ok ? [] : result.errors.map((err) => showMessage(err, t))

// A row as the form holds it: a saved policy has a code, a new one has null (row 390).
const row = (id: string, el: string, en: string, percent = '50', code: string | null = null) => ({
  id,
  code,
  el,
  en,
  percent,
})
const state = (...rows: ReturnType<typeof row>[]): PayoutPolicyFormState => ({ rows, defaultRowId: rows[0]?.id ?? '' })
const built = (form: PayoutPolicyFormState, takenCodes: string[] = []) => {
  const result = buildPayoutPolicyInput(form, takenCodes)
  if (!result.ok) throw new Error(errorStrings(result).join(' | '))
  return result
}
const newCodeFor = (english: string, takenCodes: string[] = []) =>
  Object.keys(built(state(row('r1', 'Όνομα', english)), takenCodes).policies)[0]

describe('payoutPolicyForm utility', () => {
  describe('policiesToRows', () => {
    it('orders rows by percentage descending and sets defaultRowId to the default policy', () => {
      const result = policiesToRows({ FULL: 100, HALF: 50, NONE: 0 }, 'HALF')

      expect(result.rows.map((r) => [r.code, r.percent])).toEqual([
        ['FULL', '100'],
        ['HALF', '50'],
        ['NONE', '0'],
      ])
      expect(result.defaultRowId).toBe(result.rows[1]?.id)
    })

    it('fills the boxes with the saved names', () => {
      const { rows } = policiesToRows({ FULL_COMPENSATION: 100 }, 'FULL_COMPENSATION', {
        FULL_COMPENSATION: { el: 'Όλη η αμοιβή', en: 'All of it' },
      })
      expect(rows[0]).toMatchObject({ el: 'Όλη η αμοιβή', en: 'All of it' })
    })

    it('with none saved: the built in words in both languages', () => {
      const { rows } = policiesToRows(
        { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, NO_COMPENSATION: 0 },
        'FULL_COMPENSATION',
      )
      expect(rows.map((r) => [r.el, r.en])).toEqual([
        ['Πλήρης αποζημίωση', 'Full compensation'],
        ['Μισή αποζημίωση', 'Half compensation'],
        ['Καμία αποζημίωση', 'No compensation'],
      ])
    })

    it('with none saved for another code: English words of the code and an empty Greek box', () => {
      const { rows } = policiesToRows({ QUARTER_COMPENSATION: 25 }, 'QUARTER_COMPENSATION', {})
      expect(rows[0]).toMatchObject({ code: 'QUARTER_COMPENSATION', el: '', en: 'Quarter compensation' })
    })

    it('returns empty rows and empty defaultRowId when policies menu is empty', () => {
      expect(policiesToRows({}, 'FULL')).toEqual({ rows: [], defaultRowId: '' })
      expect(policiesToRows(null, null)).toEqual({ rows: [], defaultRowId: '' })
      expect(policiesToRows(undefined, undefined)).toEqual({ rows: [], defaultRowId: '' })
    })

    it('falls back to the first row id when requested default policy is missing from menu', () => {
      const result = policiesToRows({ A: 10 }, 'MISSING')
      expect(result.rows).toHaveLength(1)
      expect(result.defaultRowId).toBe(result.rows[0]?.id)
    })
  })

  describe('the code a new policy gets (row 390)', () => {
    it('comes from the English name: "Rain" is RAIN, with the names trimmed', () => {
      expect(built(state(row('r1', '  Βροχή ', ' Rain  ', '80')))).toMatchObject({
        policies: { RAIN: 80 },
        names: { RAIN: { el: 'Βροχή', en: 'Rain' } },
        defaultPolicy: 'RAIN',
      })
    })

    it.each([
      ['Rain pay (x2)!', 'RAIN_PAY_X2'],
      ['Café à côté', 'CAFE_A_COTE'],
      ['__storm__', 'STORM'],
      ['Βροχή', 'POLICY'],
      ['!!!', 'POLICY'],
    ])('%s gives %s', (english, code) => {
      expect(newCodeFor(english)).toBe(code)
    })

    it('a taken code gets _2, then _3', () => {
      expect(newCodeFor('Rain', ['RAIN'])).toBe('RAIN_2')
      expect(newCodeFor('Rain', ['RAIN', 'RAIN_2'])).toBe('RAIN_3')
    })

    it('a code another row already has is taken too, and two new rows never share one', () => {
      const saved = built(state(row('r1', 'Παλιά βροχή', 'Old rain', '50', 'RAIN'), row('r2', 'Βροχή', 'Rain', '80')))
      expect(saved.policies).toEqual({ RAIN: 50, RAIN_2: 80 })

      const fresh = built(state(row('r1', 'Ένα', 'Rain!', '50'), row('r2', 'Δύο', 'Rain?', '80')))
      expect(fresh.policies).toEqual({ RAIN: 50, RAIN_2: 80 })
    })

    it('a saved policy keeps its code whatever it is renamed to', () => {
      const result = built(state(row('r1', 'Καταιγίδα', 'Storm', '80', 'RAIN')), ['RAIN'])
      expect(result.policies).toEqual({ RAIN: 80 })
      expect(result.names).toEqual({ RAIN: { el: 'Καταιγίδα', en: 'Storm' } })
      expect(result.defaultPolicy).toBe('RAIN')
    })
  })

  describe('buildPayoutPolicyInput checks', () => {
    const refused = (form: PayoutPolicyFormState) => {
      const result = buildPayoutPolicyInput(form, [])
      expect(result.ok).toBe(false)
      return errorStrings(result)
    }

    it('keeps percentages as numbers, "0" included', () => {
      const result = built(state(row('r1', 'Καμία', 'None', '0', 'NO_COMPENSATION')))
      expect(result.policies).toEqual({ NO_COMPENSATION: 0 })
    })

    it('fails when the rows array is empty', () => {
      expect(refused({ rows: [], defaultRowId: '' })).toContain(
        'Add at least one payout policy. Reassignment cannot run without one.',
      )
    })

    it.each([
      ['the Greek name is empty', '', 'Rain'],
      ['the English name is empty', 'Βροχή', ''],
      ['the Greek name is blank', '   ', 'Rain'],
      ['the English name is blank', 'Βροχή', '   '],
    ])('refuses when %s, naming the row', (_which, el, en) => {
      expect(refused(state(row('r1', 'Πλήρης', 'Full'), row('r2', el, en)))).toEqual([
        'Row 2: a name in Greek and in English is required.',
      ])
    })

    it('words the missing name in Greek', () => {
      const tEl = createI18n('el').t
      const result = buildPayoutPolicyInput(state(row('r1', '', 'Rain')), [])
      expect(result.ok ? [] : result.errors.map((error) => showMessage(error, tEl))).toEqual([
        'Γραμμή 1: χρειάζεται όνομα στα ελληνικά και στα αγγλικά.',
      ])
    })

    it.each([
      ['Greek', row('r1', 'Βροχή', 'Rain'), row('r2', ' βροχή ', 'Storm'), 'Βροχή'],
      ['English', row('r1', 'Βροχή', 'Rain'), row('r2', 'Μπόρα', ' RAIN '), 'Rain'],
    ])('refuses two rows with the same %s name, ignoring case and spaces', (_language, first, second, name) => {
      const errors = refused(state(first, second))
      expect(errors).toHaveLength(1)
      expect(errors[0]?.toLowerCase()).toBe(
        `two policies are both named ${name.toLowerCase()}. policy names must be unique.`,
      )
    })

    it('allows one row to use the same word in both languages, and another row the other language', () => {
      // Greek is compared with Greek and English with English only.
      expect(built(state(row('r1', 'Bonus', 'Bonus'), row('r2', 'Rain', 'Storm'), row('r3', 'Χιόνι', 'Rain'))).ok).toBe(true)
    })

    it.each([
      ['150', 'Row 1: percentage must be a number between 0 and 100.'],
      ['-1', 'Row 1: percentage must be a number between 0 and 100.'],
      ['', 'Row 1: percentage is required.'],
      // Whitespace must not be silently coerced to 0 by Number('   ').
      ['   ', 'Row 1: percentage is required.'],
    ])('refuses the percentage %j', (percent, sentence) => {
      expect(refused(state(row('r1', 'Ένα', 'One', percent)))).toContain(sentence)
    })

    it('fails when defaultRowId does not match any row', () => {
      expect(refused({ rows: [row('r1', 'Ένα', 'One')], defaultRowId: 'gone' })).toContain(
        'Choose which policy is the default.',
      )
    })

    it('reports all the errors together', () => {
      const errors = refused({
        rows: [row('r1', '', '', '150'), row('r2', 'Ένα', 'One')],
        defaultRowId: 'gone',
      })
      expect(errors).toEqual([
        'Row 1: a name in Greek and in English is required.',
        'Row 1: percentage must be a number between 0 and 100.',
        'Choose which policy is the default.',
      ])
    })

    it('preserves codes, percentages, names and the default through a round trip', () => {
      const policies = { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, NO_COMPENSATION: 0 }
      const names = {
        FULL_COMPENSATION: { el: 'Όλη', en: 'All' },
        HALF_COMPENSATION: { el: 'Μισή', en: 'Half' },
        NO_COMPENSATION: { el: 'Καμία', en: 'None' },
      }
      const result = built(policiesToRows(policies, 'HALF_COMPENSATION', names), Object.keys(policies))
      expect(result).toEqual({ ok: true, policies, names, defaultPolicy: 'HALF_COMPENSATION' })
    })
  })
})
