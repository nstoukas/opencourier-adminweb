// Row 418 (clause 7): source guard ensuring every query in `src` that pauses polling with
// `usePageVisible()` (or a `pollingInterval` prop passed from one) sets `refetchOnFocus`,
// except the three files that carry their own return-to-tab rule.
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

const SRC_ROOT = path.resolve(__dirname, '..')

// Files excluded because they manage their own return-to-tab refresh logic.
const OWN_RETURN_RULE = new Set([
  'modules/weather-supplement/useWeatherSupplement.ts',
  'modules/privacy/useRetentionRuns.ts',
  'modules/privacy/notices/NoticeEditor.tsx',
])

interface CheckedQuery {
  file: string
  line: number
  hook: string
  hasRefetchOnFocus: boolean
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full))
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx') &&
      !entry.name.endsWith('.d.ts')
    ) {
      results.push(full)
    }
  }
  return results
}

function isCallTo(node: ts.Node, name: string): boolean {
  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === name
}

function exprReferencesAny(node: ts.Node, names: Set<string>): boolean {
  if (isCallTo(node, 'usePageVisible')) return true
  if (ts.isIdentifier(node)) {
    // Ignore the `.bar` part of `foo.bar` so property names do not masquerade as local variables.
    const parent = node.parent
    if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false
    if (ts.isPropertyAssignment(parent) && parent.name === node) return false
    return names.has(node.text)
  }
  let found = false
  ts.forEachChild(node, (child) => {
    if (!found && exprReferencesAny(child, names)) found = true
  })
  return found
}

function propertyNameOf(prop: ts.ObjectLiteralElementLike): string | null {
  if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
    if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) return prop.name.text
  }
  return null
}

function inspectSource(source: string, relPath: string): { callsUsePageVisible: boolean; queries: CheckedQuery[] } {
  const scriptKind = relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, scriptKind)

  // Local variables holding `usePageVisible()` or derived from it (e.g. `const poll = pageVisible ? 30_000 : 0`).
  const visibilityVars = new Set<string>()
  // Components that accept `pollingInterval` as a prop from a `usePageVisible()` parent (e.g. CourierTimeWorkedCard).
  const propPollingVars = new Set<string>()
  const declarations: Array<{ name: string; init: ts.Expression }> = []
  let callsUsePageVisible = false

  function collectBindings(node: ts.Node) {
    if (isCallTo(node, 'usePageVisible')) callsUsePageVisible = true

    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      if (isCallTo(node.initializer, 'usePageVisible')) {
        visibilityVars.add(node.name.text)
      } else {
        declarations.push({ name: node.name.text, init: node.initializer })
      }
    }

    if (ts.isBindingElement(node) && ts.isIdentifier(node.name) && node.name.text === 'pollingInterval') {
      propPollingVars.add('pollingInterval')
    }

    ts.forEachChild(node, collectBindings)
  }
  collectBindings(sf)

  // Fixed-point pass so chained helpers (`const pollingInterval = pageVisible ? ... : 0`) are tracked.
  let grew = true
  while (grew) {
    grew = false
    for (const decl of declarations) {
      if (!visibilityVars.has(decl.name) && exprReferencesAny(decl.init, visibilityVars)) {
        visibilityVars.add(decl.name)
        grew = true
      }
    }
  }

  const trackedVars = new Set([...Array.from(visibilityVars), ...Array.from(propPollingVars)])
  const queries: CheckedQuery[] = []

  function visitCalls(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^use[A-Z].*Query$/.test(node.expression.text)) {
      const optionsArg = node.arguments[1]
      if (optionsArg && ts.isObjectLiteralExpression(optionsArg)) {
        const pollingProp = optionsArg.properties.find((p) => propertyNameOf(p) === 'pollingInterval')
        if (pollingProp) {
          const pollsWithVisibility = ts.isShorthandPropertyAssignment(pollingProp)
            ? trackedVars.has(pollingProp.name.text)
            : ts.isPropertyAssignment(pollingProp)
            ? exprReferencesAny(pollingProp.initializer, trackedVars)
            : false

          if (pollsWithVisibility) {
            const focusProp = optionsArg.properties.find((p) => propertyNameOf(p) === 'refetchOnFocus')
            // Must be present and not hardcoded to `false` (dynamic booleans like `range.to >= today` are allowed).
            const hasRefetchOnFocus =
              focusProp !== undefined &&
              !(ts.isPropertyAssignment(focusProp) && focusProp.initializer.kind === ts.SyntaxKind.FalseKeyword)
            const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
            queries.push({ file: relPath, line, hook: node.expression.text, hasRefetchOnFocus })
          }
        }
      }
    }
    ts.forEachChild(node, visitCalls)
  }
  visitCalls(sf)

  return { callsUsePageVisible, queries }
}

describe('refetchOnFocus source guard (row 418, clause 7)', () => {
  it('every query in src that polls with usePageVisible() sets refetchOnFocus (except the three allowed files)', () => {
    const files = collectSourceFiles(SRC_ROOT)
    const checked: CheckedQuery[] = []
    const missing: CheckedQuery[] = []
    const seenAllowed = new Set<string>()

    for (const fullPath of files) {
      const relPath = path.relative(SRC_ROOT, fullPath).split(path.sep).join('/')
      const source = fs.readFileSync(fullPath, 'utf8')
      const { callsUsePageVisible, queries } = inspectSource(source, relPath)

      if (OWN_RETURN_RULE.has(relPath)) {
        if (callsUsePageVisible) seenAllowed.add(relPath)
        continue
      }

      for (const q of queries) {
        checked.push(q)
        if (!q.hasRefetchOnFocus) missing.push(q)
      }
    }

    // Every allowed exception must still exist and call usePageVisible() (no stale allowlist entries).
    expect(Array.from(seenAllowed).sort()).toEqual(Array.from(OWN_RETURN_RULE).sort())
    // Sanity check: the guard actually inspected the dashboard's visibility-paused polling queries.
    expect(checked.length).toBeGreaterThanOrEqual(30)
    // Every visibility-paused polling query must carry `refetchOnFocus`.
    expect(missing).toEqual([])
  })

  it('catches a missing refetchOnFocus flag on direct, derived-variable and shorthand polling queries', () => {
    const sample = `
      import { usePageVisible } from '@/hooks/usePageVisible'
      export function Example() {
        const pageVisible = usePageVisible()
        const poll = pageVisible ? 30_000 : 0
        const pollingInterval = pageVisible ? 30_000 : 0
        useGetFirstQuery(undefined, { refetchOnFocus: true, pollingInterval: pageVisible ? 30_000 : 0 })
        useGetMissingDirectQuery(undefined, { pollingInterval: pageVisible ? 30_000 : 0 })
        useGetMissingDerivedQuery(undefined, { pollingInterval: poll })
        useGetMissingShorthandQuery(undefined, { pollingInterval })
        useGetFalseFlagQuery(undefined, { refetchOnFocus: false, pollingInterval: pageVisible ? 30_000 : 0 })
        // Always-on polling (not gated by pageVisible) is intentionally ignored.
        useGetAlwaysOnQuery(undefined, { pollingInterval: 15_000 })
      }
    `
    const { queries } = inspectSource(sample, 'modules/example/Example.tsx')
    const missingHooks = queries.filter((q) => !q.hasRefetchOnFocus).map((q) => q.hook)

    expect(queries.map((q) => q.hook)).toEqual([
      'useGetFirstQuery',
      'useGetMissingDirectQuery',
      'useGetMissingDerivedQuery',
      'useGetMissingShorthandQuery',
      'useGetFalseFlagQuery',
    ])
    expect(missingHooks).toEqual([
      'useGetMissingDirectQuery',
      'useGetMissingDerivedQuery',
      'useGetMissingShorthandQuery',
      'useGetFalseFlagQuery',
    ])
  })
})
