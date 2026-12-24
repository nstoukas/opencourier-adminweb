import { createI18n } from '@/i18n/createI18n'
import { payoutPolicyName } from './payoutPolicyName'

// Row 255 (Done when: "every code worded", FULL_COMPENSATION among the row's examples): a pay policy's name in words.
const en = createI18n('en').t
const el = createI18n('el').t

describe('payoutPolicyName (row 255)', () => {
  it('words the three built in policies in English', () => {
    expect(payoutPolicyName(en, 'FULL_COMPENSATION')).toBe('Full compensation')
    expect(payoutPolicyName(en, 'HALF_COMPENSATION')).toBe('Half compensation')
    expect(payoutPolicyName(en, 'NO_COMPENSATION')).toBe('No compensation')
  })

  it('words the three built in policies in Greek', () => {
    expect(payoutPolicyName(el, 'FULL_COMPENSATION')).toBe('Πλήρης αποζημίωση')
    expect(payoutPolicyName(el, 'HALF_COMPENSATION')).toBe('Μισή αποζημίωση')
    expect(payoutPolicyName(el, 'NO_COMPENSATION')).toBe('Καμία αποζημίωση')
  })

  it('reads a co-op policy written as a code as words, in either language', () => {
    expect(payoutPolicyName(en, 'STORM_RULE')).toBe('Storm rule')
    expect(payoutPolicyName(el, 'STORM_RULE')).toBe('Storm rule')
    expect(payoutPolicyName(en, 'RULE_2026')).toBe('Rule 2026')
  })

  it('keeps a name typed as words exactly as typed', () => {
    expect(payoutPolicyName(en, 'Storm rule')).toBe('Storm rule')
    expect(payoutPolicyName(en, 'Κανόνας καταιγίδας')).toBe('Κανόνας καταιγίδας')
    expect(payoutPolicyName(en, 'Mixed_Case')).toBe('Mixed_Case')
  })

  it('never shows an underscore code for a code shaped name', () => {
    for (const t of [en, el]) {
      for (const name of ['FULL_COMPENSATION', 'HALF_COMPENSATION', 'NO_COMPENSATION', 'STORM_RULE']) {
        expect(payoutPolicyName(t, name)).not.toMatch(/_/)
      }
    }
  })
})

// Row 390: the co-op saves a policy's name in Greek and in English, by its code.
describe('payoutPolicyName with saved names (row 390)', () => {
  const names = {
    RAIN: { el: 'Βροχή', en: 'Rain' },
    FULL_COMPENSATION: { el: 'Όλη η αμοιβή', en: 'All of it' },
  }

  it('shows the saved name in the reader language, over the built in words too', () => {
    expect(payoutPolicyName(el, 'RAIN', names, 'el')).toBe('Βροχή')
    expect(payoutPolicyName(en, 'RAIN', names, 'en')).toBe('Rain')
    expect(payoutPolicyName(el, 'FULL_COMPENSATION', names, 'el')).toBe('Όλη η αμοιβή')
    expect(payoutPolicyName(en, 'FULL_COMPENSATION', names, 'en')).toBe('All of it')
  })

  it('reads as before for a policy with no saved name', () => {
    expect(payoutPolicyName(el, 'HALF_COMPENSATION', names, 'el')).toBe('Μισή αποζημίωση')
    expect(payoutPolicyName(en, 'STORM_RULE', names, 'en')).toBe('Storm rule')
  })
})
