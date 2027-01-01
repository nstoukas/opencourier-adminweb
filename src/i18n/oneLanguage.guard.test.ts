// Row 442: source guard keeping both languages out of production bundles and stopping fixed-language
// i18next lookups that fail when only one language is loaded.
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

const SRC_DIR = path.resolve(__dirname, '..')

// Only these production files may hold a runtime import of a whole language bundle.
const WHOLE_LANGUAGE_ALLOWED = new Set([
  'i18n/EnglishTexts.tsx',
  'i18n/GreekTexts.tsx',
])

// Test-only helper file that intentionally creates a two-language i18n instance for Jest.
const EXCLUDED_PROD_FILES = new Set([
  'i18n/createI18n.ts',
])

function productionFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__mocks__' || entry.name === 'test-utils') return []
      return productionFiles(full)
    }
    if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    const rel = path.relative(SRC_DIR, full).split(path.sep).join('/')
    if (EXCLUDED_PROD_FILES.has(rel)) return []
    return [full]
  })
}

// Strips line, block, and JSX comments while preserving URLs like "https://".
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// Resolves a module specifier to a path relative to src/ (posix separators) when it points inside src/.
function resolveToSrcRel(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) {
    return specifier.slice(2).replace(/\/index$/, '')
  }
  if (specifier.startsWith('.')) {
    const resolved = path.resolve(path.dirname(fromFile), specifier)
    const rel = path.relative(SRC_DIR, resolved).split(path.sep).join('/')
    if (!rel.startsWith('..')) return rel.replace(/\/index$/, '')
  }
  return null
}

function isWholeLanguageTarget(srcRel: string | null): boolean {
  return srcRel === 'i18n/resources/en' || srcRel === 'i18n/resources/el'
}

// Finds runtime (non-type-only) imports, dynamic imports, or requires of resources/en or resources/el whole.
function findWholeLanguageImports(filePath: string, source: string): string[] {
  const hits: string[] = []
  const sf = ts.createSourceFile(path.basename(filePath), source, ts.ScriptTarget.Latest, true)

  const checkSpecifier = (specifier: string, kind: string) => {
    const target = resolveToSrcRel(filePath, specifier)
    if (isWholeLanguageTarget(target)) {
      hits.push(`${kind} '${specifier}'`)
    }
  }

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      // `import type ...` or `import { type X }` has no runtime import.
      const isTypeOnlyImport =
        Boolean(clause?.isTypeOnly) ||
        (clause != null &&
          !clause.name &&
          clause.namedBindings != null &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 &&
          clause.namedBindings.elements.every((el) => el.isTypeOnly))
      if (!isTypeOnlyImport) {
        checkSpecifier(node.moduleSpecifier.text, 'import')
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly) {
        checkSpecifier(node.moduleSpecifier.text, 'export')
      }
    } else if (ts.isCallExpression(node)) {
      const firstArg = node.arguments[0]
      if (firstArg && ts.isStringLiteral(firstArg)) {
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          checkSpecifier(firstArg.text, 'dynamic import')
        } else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
          checkSpecifier(firstArg.text, 'require')
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return hits
}

const FORBIDDEN_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'createI18n', regex: /\bcreateI18n\b/ },
  { name: 'RESOURCES', regex: /\bRESOURCES\b/ },
  { name: 'getFixedT', regex: /\bgetFixedT\b/ },
  { name: '{ lng', regex: /\{\s*lng\b|\blng\s*:\s*['"](?:el|en)['"]/ },
  { name: 'fixed-language getResource', regex: /\bgetResource\s*\(\s*['"](?:el|en)['"]/ },
]

function findForbiddenPatterns(source: string): string[] {
  const code = stripComments(source)
  return FORBIDDEN_PATTERNS.filter(({ regex }) => regex.test(code)).map(({ name }) => name)
}

describe('One-language production source guard (row 442)', () => {
  it('scans a real production tree (guards the guard)', () => {
    const files = productionFiles(SRC_DIR)
    const rels = files.map((f) => path.relative(SRC_DIR, f).split(path.sep).join('/'))

    expect(files.length).toBeGreaterThan(100)
    expect(rels).toContain('pages/_app.tsx')
    expect(rels).toContain('i18n/AppLanguage.tsx')
    expect(rels).toContain('i18n/serverText.ts')
    expect(rels).toContain('modules/charges/BillStatementPage.tsx')
    expect(rels).not.toContain('i18n/createI18n.ts')
  })

  it('catches every planted forbidden pattern and whole-language runtime import while ignoring comments and type imports', () => {
    expect(findForbiddenPatterns("import { createI18n } from '@/i18n/createI18n'")).toContain('createI18n')
    expect(findForbiddenPatterns("import { RESOURCES } from '@/i18n/createI18n'")).toContain('RESOURCES')
    expect(findForbiddenPatterns("const t = i18n.getFixedT('el')")).toContain('getFixedT')
    expect(findForbiddenPatterns("t('charges.title', { lng: 'el' })")).toContain('{ lng')
    expect(findForbiddenPatterns("t('charges.title', { count: 2, lng: 'en' })")).toContain('{ lng')
    expect(findForbiddenPatterns("i18n.getResource('en', 'translation', key)")).toContain('fixed-language getResource')
    expect(findForbiddenPatterns("i18n.getResource('el', 'translation', key)")).toContain('fixed-language getResource')

    // Comments mentioning the forbidden APIs must not trigger false alarms.
    expect(
      findForbiddenPatterns(
        "// Never use createI18n, RESOURCES, getFixedT, { lng: 'el' }, or getResource('en', 'translation', k)\nexport const ok = 1"
      )
    ).toEqual([])

    // Whole-language runtime imports are caught, while type-only and split-file imports are allowed.
    const sampleFile = path.join(SRC_DIR, 'modules/charges/sample.ts')
    expect(findWholeLanguageImports(sampleFile, "import { en } from '@/i18n/resources/en'")).toHaveLength(1)
    expect(findWholeLanguageImports(sampleFile, "import { el } from '../../i18n/resources/el'")).toHaveLength(1)
    expect(findWholeLanguageImports(sampleFile, "import { el } from '../../i18n/resources/el/index'")).toHaveLength(1)
    expect(findWholeLanguageImports(sampleFile, "import type { Translations } from '@/i18n/resources/en'")).toEqual([])
    expect(findWholeLanguageImports(sampleFile, "import { type Translations } from '@/i18n/resources/en'")).toEqual([])
    expect(findWholeLanguageImports(sampleFile, "import { chargeStatement } from '@/i18n/resources/el/chargeStatement'")).toEqual([])
  })

  it('no production file uses createI18n, RESOURCES, getFixedT, { lng, or a fixed-language getResource', () => {
    const violations: string[] = []
    for (const file of productionFiles(SRC_DIR)) {
      const source = fs.readFileSync(file, 'utf8')
      const rel = path.relative(SRC_DIR, file).split(path.sep).join('/')
      for (const hit of findForbiddenPatterns(source)) {
        violations.push(`${rel}: ${hit}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('no production file imports resources/en or resources/el whole except EnglishTexts.tsx and GreekTexts.tsx', () => {
    const violations: string[] = []
    for (const file of productionFiles(SRC_DIR)) {
      const rel = path.relative(SRC_DIR, file).split(path.sep).join('/')
      if (WHOLE_LANGUAGE_ALLOWED.has(rel)) continue
      const source = fs.readFileSync(file, 'utf8')
      for (const hit of findWholeLanguageImports(file, source)) {
        violations.push(`${rel}: ${hit}`)
      }
    }
    expect(violations).toEqual([])
  })
})
