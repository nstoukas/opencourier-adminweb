import { LEG_ID, BARE_ID, QUOTE_ID, SPLIT_REFERENCE } from '../../test-utils/machineIds'
import fs from 'fs'
import path from 'path'
import {
  DELIVERY_FEE_NOTE_KEY,
  reasonText,
  greekReason,
  orderLabel,
  adminOrderLabel,
  billLabel,
  waivedText,
} from './chargeWording'
import type { PartnerChargeLineDto } from '@/backend-admin-sdk'
import { createI18n } from '@/i18n/createI18n'
import { en } from '@/i18n/resources/en'

const tEnglish = createI18n('en').t

describe('chargeWording (spec 0036, AC-3)', () => {
  describe('DELIVERY_FEE_NOTE_KEY and en.charges.deliveryFeeNote', () => {
    it('matches the exact required wording from spec 0036', () => {
      expect(DELIVERY_FEE_NOTE_KEY).toBe('charges.deliveryFeeNote')
      expect(en.charges.deliveryFeeNote).toBe('Delivery fees are paid by customers and never appear here.')
    })
  })

  describe('reasonText', () => {
    it('returns "Cancelled after a rider accepted" for CANCELLATION', () => {
      expect(reasonText(tEnglish, { reason: 'CANCELLATION', waitMinutes: null, removalLabel: null })).toBe(
        'Cancelled after a rider accepted'
      )
    })

    it('returns "Rider kept waiting, N min past the agreed ready time" for WAITING with minutes', () => {
      expect(reasonText(tEnglish, { reason: 'WAITING', waitMinutes: 12, removalLabel: null })).toBe(
        'Rider kept waiting, 12 min past the agreed ready time'
      )
      expect(reasonText(tEnglish, { reason: 'WAITING', waitMinutes: 1, removalLabel: null })).toBe(
        'Rider kept waiting, 1 min past the agreed ready time'
      )
    })

    it('returns "Rider kept waiting past the agreed ready time" for WAITING without minutes (null)', () => {
      expect(reasonText(tEnglish, { reason: 'WAITING', waitMinutes: null, removalLabel: null })).toBe(
        'Rider kept waiting past the agreed ready time'
      )
    })

    it('returns "Rider taken off the order: <label>" for REMOVAL with label', () => {
      expect(
        reasonText(tEnglish, { reason: 'REMOVAL', waitMinutes: null, removalLabel: 'Moped breakdown' })
      ).toBe('Rider taken off the order: Moped breakdown')
    })

    it('handles REMOVAL with null label without trailing space', () => {
      expect(reasonText(tEnglish, { reason: 'REMOVAL', waitMinutes: null, removalLabel: null })).toBe(
        'Rider taken off the order:'
      )
    })

    it('falls back to String(reason) for an unknown reason', () => {
      expect(reasonText(tEnglish, { reason: 'SOMETHING_ELSE' as any, waitMinutes: null, removalLabel: null })).toBe(
        'SOMETHING_ELSE'
      )
    })
  })

  describe('orderLabel and adminOrderLabel (decision 109.5)', () => {
    const lineWithRef = {
      orderReference: 'R32-1',
      deliveryId: 'del-abcdef123456',
    }
    const lineWithoutRef = {
      orderReference: null,
      deliveryId: 'del-abcdef123456',
    }
    const lineWithBlankRef = {
      orderReference: '   ',
      deliveryId: 'del-abcdef123456',
    }

    it('orderLabel returns orderReference when present, else last 6 characters of deliveryId', () => {
      expect(orderLabel(lineWithRef)).toBe('R32-1')
      expect(orderLabel(lineWithoutRef)).toBe('123456')
      expect(orderLabel(lineWithBlankRef)).toBe('123456')
    })

    it('adminOrderLabel returns "reference · shortId" when reference present, else shortId alone', () => {
      expect(adminOrderLabel(lineWithRef)).toBe('R32-1 · 123456')
      expect(adminOrderLabel(lineWithoutRef)).toBe('123456')
      expect(adminOrderLabel(lineWithBlankRef)).toBe('123456')
    })
  })

  describe('billLabel', () => {
    it('returns the reference when present and non-empty', () => {
      expect(billLabel(tEnglish, { reference: 'INV-42', createdAt: '2026-11-18T12:05:00Z' })).toBe('INV-42')
      expect(billLabel(tEnglish, { reference: '  ΤΠΥ 99  ', createdAt: '2026-11-18T12:05:00Z' })).toBe('ΤΠΥ 99')
    })

    it('returns "Billed DD/MM/YYYY HH:mm" in Athens time when reference is null or blank', () => {
      // 2026-11-18 12:05:00 UTC = 14:05 Athens time
      expect(billLabel(tEnglish, { reference: null, createdAt: '2026-11-18T12:05:00Z' })).toBe('Billed 18/11/2026 14:05')
      expect(billLabel(tEnglish, { reference: '   ', createdAt: '2026-11-18T12:05:00Z' })).toBe('Billed 18/11/2026 14:05')
    })
  })

  describe('AC-3 wording scan: no "fee" or "delivery price" in fixed English strings', () => {
    it('ensures no fixed reason string contains "fee" or "delivery price"', () => {
      const sampleReasons: Pick<PartnerChargeLineDto, 'reason' | 'waitMinutes' | 'removalLabel'>[] = [
        { reason: 'CANCELLATION', waitMinutes: null, removalLabel: null },
        { reason: 'WAITING', waitMinutes: 10, removalLabel: null },
        { reason: 'WAITING', waitMinutes: null, removalLabel: null },
        { reason: 'REMOVAL', waitMinutes: null, removalLabel: 'Incident' },
      ]

      for (const sample of sampleReasons) {
        const text = reasonText(tEnglish, sample)
        expect(text).not.toMatch(/\bfee\b/i)
        expect(text).not.toMatch(/delivery price/i)
      }
    })

    it('scans chargeWording.ts source file for "fee" and "delivery price", allowing only DELIVERY_FEE_NOTE_KEY', () => {
      const filePath = path.resolve(__dirname, 'chargeWording.ts')
      const source = fs.readFileSync(filePath, 'utf-8')

      // Split lines, ignoring comments (lines starting with //)
      const lines = source.split('\n')
      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
          continue
        }
        if (trimmed.includes('DELIVERY_FEE_NOTE_KEY =')) {
          continue
        }
        // No other code line may mention "fee" or "delivery price"
        expect(trimmed).not.toMatch(/\bfee\b/i)
        expect(trimmed).not.toMatch(/delivery price/i)
      }
    })
  })

  describe('no "fee" in charges UI strings (spec 0036, AC-3 constraint)', () => {
    it('ensures no charges component or wording file mentions "fee" outside DELIVERY_FEE_NOTE_KEY', () => {
      const chargesDir = path.resolve(__dirname)
      const files = fs.readdirSync(chargesDir)

      const feeRegex = /\bfee\b|\bfees\b/i

      for (const file of files) {
        // Skip test files, types, and CSV logic where column names might differ
        if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue

        const filePath = path.join(chargesDir, file)
        const stat = fs.statSync(filePath)
        if (!stat.isFile()) continue

        let content = fs.readFileSync(filePath, 'utf-8')

        // Remove the exact allowed DELIVERY_FEE_NOTE_KEY constant definition and comments
        content = content.replace(/DELIVERY_FEE_NOTE_KEY\s*=\s*['"`].*?['"`]/g, '')
        // Strip block and line comments to avoid false alarms in documentation comments
        content = content.replace(/\/\*[\s\S]*?\*\//g, '')
        content = content.replace(/\/\/.*/g, '')

        const matches = content.match(feeRegex)
        expect(matches).toBeNull()
      }
    })
  })

  describe('no "fee" in the English charges words (spec 0054 moved the strings to src/i18n/resources/en/charges.ts)', () => {
    it('only deliveryFeeNote may say "fee" or "delivery price"', () => {
      const filePath = path.resolve(__dirname, '../../i18n/resources/en/charges.ts')
      const source = fs.readFileSync(filePath, 'utf-8')
      for (const line of source.split('\n')) {
        const trimmed = line.trim()
        if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue
        if (trimmed.startsWith('deliveryFeeNote:')) continue
        expect(trimmed).not.toMatch(/\bfee\b|\bfees\b/i)
        expect(trimmed).not.toMatch(/delivery price/i)
      }
    })
  })
})

// Row 388: a removal reason has a Greek label beside the English one.
describe('removal reason labels (row 388)', () => {
  const tGreek = createI18n('el').t
  const line = (removalLabelEl?: string | null, removalLabel: string | null = 'Moped breakdown') => ({
    reason: 'REMOVAL' as const,
    waitMinutes: null,
    removalLabel,
    ...(removalLabelEl === undefined ? {} : { removalLabelEl }),
  })

  it('English ends in the English label and Greek in the Greek one', () => {
    const both = line('Βλάβη μηχανής')
    expect(reasonText(tEnglish, both)).toBe('Rider taken off the order: Moped breakdown')
    expect(reasonText(tGreek, both)).toMatch(/: Βλάβη μηχανής$/)
    expect(reasonText(tGreek, both)).not.toContain('Moped breakdown')
  })

  it('the Greek documents use the Greek label whatever the translator passed for the reader', () => {
    expect(greekReason(tGreek, line('Βλάβη μηχανής'))).toMatch(/: Βλάβη μηχανής$/)
  })

  it.each([
    ['null', null],
    ['empty', ''],
    ['missing (an older server)', undefined],
  ])('a Greek label that is %s falls back to the English one', (_name, labelEl) => {
    expect(reasonText(tGreek, line(labelEl))).toMatch(/: Moped breakdown$/)
    expect(greekReason(tGreek, line(labelEl))).toMatch(/: Moped breakdown$/)
  })

  it('with neither label there is no trailing space', () => {
    for (const text of [reasonText(tGreek, line(null, null)), greekReason(tGreek, line(null, null))]) {
      expect(text).toMatch(/:$/)
    }
  })
})

// Row 397: the bill statement and the CSV use orderLabel, the admin pages adminOrderLabel.
describe('charge lines have no machine made id (row 397)', () => {
  it.each([
    [SPLIT_REFERENCE, LEG_ID, 'T358-B · nxykvk', 'T358-B · nxykvk'],
    [QUOTE_ID, BARE_ID, 'q2w3er', 'q2w3er'],
    ['ORD-1', LEG_ID, 'ORD-1', 'ORD-1 · nxykvk'],
    [null, BARE_ID, 'q2w3er', 'q2w3er'],
  ])('%s', (orderReference, deliveryId, printed, onAdmin) => {
    expect(orderLabel({ orderReference, deliveryId })).toBe(printed)
    expect(adminOrderLabel({ orderReference, deliveryId })).toBe(onAdmin)
  })
})

// Spec 0110 (AC-11, AC-15): a dispatcher is never sent waiveReason (undefined) and must never see "(text erased)",
// whereas an admin whose charge's reason was erased (null) does see "(text erased)".
describe('waivedText (spec 0110, AC-11, AC-15)', () => {
  const tGreek = createI18n('el').t
  const when = '21/12/2026 12:00'

  it('omits reason and never shows "(text erased)" when waiveReason is undefined (dispatcher / WaitChargesCard)', () => {
    const enText = waivedText(tEnglish, { waivedByLabel: 'Maria P.' }, when)
    expect(enText).toBe('Waived by Maria P., 21/12/2026 12:00')
    expect(enText).not.toContain('(text erased)')

    const elText = waivedText(tGreek, { waivedByLabel: 'Maria P.' }, when)
    expect(elText).toBe('Η χρέωση αναιρέθηκε από Maria P., 21/12/2026 12:00')
    expect(elText).not.toContain('(το κείμενο διαγράφηκε)')
  })

  it('shows "(text erased)" when waiveReason is null (admin after retention/erasure)', () => {
    expect(waivedText(tEnglish, { waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
      'Waived by Nikos K., 21/12/2026 12:00: (text erased)'
    )
    expect(waivedText(tGreek, { waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
      'Η χρέωση αναιρέθηκε από Nikos K., 21/12/2026 12:00: (το κείμενο διαγράφηκε)'
    )
  })

  it('shows the reason when present and uses an em dash when waivedByLabel is missing', () => {
    expect(waivedText(tEnglish, { waivedByLabel: 'Eleni D.', waiveReason: 'Wrong charge' }, when)).toBe(
      'Waived by Eleni D., 21/12/2026 12:00: Wrong charge'
    )
    expect(waivedText(tGreek, { waivedByLabel: null, waiveReason: 'Λάθος χρέωση' }, when)).toBe(
      'Η χρέωση αναιρέθηκε από —, 21/12/2026 12:00: Λάθος χρέωση'
    )
    expect(waivedText(tEnglish, { waivedByLabel: null }, when)).toBe('Waived by —, 21/12/2026 12:00')
  })

  // Both lines appear on the restaurant month page, so Greek must distinguish a waived charge from an undone bill.
  it('in Greek, never uses the same sentence as an undone bill for the same name and time', () => {
    const name = 'Maria P.'
    const reason = 'Λάθος χρέωση'

    expect(waivedText(tGreek, { waivedByLabel: name }, when)).not.toBe(
      tGreek('charges.partnerMonth.undoneByNoReason', { name, when })
    )
    expect(waivedText(tGreek, { waivedByLabel: name, waiveReason: reason }, when)).not.toBe(
      tGreek('charges.partnerMonth.undoneBy', { name, when, reason })
    )
    expect(waivedText(tGreek, { waivedByLabel: name, waiveReason: null }, when)).not.toBe(
      tGreek('charges.partnerMonth.undoneBy', { name, when, reason: tGreek('common.textErased') })
    )
  })
})

// Row 420 (spec 0110): a split leg charge from an undone bill is waived by the app (LEG_ENDED) with no admin and no reason.
describe('waivedText for split leg ended (row 420, spec 0110)', () => {
  const tGreek = createI18n('el').t
  const when = '21/12/2026 12:00'

  it('says the app waived it with time and leg-ended wording in English and Greek when waivedCause is LEG_ENDED (null name and reason)', () => {
    const legEnded = { waivedCause: 'LEG_ENDED' as const, waivedByLabel: null, waiveReason: null }

    const enText = waivedText(tEnglish, legEnded, when)
    expect(enText).toBe('Waived by the app, 21/12/2026 12:00: this leg ended with no rider to pay')
    expect(enText).not.toContain('—')
    expect(enText).not.toContain('(text erased)')

    const elText = waivedText(tGreek, legEnded, when)
    expect(elText).toBe('Η χρέωση αναιρέθηκε από την εφαρμογή, 21/12/2026 12:00: δεν έμεινε διανομέας σε αυτό το σκέλος')
    expect(elText).not.toContain('—')
    expect(elText).not.toContain('(το κείμενο διαγράφηκε)')
    // Must stay distinct from an undone bill sentence in Greek.
    expect(elText).not.toBe(tGreek('charges.partnerMonth.undoneByNoReason', { name: '—', when }))
  })

  it('uses the same app-waived wording when waiveReason is undefined (reader not sent the reason)', () => {
    // Both explicit undefined and omitted keys represent a reader who is not sent waiveReason.
    const cases = [
      { waivedCause: 'LEG_ENDED' as const, waivedByLabel: null, waiveReason: undefined },
      { waivedCause: 'LEG_ENDED' as const, waivedByLabel: null },
      { waivedCause: 'LEG_ENDED' as const },
    ]

    for (const charge of cases) {
      const enText = waivedText(tEnglish, charge, when)
      expect(enText).toBe('Waived by the app, 21/12/2026 12:00: this leg ended with no rider to pay')
      expect(enText).not.toContain('—')
      expect(enText).not.toContain('(text erased)')

      const elText = waivedText(tGreek, charge, when)
      expect(elText).toBe(
        'Η χρέωση αναιρέθηκε από την εφαρμογή, 21/12/2026 12:00: δεν έμεινε διανομέας σε αυτό το σκέλος'
      )
      expect(elText).not.toContain('—')
      expect(elText).not.toContain('(το κείμενο διαγράφηκε)')
    }
  })

  it.each(['ADMIN', 'CORRECTION'] as const)(
    'keeps admin/correction wording as before when waivedCause is %s (name, time, reason, and "text erased" when null)',
    (waivedCause) => {
      const enWithReason = waivedText(tEnglish, { waivedCause, waivedByLabel: 'Eleni D.', waiveReason: 'Wrong charge' }, when)
      expect(enWithReason).toBe('Waived by Eleni D., 21/12/2026 12:00: Wrong charge')
      expect(enWithReason).not.toContain('Waived by the app')

      const elWithReason = waivedText(tGreek, { waivedCause, waivedByLabel: 'Eleni D.', waiveReason: 'Λάθος χρέωση' }, when)
      expect(elWithReason).toBe('Η χρέωση αναιρέθηκε από Eleni D., 21/12/2026 12:00: Λάθος χρέωση')
      expect(elWithReason).not.toContain('από την εφαρμογή')

      expect(waivedText(tEnglish, { waivedCause, waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
        'Waived by Nikos K., 21/12/2026 12:00: (text erased)'
      )
      expect(waivedText(tGreek, { waivedCause, waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
        'Η χρέωση αναιρέθηκε από Nikos K., 21/12/2026 12:00: (το κείμενο διαγράφηκε)'
      )

      // When a reader is not sent the reason, ADMIN/CORRECTION still omits it without "(text erased)".
      expect(waivedText(tEnglish, { waivedCause, waivedByLabel: 'Maria P.', waiveReason: undefined }, when)).toBe(
        'Waived by Maria P., 21/12/2026 12:00'
      )
      expect(waivedText(tGreek, { waivedCause, waivedByLabel: 'Maria P.', waiveReason: undefined }, when)).toBe(
        'Η χρέωση αναιρέθηκε από Maria P., 21/12/2026 12:00'
      )

      // Even if both name and reason are null, ADMIN/CORRECTION must never masquerade as LEG_ENDED.
      expect(waivedText(tEnglish, { waivedCause, waivedByLabel: null, waiveReason: null }, when)).toBe(
        'Waived by —, 21/12/2026 12:00: (text erased)'
      )
      expect(waivedText(tGreek, { waivedCause, waivedByLabel: null, waiveReason: null }, when)).toBe(
        'Η χρέωση αναιρέθηκε από —, 21/12/2026 12:00: (το κείμενο διαγράφηκε)'
      )
    }
  )

  it.each([
    ['omitted (undefined)', undefined],
    ['null', null],
  ] as const)(
    'reads as before when the server sends no waivedCause (%s)',
    (_label, waivedCause) => {
      const base = waivedCause === undefined ? {} : { waivedCause }

      expect(waivedText(tEnglish, { ...base, waivedByLabel: 'Maria P.', waiveReason: 'Old server' }, when)).toBe(
        'Waived by Maria P., 21/12/2026 12:00: Old server'
      )
      expect(waivedText(tGreek, { ...base, waivedByLabel: 'Maria P.', waiveReason: 'Παλιός διακομιστής' }, when)).toBe(
        'Η χρέωση αναιρέθηκε από Maria P., 21/12/2026 12:00: Παλιός διακομιστής'
      )

      expect(waivedText(tEnglish, { ...base, waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
        'Waived by Nikos K., 21/12/2026 12:00: (text erased)'
      )
      expect(waivedText(tGreek, { ...base, waivedByLabel: 'Nikos K.', waiveReason: null }, when)).toBe(
        'Η χρέωση αναιρέθηκε από Nikos K., 21/12/2026 12:00: (το κείμενο διαγράφηκε)'
      )

      expect(waivedText(tEnglish, { ...base, waivedByLabel: 'Maria P.' }, when)).toBe(
        'Waived by Maria P., 21/12/2026 12:00'
      )

      // Missing waivedCause with null name and null reason must not be mistaken for LEG_ENDED.
      expect(waivedText(tEnglish, { ...base, waivedByLabel: null, waiveReason: null }, when)).toBe(
        'Waived by —, 21/12/2026 12:00: (text erased)'
      )
      expect(waivedText(tGreek, { ...base, waivedByLabel: null, waiveReason: null }, when)).toBe(
        'Η χρέωση αναιρέθηκε από —, 21/12/2026 12:00: (το κείμενο διαγράφηκε)'
      )
    }
  )
})
