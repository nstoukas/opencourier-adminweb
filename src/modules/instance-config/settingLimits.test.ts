// Row 252: the settings page checks every number setting's limits before saving. These tests hold the
// page's table (`SETTING_LIMITS`) and its check (`limitProblem`) to what was asked: the backend's own rules
// table (`NUMERIC_SETTING_RULES` in opencourier-backend, with each min and max read from `src/constants.ts`),
// both ways, and the backend's order of checks, worded in English and Greek.
//
// The parity and table walk parts read the backend beside this repo (or OPENCOURIER_BACKEND_DIR), as the
// other copy checks do (src/test-utils/backendCopies.ts), and skip with a warning when it is absent.
import fs from 'fs'
import path from 'path'
import ts from 'typescript'
import type { TFunction } from 'i18next'
import { createI18n } from '@/i18n/createI18n'
import { getBackendPaths, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { SETTING_LIMITS, boxBounds, limitProblem, rangeText, type SettingLimit } from './settingLimits'
import { SETTINGS, type SettingKey } from './settingsDiff'

const en = createI18n('en').t as TFunction
const el = createI18n('el').t as TFunction

// ---------------------------------------------------------------------------------------------------
// Reading the backend's rules table with the TypeScript compiler API. Anything the reader cannot read
// fails by name: a value skipped is the one way a copy check passes wrongly.
// ---------------------------------------------------------------------------------------------------

type BackendRule = {
  key: string
  whyZeroIsRefused: string | null
  mustBeWholeCents: boolean
  mustBeInteger: boolean
  min?: number
  max?: number
  zeroSwitchesOff?: string
}

function parse(filePath: string): ts.SourceFile {
  if (!fs.existsSync(filePath)) throw new Error(`Backend file not found: ${filePath}`)
  return ts.createSourceFile(path.basename(filePath), fs.readFileSync(filePath, 'utf-8'), ts.ScriptTarget.Latest, true)
}

function unwrap(node: ts.Expression): ts.Expression {
  let current = node
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression
  }
  return current
}

// Evaluates a number written as a literal, a negative literal, a sum or product of those, or a name of an
// earlier constant.
function numberOf(node: ts.Expression, known: Record<string, number>, where: string): number {
  const n = unwrap(node)
  if (ts.isNumericLiteral(n)) return Number(n.text.replace(/_/g, ''))
  if (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.MinusToken) return -numberOf(n.operand, known, where)
  if (ts.isIdentifier(n)) {
    if (!(n.text in known)) throw new Error(`${where}: unknown constant ${n.text}`)
    return known[n.text] as number
  }
  if (ts.isBinaryExpression(n)) {
    const a = numberOf(n.left, known, where)
    const b = numberOf(n.right, known, where)
    switch (n.operatorToken.kind) {
      case ts.SyntaxKind.PlusToken:
        return a + b
      case ts.SyntaxKind.MinusToken:
        return a - b
      case ts.SyntaxKind.AsteriskToken:
        return a * b
    }
  }
  throw new Error(`${where}: cannot read the number ${n.getText()}`)
}

// Every top level numeric `const` in the backend's src/constants.ts.
function readBackendConstants(constantsPath: string): Record<string, number> {
  const known: Record<string, number> = {}
  for (const stmt of parse(constantsPath).statements) {
    if (!ts.isVariableStatement(stmt)) continue
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
      try {
        known[decl.name.text] = numberOf(decl.initializer, known, constantsPath)
      } catch {
        // not a number: the rules table never names it, and if it does the rule's own read fails by name
      }
    }
  }
  return known
}

function readBackendRules(servicePath: string, constants: Record<string, number>): BackendRule[] {
  for (const stmt of parse(servicePath).statements) {
    if (!ts.isVariableStatement(stmt)) continue
    for (const decl of stmt.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || decl.name.text !== 'NUMERIC_SETTING_RULES' || !decl.initializer) continue
      const array = unwrap(decl.initializer)
      if (!ts.isArrayLiteralExpression(array)) throw new Error('NUMERIC_SETTING_RULES is not an array literal')
      return array.elements.map((element, index) => {
        const object = unwrap(element as ts.Expression)
        if (!ts.isObjectLiteralExpression(object)) throw new Error(`NUMERIC_SETTING_RULES[${index}] is not an object`)
        const rule: BackendRule = { key: '', whyZeroIsRefused: null, mustBeWholeCents: false, mustBeInteger: false }
        let sawWhy = false
        for (const property of object.properties) {
          if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) {
            throw new Error(`NUMERIC_SETTING_RULES[${index}]: cannot read ${property.getText()}`)
          }
          const name = property.name.text
          const value = unwrap(property.initializer)
          const where = `NUMERIC_SETTING_RULES[${index}].${name}`
          const text = () => {
            if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) return value.text
            throw new Error(`${where}: not a string`)
          }
          const flag = () => {
            if (value.kind === ts.SyntaxKind.TrueKeyword) return true
            if (value.kind === ts.SyntaxKind.FalseKeyword) return false
            throw new Error(`${where}: not true or false`)
          }
          switch (name) {
            case 'key':
              rule.key = text()
              break
            case 'whyZeroIsRefused':
              sawWhy = true
              rule.whyZeroIsRefused = value.kind === ts.SyntaxKind.NullKeyword ? null : text()
              break
            case 'mustBeWholeCents':
              rule.mustBeWholeCents = flag()
              break
            case 'mustBeInteger':
              rule.mustBeInteger = flag()
              break
            case 'min':
              rule.min = numberOf(value, constants, where)
              break
            case 'max':
              rule.max = numberOf(value, constants, where)
              break
            case 'zeroSwitchesOff':
              rule.zeroSwitchesOff = text()
              break
            default:
              // A new kind of rule in the backend must reach this copy too: fail rather than ignore it.
              throw new Error(`${where}: a rule field this test does not know`)
          }
        }
        if (!rule.key || !sawWhy) throw new Error(`NUMERIC_SETTING_RULES[${index}] has no key or no whyZeroIsRefused`)
        return rule
      })
    }
  }
  throw new Error(`NUMERIC_SETTING_RULES not found in ${servicePath}`)
}

// The backend's check loop (instance-config.domain.service.ts, the `for (const rule of NUMERIC_SETTING_RULES)`
// loop), as the oracle: the first refusal it would send for a value, or null when it saves it.
type Refusal =
  | { code: 'notNumber' | 'negative' | 'wholeCents' | 'wholeNumber' | 'zeroRefused' }
  | { code: 'min'; min: number }
  | { code: 'minOrOff'; min: number }
  | { code: 'max'; max: number }

function backendRefusal(rule: BackendRule, value: number): Refusal | null {
  if (!Number.isFinite(value)) return { code: 'notNumber' }
  if (value < 0) return { code: 'negative' }
  if (rule.mustBeWholeCents && !Number.isInteger(value)) return { code: 'wholeCents' }
  if (rule.mustBeInteger && !Number.isInteger(value)) return { code: 'wholeNumber' }
  if (value === 0 && rule.whyZeroIsRefused !== null) return { code: 'zeroRefused' }
  if (value === 0 && rule.zeroSwitchesOff !== undefined) return null
  if (rule.min !== undefined && value < rule.min) {
    return rule.zeroSwitchesOff !== undefined ? { code: 'minOrOff', min: rule.min } : { code: 'min', min: rule.min }
  }
  if (rule.max !== undefined && value > rule.max) return { code: 'max', max: rule.max }
  return null
}

// The sentence the page must show for a refusal: the backend's English sentence with the setting's label in
// place of its key, and its Greek counterpart. `why` and `off` are the page's own words for the setting.
function expectedSentence(language: 'en' | 'el', label: string, key: string, refusal: Refusal): string {
  const t = language === 'en' ? en : el
  const why = t(`settings.limits.zeroWhy.${key}`)
  const off = t(`settings.limits.off.${key}`)
  if (language === 'en') {
    switch (refusal.code) {
      case 'notNumber':
        return `${label} must be a number`
      case 'negative':
        return `${label} cannot be negative`
      case 'wholeCents':
        return `${label} must be a whole number of cents`
      case 'wholeNumber':
        return `${label} must be a whole number`
      case 'zeroRefused':
        return `${label} cannot be 0: ${why}`
      case 'min':
        return `${label} must be ${refusal.min} or more`
      case 'minOrOff':
        return `${label} must be ${refusal.min} or more, or 0 to switch ${off} off`
      case 'max':
        return `${label} must be ${refusal.max} or less`
    }
  }
  switch (refusal.code) {
    case 'notNumber':
      return `${label}: πρέπει να είναι αριθμός`
    case 'negative':
      return `${label}: δεν μπορεί να είναι αρνητικό`
    case 'wholeCents':
      return `${label}: πρέπει να είναι ακέραιος αριθμός λεπτών`
    case 'wholeNumber':
      return `${label}: πρέπει να είναι ακέραιος αριθμός`
    case 'zeroRefused':
      return `${label}: δεν μπορεί να είναι 0, γιατί ${why}`
    case 'min':
      return `${label}: τουλάχιστον ${refusal.min}`
    case 'minOrOff':
      return `${label}: τουλάχιστον ${refusal.min}, ή 0 για να κλείσει ${off}`
    case 'max':
      return `${label}: το πολύ ${refusal.max}`
  }
}

// The values each rule is probed with: around 0, around each limit, fractions, and large values. Written as
// text, as the box holds them.
function probes(rule: { min?: number; max?: number }): string[] {
  const values = new Set<number>([-1, -0.5, 0, 0.5, 1, 1.5, 2, 87.5, 1_000_000_000])
  for (const bound of [rule.min, rule.max]) {
    if (bound === undefined) continue
    for (const delta of [-1, -0.5, 0, 0.5, 1]) values.add(bound + delta)
  }
  return [...Array.from(values).map(String), 'abc', '1e999', ' 15 ', '-0']
}

const backendPaths = getBackendPaths()
if (backendPaths.shouldSkip) {
  warnBackendAbsentOnce(backendPaths.backendDir, 'row 252 setting limits parity checks')
}
const itBackend = backendPaths.shouldSkip ? it.skip : it

function backendRulesNow(): BackendRule[] {
  const constants = readBackendConstants(path.join(backendPaths.backendDir, 'src/constants.ts'))
  return readBackendRules(
    path.join(backendPaths.backendDir, 'src/domains/config/instance-config.domain.service.ts'),
    constants
  )
}

// What the page's table says for one key, in the backend's terms, so the two can be compared field by field.
function asBackendRule(key: string, limit: SettingLimit) {
  return {
    key,
    zeroRefused: Boolean(limit.zeroRefused),
    mustBeWholeCents: Boolean(limit.wholeCents),
    mustBeInteger: Boolean(limit.wholeNumber),
    min: limit.min,
    max: limit.max,
    zeroSwitchesOff: Boolean(limit.zeroSwitchesOff),
  }
}

const limitKeys = Object.keys(SETTING_LIMITS) as SettingKey[]
const zeroRefusedKeys = limitKeys.filter((key) => SETTING_LIMITS[key]?.zeroRefused)
const offKeys = limitKeys.filter((key) => SETTING_LIMITS[key]?.zeroSwitchesOff)

describe('settingLimits (row 252)', () => {
  // ---------------------------------------------------------------------------------------------
  // 1. The table is a copy of the backend's, both ways ("a test walks the rules table").
  // ---------------------------------------------------------------------------------------------
  describe('the table against the backend (NUMERIC_SETTING_RULES and src/constants.ts)', () => {
    itBackend('has the same settings as the backend, both ways', () => {
      const backendKeys = backendRulesNow().map((rule) => rule.key)
      expect(backendKeys.length).toBeGreaterThan(40)
      expect(backendKeys.filter((key) => !limitKeys.includes(key as SettingKey))).toEqual([])
      expect(limitKeys.filter((key) => !backendKeys.includes(key))).toEqual([])
    })

    itBackend('copies every rule field by field: 0 refused, whole cents, whole number, min, max, 0 as off', () => {
      const rules = backendRulesNow()
      const fromBackend = rules
        .map((rule) => ({
          key: rule.key,
          zeroRefused: rule.whyZeroIsRefused !== null,
          mustBeWholeCents: rule.mustBeWholeCents,
          mustBeInteger: rule.mustBeInteger,
          min: rule.min,
          max: rule.max,
          zeroSwitchesOff: rule.zeroSwitchesOff !== undefined,
        }))
        .sort((a, b) => a.key.localeCompare(b.key))
      const fromPage = limitKeys
        .map((key) => asBackendRule(key, SETTING_LIMITS[key] as SettingLimit))
        .sort((a, b) => a.key.localeCompare(b.key))
      expect(fromPage).toEqual(fromBackend)
    })

    it('holds every number setting the page saves, and nothing else', () => {
      const numberSettings = SETTINGS.filter((definition) =>
        ['number', 'rate', 'cents'].includes(definition.kind as string)
      ).map((definition) => definition.key)
      expect(numberSettings.filter((key) => !limitKeys.includes(key))).toEqual([])
      expect(limitKeys.filter((key) => !numberSettings.includes(key))).toEqual([])
    })
  })

  // ---------------------------------------------------------------------------------------------
  // 2. The page refuses exactly what the backend would, with the backend's first reason, in both
  //    languages: every rule walked with values around 0 and around its limits.
  // ---------------------------------------------------------------------------------------------
  describe('limitProblem walks the rules table', () => {
    itBackend('names the backend\'s first refusal for every rule and probe, in English and Greek, and passes what it saves', () => {
      const mismatches: string[] = []
      for (const rule of backendRulesNow()) {
        const key = rule.key as SettingKey
        for (const text of probes(rule)) {
          const refusal = backendRefusal(rule, Number(text.trim()))
          for (const language of ['en', 'el'] as const) {
            const t = language === 'en' ? en : el
            const label = `«${key}»`
            const expected = refusal === null ? null : expectedSentence(language, label, key, refusal)
            const actual = limitProblem(t, key, label, text)
            if (actual !== expected) {
              mismatches.push(`${language} ${key} "${text}": expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
            }
          }
        }
      }
      expect(mismatches).toEqual([])
    })

    it('leaves an empty box to the "is empty" check', () => {
      for (const key of limitKeys) {
        expect(limitProblem(en, key, 'X', '')).toBeNull()
        expect(limitProblem(en, key, 'X', '   ')).toBeNull()
      }
    })

    it('says the first reason in the backend\'s order when a value breaks two rules', () => {
      // Negative before whole number: -0.5 on a whole number setting.
      expect(limitProblem(en, 'reviewAnswerDays', 'Review days', '-0.5')).toBe('Review days cannot be negative')
      expect(limitProblem(el, 'reviewAnswerDays', 'Ημέρες', '-0.5')).toBe('Ημέρες: δεν μπορεί να είναι αρνητικό')
      // Whole number before 0 refused and before the minimum: 0.5 on waitLimitMinutes (min 1, 0 refused).
      expect(limitProblem(en, 'waitLimitMinutes', 'Wait', '0.5')).toBe('Wait must be a whole number')
      expect(limitProblem(el, 'waitLimitMinutes', 'Αναμονή', '0.5')).toBe('Αναμονή: πρέπει να είναι ακέραιος αριθμός')
      // 0 refused before the minimum: 0 on offerExpirySeconds (min 20) gives the reason, not "20 or more".
      expect(limitProblem(en, 'offerExpirySeconds', 'Offer', '0')).toBe(
        'Offer cannot be 0: an offer would end the moment it reaches the rider'
      )
      expect(limitProblem(el, 'offerExpirySeconds', 'Πρόταση', '0')).toBe(
        'Πρόταση: δεν μπορεί να είναι 0, γιατί μια πρόταση θα έληγε τη στιγμή που φτάνει στον διανομέα'
      )
      // Not a number first.
      expect(limitProblem(en, 'offerExpirySeconds', 'Offer', 'abc')).toBe('Offer must be a number')
      expect(limitProblem(el, 'offerExpirySeconds', 'Πρόταση', 'abc')).toBe('Πρόταση: πρέπει να είναι αριθμός')
      // Whole cents on the base fee, the one whole cents setting.
      expect(limitProblem(en, 'quoteBaseFee', 'Base fee', '1.5')).toBe('Base fee must be a whole number of cents')
      expect(limitProblem(el, 'quoteBaseFee', 'Βασική χρέωση', '1.5')).toBe(
        'Βασική χρέωση: πρέπει να είναι ακέραιος αριθμός λεπτών'
      )
    })

    it('refuses values past each end of a range and accepts both ends (review days, 1 to 14)', () => {
      expect(limitProblem(en, 'reviewAnswerDays', 'Review days', '15')).toBe('Review days must be 14 or less')
      expect(limitProblem(el, 'reviewAnswerDays', 'Ημέρες', '15')).toBe('Ημέρες: το πολύ 14')
      expect(limitProblem(en, 'chatRetentionDays', 'Chat days', '6')).toBe('Chat days must be 7 or more')
      expect(limitProblem(el, 'chatRetentionDays', 'Ημέρες συνομιλίας', '6')).toBe('Ημέρες συνομιλίας: τουλάχιστον 7')
      expect(limitProblem(en, 'reviewAnswerDays', 'Review days', '1')).toBeNull()
      expect(limitProblem(en, 'reviewAnswerDays', 'Review days', '14')).toBeNull()
    })
  })

  // ---------------------------------------------------------------------------------------------
  // 3. A setting whose 0 switches something off: 0 passes, a value between 0 and the minimum names it.
  // ---------------------------------------------------------------------------------------------
  describe('the off switch (arrival radius, position age, stuck offer)', () => {
    it('accepts 0 on each of the three settings whose 0 switches something off', () => {
      expect(offKeys.sort()).toEqual(['arrivalRadiusMetres', 'offerStuckMinutes', 'positionMaxAgeMinutes'])
      for (const key of offKeys) {
        expect(limitProblem(en, key, 'X', '0')).toBeNull()
        expect(limitProblem(el, key, 'X', '0')).toBeNull()
      }
    })

    it('words a value under the minimum with "or 0 to switch ... off", naming what 0 switches off', () => {
      expect(limitProblem(en, 'arrivalRadiusMetres', 'Arrival radius (metres)', '10')).toBe(
        'Arrival radius (metres) must be 20 or more, or 0 to switch arrival detection off'
      )
      expect(limitProblem(el, 'arrivalRadiusMetres', 'Ακτίνα άφιξης (μέτρα)', '10')).toBe(
        'Ακτίνα άφιξης (μέτρα): τουλάχιστον 20, ή 0 για να κλείσει ο εντοπισμός άφιξης'
      )
      expect(limitProblem(en, 'positionMaxAgeMinutes', 'Age', '3')).toBe(
        'Age must be 5 or more, or 0 to switch the position age check off'
      )
      expect(limitProblem(el, 'positionMaxAgeMinutes', 'Ηλικία', '3')).toBe(
        'Ηλικία: τουλάχιστον 5, ή 0 για να κλείσει ο έλεγχος ηλικίας θέσης'
      )
      // Above the top of the range is still refused.
      expect(limitProblem(en, 'arrivalRadiusMetres', 'Arrival radius (metres)', '301')).toBe(
        'Arrival radius (metres) must be 300 or less'
      )
    })
  })

  // ---------------------------------------------------------------------------------------------
  // 4. The words the server's coded refusal leaves out: why 0 is refused, and what 0 switches off.
  // ---------------------------------------------------------------------------------------------
  describe('why 0 is refused and what 0 switches off, in both languages', () => {
    it.each(['en', 'el'] as const)('%s has a reason for every setting that refuses 0, and none for any other', (language) => {
      const t = language === 'en' ? en : el
      const zeroWhy = t('settings.limits.zeroWhy', { returnObjects: true }) as unknown as Record<string, string>
      expect(Object.keys(zeroWhy).sort()).toEqual([...zeroRefusedKeys].sort())
      for (const key of zeroRefusedKeys) {
        const sentence = limitProblem(t, key, 'LABEL', '0') as string
        expect(sentence).toContain(zeroWhy[key])
        expect(zeroWhy[key]?.trim().length).toBeGreaterThan(10)
        expect(sentence).not.toContain('settings.limits')
        expect(sentence).not.toContain('{{')
      }
    })

    it.each(['en', 'el'] as const)('%s says what 0 switches off for every off switch setting, and none for any other', (language) => {
      const t = language === 'en' ? en : el
      const off = t('settings.limits.off', { returnObjects: true }) as unknown as Record<string, string>
      expect(Object.keys(off).sort()).toEqual([...offKeys].sort())
      for (const key of offKeys) {
        // The range line names it on every one (offerStuckMinutes' minimum is 1, so no whole value is under it).
        const sentence = rangeText(t, key)
        expect(sentence).toContain(off[key])
        expect(off[key]?.trim().length).toBeGreaterThan(5)
        expect(sentence).not.toContain('settings.limits')
        expect(sentence).not.toContain('{{')
      }
    })

    itBackend('has the same 26 zero refused settings the backend gives a reason for', () => {
      const backendZeroRefused = backendRulesNow()
        .filter((rule) => rule.whyZeroIsRefused !== null)
        .map((rule) => rule.key)
        .sort()
      expect(backendZeroRefused).toHaveLength(26)
      expect([...zeroRefusedKeys].sort()).toEqual(backendZeroRefused)
    })
  })

  // ---------------------------------------------------------------------------------------------
  // 5. The range in words, for a box whose help did not say it.
  // ---------------------------------------------------------------------------------------------
  describe('rangeText', () => {
    it('words a closed range, an off switch range, "more than 0" and "0 or more" in English and Greek', () => {
      expect(rangeText(en, 'reviewAnswerDays')).toBe('Allowed: 1 to 14.')
      expect(rangeText(el, 'reviewAnswerDays')).toBe('Επιτρέπεται: 1 έως 14.')
      expect(rangeText(en, 'arrivalRadiusMetres')).toBe('Allowed: 20 to 300, or 0 to switch arrival detection off.')
      expect(rangeText(el, 'arrivalRadiusMetres')).toBe(
        'Επιτρέπεται: 20 έως 300, ή 0 για να κλείσει ο εντοπισμός άφιξης.'
      )
      expect(rangeText(en, 'maxAssignmentDistance')).toBe('Allowed: more than 0.')
      expect(rangeText(el, 'maxAssignmentDistance')).toBe('Επιτρέπεται: πάνω από 0.')
      expect(rangeText(en, 'maxDriftDistance')).toBe('Allowed: 0 or more.')
      expect(rangeText(el, 'maxDriftDistance')).toBe('Επιτρέπεται: 0 ή περισσότερο.')
    })
  })

  // ---------------------------------------------------------------------------------------------
  // 6. The box's arrows: inside the limits, and above 0 where 0 is refused (row 252 review ruling).
  // ---------------------------------------------------------------------------------------------
  describe('boxBounds', () => {
    it('starts the arrows at 1 on the three settings that refuse 0 and have no lower limit', () => {
      for (const key of ['maxAssignmentDistance', 'quoteExpirationMinutes', 'defaultMaxWorkingHours'] as const) {
        expect(boxBounds(key)).toEqual({ min: 1, max: undefined })
      }
    })

    it('starts the arrows at 0 on an off switch setting, where 0 is allowed', () => {
      expect(boxBounds('arrivalRadiusMetres')).toEqual({ min: 0, max: 300 })
      expect(boxBounds('positionMaxAgeMinutes')).toEqual({ min: 0, max: 60 })
      expect(boxBounds('offerStuckMinutes')).toEqual({ min: 0, max: 1440 })
    })

    it('gives every other setting its own limits, and the lowest value the arrows reach is always allowed', () => {
      expect(boxBounds('reviewAnswerDays')).toEqual({ min: 1, max: 14 })
      expect(boxBounds('feePercentageCeiling')).toEqual({ min: 0, max: 100 })
      expect(boxBounds('quoteRatePerDistanceUnit')).toEqual({ min: 0, max: undefined })
      for (const key of limitKeys) {
        const { min, max } = boxBounds(key)
        expect([key, limitProblem(en, key, 'X', String(min))]).toEqual([key, null])
        if (max !== undefined) expect([key, limitProblem(en, key, 'X', String(max))]).toEqual([key, null])
      }
    })
  })
})
