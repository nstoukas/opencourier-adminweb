// Spec 0120 (AC-11): source guard keeping GoToPage behind GoToPageLater, keeping goToPageKeys free
// of GoToPage, and keeping SosAlerts loaded eagerly (never behind next/dynamic or import()).
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

const SRC_DIR = path.resolve(__dirname, '../..')

const GO_TO_PAGE_TARGET = 'components/layouts/GoToPage'
const SOS_ALERTS_TARGET = 'modules/sos/SosAlerts'

type RefKind = 'import' | 'type-import' | 'export' | 'type-export' | 'dynamic-import' | 'require'

interface ModuleRef {
  kind: RefKind
  specifier: string
  target: string
}

function productionFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__mocks__' || entry.name === 'test-utils') return []
      return productionFiles(full)
    }
    if (!/\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(entry.name)) return []
    return [full]
  })
}

// Resolves a relative or `@/` specifier to a normalized path under src/ without extension or `/index`.
function resolveToSrcRel(fromFile: string, specifier: string): string | null {
  const stripExt = (p: string) => p.replace(/\.(ts|tsx|js|jsx)$/, '').replace(/\/index$/, '')
  if (specifier.startsWith('@/')) {
    return stripExt(specifier.slice(2))
  }
  if (specifier.startsWith('.')) {
    const resolved = path.resolve(path.dirname(fromFile), specifier)
    const rel = path.relative(SRC_DIR, resolved).split(path.sep).join('/')
    if (!rel.startsWith('..')) return stripExt(rel)
  }
  return null
}

// Parses a file with the TypeScript compiler API so comments and strings never cause false positives,
// and distinguishes `import type` from runtime imports.
function findModuleRefs(filePath: string, source: string, targetSrcRel: string): ModuleRef[] {
  const refs: ModuleRef[] = []
  const sf = ts.createSourceFile(path.basename(filePath), source, ts.ScriptTarget.Latest, true)

  const record = (specifier: string, kind: RefKind) => {
    const target = resolveToSrcRel(filePath, specifier)
    if (target === targetSrcRel) {
      refs.push({ kind, specifier, target })
    }
  }

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause
      const isTypeOnly =
        Boolean(clause?.isTypeOnly) ||
        (clause != null &&
          !clause.name &&
          clause.namedBindings != null &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 &&
          clause.namedBindings.elements.every((el) => el.isTypeOnly))
      record(node.moduleSpecifier.text, isTypeOnly ? 'type-import' : 'import')
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      record(node.moduleSpecifier.text, node.isTypeOnly ? 'type-export' : 'export')
    } else if (ts.isCallExpression(node)) {
      const firstArg = node.arguments[0]
      if (firstArg && ts.isStringLiteral(firstArg)) {
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          record(firstArg.text, 'dynamic-import')
        } else if (ts.isIdentifier(node.expression) && node.expression.text === 'require') {
          record(firstArg.text, 'require')
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return refs
}

const isRuntimeRef = (ref: ModuleRef) => ref.kind !== 'type-import' && ref.kind !== 'type-export'

describe('GoToPageLater and SosAlerts loading guard (spec 0120, AC-11)', () => {
  it('scans the real production source tree (guards the guard)', () => {
    const files = productionFiles(SRC_DIR)
    const rels = files.map((f) => path.relative(SRC_DIR, f).split(path.sep).join('/'))

    expect(files.length).toBeGreaterThan(100)
    expect(rels).toContain('components/layouts/DefaultLayout.tsx')
    expect(rels).toContain('components/layouts/GoToPage.tsx')
    expect(rels).toContain('components/layouts/GoToPageLater.tsx')
    expect(rels).toContain('components/layouts/goToPageKeys.ts')
    expect(rels).toContain('modules/sos/SosAlerts.tsx')
  })

  it('distinguishes runtime imports, dynamic imports, type-only imports, and comments', () => {
    const layoutFile = path.join(SRC_DIR, 'components/layouts/DefaultLayout.tsx')

    expect(findModuleRefs(layoutFile, "import { GoToPage } from './GoToPage'", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toHaveLength(1)
    expect(findModuleRefs(layoutFile, "import { GoToPage } from '@/components/layouts/GoToPage'", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toHaveLength(1)
    expect(findModuleRefs(layoutFile, "const G = dynamic(() => import('./GoToPage'))", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toHaveLength(1)
    expect(findModuleRefs(layoutFile, "const G = require('./GoToPage')", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toHaveLength(1)
    expect(findModuleRefs(layoutFile, "export { GoToPage } from './GoToPage'", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toHaveLength(1)

    // Type-only imports and comments are allowed (not runtime imports).
    expect(findModuleRefs(layoutFile, "import type { GoToPageProps } from './GoToPage'", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toEqual([])
    expect(findModuleRefs(layoutFile, "import { type GoToPageProps } from './GoToPage'", GO_TO_PAGE_TARGET).filter(isRuntimeRef)).toEqual([])
    expect(findModuleRefs(layoutFile, "// import { GoToPage } from './GoToPage'\nexport const ok = 1", GO_TO_PAGE_TARGET)).toEqual([])

    // Dynamic import of SosAlerts is detected.
    const sosRefs = findModuleRefs(layoutFile, "const Sos = dynamic(() => import('@/modules/sos/SosAlerts'))", SOS_ALERTS_TARGET)
    expect(sosRefs.filter((r) => r.kind === 'dynamic-import')).toHaveLength(1)
  })

  it('nothing but GoToPageLater.tsx has a runtime import of GoToPage.tsx', () => {
    const violations: string[] = []
    for (const file of productionFiles(SRC_DIR)) {
      const rel = path.relative(SRC_DIR, file).split(path.sep).join('/')
      if (rel === 'components/layouts/GoToPageLater.tsx') continue
      const source = fs.readFileSync(file, 'utf8')
      for (const ref of findModuleRefs(file, source, GO_TO_PAGE_TARGET).filter(isRuntimeRef)) {
        violations.push(`${rel}: ${ref.kind} '${ref.specifier}'`)
      }
    }
    expect(violations).toEqual([])
  })

  it('GoToPageLater.tsx loads GoToPage.tsx only through dynamic import(), never a static runtime import', () => {
    const file = path.join(SRC_DIR, 'components/layouts/GoToPageLater.tsx')
    const source = fs.readFileSync(file, 'utf8')
    const runtimeRefs = findModuleRefs(file, source, GO_TO_PAGE_TARGET).filter(isRuntimeRef)

    expect(runtimeRefs.filter((r) => r.kind === 'dynamic-import')).toHaveLength(1)
    expect(runtimeRefs.filter((r) => r.kind !== 'dynamic-import')).toEqual([])
  })

  it('goToPageKeys.ts does not import GoToPage.tsx at all', () => {
    const file = path.join(SRC_DIR, 'components/layouts/goToPageKeys.ts')
    const source = fs.readFileSync(file, 'utf8')

    expect(findModuleRefs(file, source, GO_TO_PAGE_TARGET)).toEqual([])
  })

  it('SosAlerts is imported the ordinary static way in DefaultLayout.tsx and never loaded dynamically anywhere', () => {
    const layoutFile = path.join(SRC_DIR, 'components/layouts/DefaultLayout.tsx')
    const layoutSource = fs.readFileSync(layoutFile, 'utf8')
    const layoutRefs = findModuleRefs(layoutFile, layoutSource, SOS_ALERTS_TARGET)

    // DefaultLayout must have a regular static import of SosAlerts.
    expect(layoutRefs.filter((r) => r.kind === 'import')).toHaveLength(1)
    expect(layoutRefs.filter((r) => r.kind === 'dynamic-import')).toEqual([])

    // No production file may dynamically import SosAlerts.
    const dynamicViolations: string[] = []
    for (const file of productionFiles(SRC_DIR)) {
      const rel = path.relative(SRC_DIR, file).split(path.sep).join('/')
      const source = fs.readFileSync(file, 'utf8')
      for (const ref of findModuleRefs(file, source, SOS_ALERTS_TARGET)) {
        if (ref.kind === 'dynamic-import') {
          dynamicViolations.push(`${rel}: ${ref.kind} '${ref.specifier}'`)
        }
      }
    }
    expect(dynamicViolations).toEqual([])
  })
})
