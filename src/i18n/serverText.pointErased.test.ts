// Spec 0078 (AC-5, decision 46.4): once a customer is erased, the record of a moved pin keeps its metres, its outcome
// and who moved it, but not the two points. The server empties them and sets `pointErased`; the app words the gap
// "(erased)" / «(διαγράφηκε)» instead of showing "from  to ".
// The parity check reads the backend beside this repo (or OPENCOURIER_BACKEND_DIR; REQUIRE_BACKEND=1 makes absence a failure).
import fs from 'fs'
import path from 'path'
import { getBackendPaths, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { createI18n } from './createI18n'
import { eventMessageText } from './serverText'

const en = createI18n('en')
const el = createI18n('el')

// What the backend leaves in the two pin codes after an erase (its customer-erasing.ts: from and to become '').
const CODES = {
  DROPOFF_MOVED_BY_RIDER: { metres: 42, from: '', to: '', outcome: 'UPDATED', pointErased: true },
  DROPOFF_MOVED_BY_RESTAURANT: { metres: 42, from: '', to: '', pointErased: true },
}

const textOf = (i18n: typeof en, messageCode: string, messageParams: Record<string, unknown>) =>
  eventMessageText(i18n, {
    message: 'the stored English sentence',
    messageCode,
    messageParams,
    eventSource: 'OPENCOURIER',
  } as never)

describe('a moved pin whose points are erased (spec 0078)', () => {
  it.each(Object.entries(CODES))('%s reads "from (erased) to (erased)" in English', (code, params) => {
    const { text, recordedInEnglish } = textOf(en, code, params)
    expect(text).toContain('moved 42 m')
    expect(text).toContain('from (erased) to (erased)')
    expect(recordedInEnglish).toBe(false)
  })

  it.each(Object.entries(CODES))('%s says «(διαγράφηκε)» twice, and no English, in Greek', (code, params) => {
    const { text } = textOf(el, code, params)
    expect(text).toContain('42')
    expect(text?.match(/\(διαγράφηκε\)/g)).toHaveLength(2)
    expect(text).not.toContain('erased')
  })

  it('never shows a point that is still in the values once pointErased is set', () => {
    // A record half cleaned must not give the door away.
    const { text } = textOf(en, 'DROPOFF_MOVED_BY_RESTAURANT', {
      metres: 42,
      from: '39.36112, 22.94271',
      to: '39.36140, 22.94301',
      pointErased: true,
    })
    expect(text).not.toMatch(/39\.36|22\.94/)
    expect(text).toContain('from (erased) to (erased)')
  })

  it.each([['no flag', {}], ['pointErased false', { pointErased: false }]])(
    'keeps both points while the customer is held (%s)',
    (_name, flag) => {
      const held = { metres: 42, from: '39.36112, 22.94271', to: '39.36140, 22.94301', ...flag }
      for (const i18n of [en, el]) {
        const { text } = textOf(i18n, 'DROPOFF_MOVED_BY_RESTAURANT', held)
        expect(text).toContain('39.36112, 22.94271')
        expect(text).toContain('39.36140, 22.94301')
        expect(text).not.toMatch(/erased|διαγράφηκε/)
      }
    }
  )
})

const backendPaths = getBackendPaths()
if (backendPaths.shouldSkip) warnBackendAbsentOnce(backendPaths.backendDir, 'the erased point wording check (spec 0078)')
const describeBackend = backendPaths.shouldSkip ? describe.skip : describe

describeBackend('the same words as the backend (its src/localization/translate.ts)', () => {
  it('uses the backend\'s ERASED_POINT words in both languages', () => {
    const source = fs.readFileSync(path.join(backendPaths.backendDir, 'src/localization/translate.ts'), 'utf-8')
    const found = source.match(/ERASED_POINT[^=]*=\s*\{\s*el:\s*'([^']+)',\s*en:\s*'([^']+)'\s*\}/)
    expect(found).not.toBeNull()
    const [, greek = '', english = ''] = found as RegExpMatchArray
    expect(textOf(en, 'DROPOFF_MOVED_BY_RESTAURANT', CODES.DROPOFF_MOVED_BY_RESTAURANT).text).toContain(
      `from ${english} to ${english}`
    )
    expect(textOf(el, 'DROPOFF_MOVED_BY_RESTAURANT', CODES.DROPOFF_MOVED_BY_RESTAURANT).text?.split(greek)).toHaveLength(3)
  })
})
