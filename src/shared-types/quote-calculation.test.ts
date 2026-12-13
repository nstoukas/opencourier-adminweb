// Scope row 259, spec 0074 (AC-4): SURGE (a price that rose by itself at night) is gone from the backend,
// because binding value 5 forbids dynamic pricing. adminweb keeps its own copies of the pricing choices
// (the enum copy, the en and el labels, three hand edited SDK models); every copy must hold exactly the
// two remaining choices, and no surge setting, label or control may remain anywhere on an admin page.
import fs from 'fs'
import path from 'path'
import { EnumQuoteCalculationType, QUOTE_CALCULATION_TYPE_TO_HUMAN } from './quote-calculation'
import {
  InstanceConfigSettingsAdminInputQuoteCalculationTypeEnum,
  InstanceConfigSettingsDtoQuoteCalculationTypeEnum,
  InstanceConfigSettingsOptionsDtoQuoteCalculationTypeEnum,
} from '../backend-admin-sdk/src/models'
import { en } from '@/i18n/resources/en'
import { el } from '@/i18n/resources/el'

const TWO_CHOICES = ['BY_DISTANCE', 'CUSTOM']

// The CUSTOM warning, word for word, in both languages: removing SURGE must leave it unchanged (AC-4).
const CUSTOM_EN = '⚠ Random prices — DEVELOPMENT ONLY (ignores distance; randomises courier pay)'
const CUSTOM_EL = '⚠ Τυχαίες τιμές, ΜΟΝΟ ΓΙΑ ΔΟΚΙΜΕΣ (αγνοεί την απόσταση· η αμοιβή του διανομέα γίνεται τυχαία)'

// Words that name dynamic pricing, in English and Greek ("Δυναμική τιμολόγηση" was SURGE's Greek label).
const SURGE_WORDS = [/surge/i, /dynamic\s+pric/i, /δυναμικ\S*\s+τιμολ/iu]

describe('Row 259 (spec 0074, AC-4): the pricing choices are BY_DISTANCE and CUSTOM only', () => {
  describe('point 1: the enum copy and its label map', () => {
    it('EnumQuoteCalculationType holds exactly BY_DISTANCE and CUSTOM', () => {
      expect(Object.keys(EnumQuoteCalculationType).sort()).toEqual(TWO_CHOICES)
      expect(Object.values(EnumQuoteCalculationType).sort()).toEqual(TWO_CHOICES)
    })

    it('QUOTE_CALCULATION_TYPE_TO_HUMAN labels exactly the two choices, CUSTOM keeping its warning', () => {
      expect(Object.keys(QUOTE_CALCULATION_TYPE_TO_HUMAN).sort()).toEqual(TWO_CHOICES)
      expect(QUOTE_CALCULATION_TYPE_TO_HUMAN.BY_DISTANCE).toBe('By distance')
      expect(QUOTE_CALCULATION_TYPE_TO_HUMAN.CUSTOM).toBe(CUSTOM_EN)
    })
  })

  describe('point 2: the page labels, English and Greek', () => {
    it('English labels exactly the two choices: "By distance" and the CUSTOM warning', () => {
      expect(en.enums.quoteCalculationType).toEqual({ BY_DISTANCE: 'By distance', CUSTOM: CUSTOM_EN })
    })

    it('Greek labels exactly the two choices: «Με βάση την απόσταση» and the CUSTOM warning', () => {
      expect(el.enums.quoteCalculationType).toEqual({ BY_DISTANCE: 'Με βάση την απόσταση', CUSTOM: CUSTOM_EL })
    })

    it('neither language has a SURGE label ("Surge pricing" / «Δυναμική τιμολόγηση»)', () => {
      expect(en.enums.quoteCalculationType).not.toHaveProperty('SURGE')
      expect(el.enums.quoteCalculationType).not.toHaveProperty('SURGE')
    })
  })

  describe('point 3: the three hand edited SDK models', () => {
    it.each([
      ['InstanceConfigSettingsAdminInput (saving)', InstanceConfigSettingsAdminInputQuoteCalculationTypeEnum],
      ['InstanceConfigSettingsDto (reading)', InstanceConfigSettingsDtoQuoteCalculationTypeEnum],
      ['InstanceConfigSettingsOptionsDto (the choices)', InstanceConfigSettingsOptionsDtoQuoteCalculationTypeEnum],
    ])('%s allows exactly BY_DISTANCE and CUSTOM', (_name, sdkEnum) => {
      expect(sdkEnum).toEqual({ ByDistance: 'BY_DISTANCE', Custom: 'CUSTOM' })
      // And the same values as the enum copy, which backend-types.test.ts compares with the backend.
      expect(Object.values(sdkEnum).sort()).toEqual(Object.values(EnumQuoteCalculationType).sort())
    })
  })
})

// ---------------------------------------------------------------------------------------------------
// Point 7, binding value 5 (no dynamic pricing): no surge setting, label or control on any admin page.
// Every page is built from adminweb's source and its translations, so both are scanned: the source
// with its comments stripped (a comment may say SURGE was removed), and every key and string of the
// English and Greek resources. Test files and test helpers are left out.
// ---------------------------------------------------------------------------------------------------
const SRC = path.resolve(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__mocks__' || entry.name === 'test-utils') return []
      return sourceFiles(full)
    }
    if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    return [full]
  })
}

// Block comments (including JSX's {/* */}) and line comments; "https://" keeps its "//" because a
// line comment here must start a line or follow white space.
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// Returns every dynamic-pricing pattern matched in source code after stripping comments.
function findSurgeHits(source: string): RegExp[] {
  const code = withoutComments(source)
  return SURGE_WORDS.filter((word) => word.test(code))
}

// Every key and string value in a resource tree, with its dotted path.
function entries(tree: unknown, prefix = ''): Array<[string, string]> {
  if (typeof tree === 'string') return [[prefix, tree]]
  if (tree && typeof tree === 'object') {
    return Object.entries(tree as Record<string, unknown>).flatMap(([key, value]) => {
      const at = prefix ? `${prefix}.${key}` : key
      return [[at, key] as [string, string], ...entries(value, at)]
    })
  }
  return []
}

describe('Row 259, binding value 5: no surge setting, label or control remains on any admin page', () => {
  it('scans a real tree (guards the guard)', () => {
    const files = sourceFiles(SRC)
    expect(files.length).toBeGreaterThan(100)
    expect(files).toContain(path.join(SRC, 'modules/instance-config/cards/SettingsCards.tsx'))
    expect(files).toContain(path.join(SRC, 'pages/instance-configuration/index.tsx'))
    expect(entries(en).length).toBeGreaterThan(500)
    expect(entries(el).length).toBeGreaterThan(500)
  })

  it('catches planted SURGE / dynamic pricing tokens in code and ignores them in comments', () => {
    // Planted code snippets: each forbidden token must produce at least one hit.
    expect(findSurgeHits("export const mode = 'SURGE'").length).toBeGreaterThan(0)
    expect(findSurgeHits("export const label = 'Surge pricing'").length).toBeGreaterThan(0)
    expect(findSurgeHits("export const note = 'dynamic pricing'").length).toBeGreaterThan(0)
    expect(findSurgeHits("export const elLabel = 'Δυναμική τιμολόγηση'").length).toBeGreaterThan(0)

    // The same tokens inside line, block, or JSX comments must be ignored.
    expect(
      findSurgeHits("// SURGE, 'Surge pricing', 'dynamic pricing', 'Δυναμική τιμολόγηση'\nexport const mode = 'BY_DISTANCE'")
    ).toEqual([])
    expect(
      findSurgeHits("/* SURGE, 'Surge pricing', 'dynamic pricing', 'Δυναμική τιμολόγηση' */\nexport const mode = 'BY_DISTANCE'")
    ).toEqual([])
    expect(
      findSurgeHits("export const view = () => <div>{/* SURGE, Surge pricing, dynamic pricing, Δυναμική τιμολόγηση */}By distance</div>")
    ).toEqual([])
  })

  it('no adminweb source file names surge or dynamic pricing outside a comment', () => {
    const hits = sourceFiles(SRC).flatMap((file) =>
      findSurgeHits(fs.readFileSync(file, 'utf8')).map((word) => `${path.relative(SRC, file)} ${word}`)
    )
    expect(hits).toEqual([])
  })

  it.each([
    ['English', en],
    ['Greek', el],
  ])('no %s key or string names surge or dynamic pricing', (_language, resources) => {
    const hits = entries(resources).filter(([, text]) => SURGE_WORDS.some((word) => word.test(text)))
    expect(hits).toEqual([])
  })
})
