// Spec 0078, slice 4 (AC-26): this web app writes only the browser storage and cookies that the riders' notice
// ("If you are also an admin") names. The test reads every non test file under src, finds each place code writes
// browser storage or a cookie, works out the key, and fails naming it when it is not on the list below.
//
// To add a key on purpose: add it to the list here AND to the riders' privacy notice, which must name each one.
import fs from 'fs'
import path from 'path'
import ts from 'typescript'

// THE LIST. The riders' notice ("If you are also an admin") must name each one of these.
//   exact: the whole key.  prefix: a fixed beginning that code adds to (such as `oc_lang_` + something).
const ALLOWED: { name: string; kind: 'exact' | 'prefix'; what: string }[] = [
  { name: 'persist:opencourier', kind: 'exact', what: 'the sign in, kept by redux-persist' },
  { name: 'oc_lang', kind: 'exact', what: 'the language cookie' },
  { name: 'sosAlertsEnabled', kind: 'exact', what: 'localStorage: the admin switched SOS alerts on' },
  { name: 'sosNotifiedIds', kind: 'exact', what: 'localStorage: SOS alerts already shown' },
]

// What the scanner reports: where, which kind of storage, and the key as far as it could be worked out.
type Write = { file: string; line: number; via: string; key: string; complete: boolean }

type Resolved = { text: string; complete: boolean }

// The text an expression stands for. A string, a template, `a + b`, or the name of a const holding one. For
// anything it cannot know (a variable, a call) it keeps the text before it and says it is not complete.
function resolve(node: ts.Expression, constants: Map<string, string>): Resolved {
  if (ts.isStringLiteralLike(node)) return { text: node.text, complete: true }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node)) {
    return resolve(node.expression, constants)
  }
  if (ts.isIdentifier(node)) {
    const value = constants.get(node.text)
    return value === undefined ? { text: '', complete: false } : { text: value, complete: true }
  }
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text
    for (const span of node.templateSpans) {
      const inner = resolve(span.expression, constants)
      text += inner.text
      if (!inner.complete) return { text, complete: false }
      text += span.literal.text
    }
    return { text, complete: true }
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = resolve(node.left, constants)
    if (!left.complete) return left
    const right = resolve(node.right, constants)
    return { text: left.text + right.text, complete: right.complete }
  }
  return { text: '', complete: false }
}

// Every top level `const NAME = 'text'` (also `as const`), so a key held in a constant can be resolved. Where two
// files use one name for different texts, the name is left out and a write through it fails loudly instead.
function collectConstants(sources: { file: string; ast: ts.SourceFile }[]): Map<string, string> {
  const found = new Map<string, string | null>()
  for (const { ast } of sources) {
    for (const statement of ast.statements) {
      if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue
      for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) continue
        const value = resolve(declaration.initializer, new Map())
        if (!value.complete) continue
        const name = declaration.name.text
        found.set(name, found.has(name) && found.get(name) !== value.text ? null : value.text)
      }
    }
  }
  const constants = new Map<string, string>()
  found.forEach((value, name) => {
    if (value !== null) constants.set(name, value)
  })
  return constants
}

// What a name means inside ONE file: the global constants, except for every name this file declares itself (a
// parameter, a local const, a let). A name the file declares is read from the file, never from another file's const
// of the same name: a parameter called KEY must not borrow the text of some other file's KEY, which could hide a key
// that is not on the list. A name declared twice with different texts, or not holding one plain text, is unknown.
function constantsForFile(ast: ts.SourceFile, global: Map<string, string>): Map<string, string> {
  const own = new Map<string, string | null>()
  const declare = (name: string, value: string | null) => {
    own.set(name, own.has(name) && own.get(name) !== value ? null : value)
  }
  const declareBinding = (name: ts.BindingName) => {
    if (ts.isIdentifier(name)) declare(name.text, null)
    else name.elements.forEach((element) => !ts.isOmittedExpression(element) && declareBinding(element.name))
  }
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node)) {
      const isConst = ts.isVariableDeclarationList(node.parent) && (node.parent.flags & ts.NodeFlags.Const) !== 0
      if (ts.isIdentifier(node.name) && isConst && node.initializer) {
        const value = resolve(node.initializer, new Map())
        declare(node.name.text, value.complete ? value.text : null)
      } else declareBinding(node.name)
    } else if (ts.isParameter(node)) declareBinding(node.name)
    ts.forEachChild(node, visit)
  }
  visit(ast)
  const merged = new Map(global)
  own.forEach((value, name) => (value === null ? merged.delete(name) : merged.set(name, value)))
  return merged
}

const STORAGES = /(^|\.)(localStorage|sessionStorage)$/

// Every write in the given files: `x.setItem(key, ...)` on anything, `localStorage[key] = ...`,
// `document.cookie = / +=`, an `x.cookies.set(...)`, a `Set-Cookie` header, `indexedDB.open(name)`, and a
// redux-persist config (an object holding both `key` and `storage`), which stores under `persist:<key>`.
function findStorageWrites(sources: { file: string; text: string }[]): Write[] {
  const parsed = sources.map(({ file, text }) => ({
    file,
    ast: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
  }))
  const globalConstants = collectConstants(parsed)
  const writes: Write[] = []

  for (const { file, ast } of parsed) {
    const constants = constantsForFile(ast, globalConstants)
    const add = (node: ts.Node, via: string, key: Resolved, prefix = '') => {
      const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
      writes.push({ file, line, via, key: prefix + key.text, complete: key.complete })
    }
    const visit = (node: ts.Node) => {
      // storage.setItem(key, value), whatever `storage` is: this also catches a helper that wraps it.
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const method = node.expression.name.text
        const target = node.expression.expression.getText(ast)
        if (method === 'setItem') {
          add(node, 'setItem', node.arguments[0] ? resolve(node.arguments[0], constants) : { text: '', complete: false })
        } else if (method === 'set' && /(^|\.)cookies$/.test(target)) {
          add(node, 'cookies.set', node.arguments[0] ? resolve(node.arguments[0], constants) : { text: '', complete: false })
        } else if (method === 'open' && /(^|\.)indexedDB$/.test(target)) {
          add(node, 'indexedDB.open', node.arguments[0] ? resolve(node.arguments[0], constants) : { text: '', complete: false })
        } else if (method === 'setHeader' && node.arguments[0] && /^set-cookie$/i.test(resolve(node.arguments[0], constants).text)) {
          add(node, 'Set-Cookie header', cookieName(node.arguments[1], constants))
        }
      }
      if (ts.isBinaryExpression(node)) {
        const op = node.operatorToken.kind
        const assigns = op === ts.SyntaxKind.EqualsToken || op === ts.SyntaxKind.PlusEqualsToken
        if (assigns && ts.isPropertyAccessExpression(node.left) && node.left.name.text === 'cookie') {
          add(node, 'document.cookie', cookieName(node.right, constants))
        }
        // localStorage[key] = value  and  localStorage.key = value
        if (assigns && ts.isElementAccessExpression(node.left) && STORAGES.test(node.left.expression.getText(ast))) {
          add(node, 'storage[key] =', resolve(node.left.argumentExpression, constants))
        }
        if (assigns && ts.isPropertyAccessExpression(node.left) && STORAGES.test(node.left.expression.getText(ast))) {
          add(node, 'storage.key =', { text: node.left.name.text, complete: true })
        }
      }
      // A redux-persist config: { key: 'opencourier', storage, ... }.
      if (ts.isObjectLiteralExpression(node)) {
        const names = node.properties.map((property) => (property.name && ts.isIdentifier(property.name) ? property.name.text : ''))
        if (names.includes('key') && names.includes('storage')) {
          const property = node.properties.find((p) => p.name && ts.isIdentifier(p.name) && p.name.text === 'key')
          if (property && ts.isPropertyAssignment(property)) add(property, 'redux-persist key', resolve(property.initializer, constants), 'persist:')
          else add(node, 'redux-persist key', { text: '', complete: false }, 'persist:')
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(ast)
  }
  return writes
}

// A cookie string is "name=value; ...": its name is what stands before the first "=".
function cookieName(expression: ts.Expression | undefined, constants: Map<string, string>): Resolved {
  if (!expression) return { text: '', complete: false }
  const whole = resolve(expression, constants)
  const equals = whole.text.indexOf('=')
  if (equals >= 0) return { text: whole.text.slice(0, equals), complete: true }
  return whole
}

// The writes that are not on the list, each as a sentence naming the key and where it is written.
function unlistedWrites(writes: Write[]): string[] {
  const problems: string[] = []
  for (const write of writes) {
    const where = `${write.file}:${write.line} (${write.via})`
    if (write.key === '') {
      problems.push(`${where} writes a key this test cannot work out; write it as a constant or a plain string`)
      continue
    }
    const listed = ALLOWED.some((entry) =>
      entry.kind === 'exact' ? write.complete && write.key === entry.name : write.key.startsWith(entry.name),
    )
    if (!listed) problems.push(`${where} writes "${write.key}"${write.complete ? '' : ' (and more)'}, which is not on the list`)
  }
  return problems
}

const SRC = __dirname

function isTestFile(file: string): boolean {
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(path.basename(file)) || file.split(path.sep).includes('__tests__')
}

function sourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...sourceFiles(full))
    else if (entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') && !isTestFile(full)) files.push(full)
  }
  return files
}

function realTree() {
  return sourceFiles(SRC).map((file) => ({ file: path.relative(SRC, file), text: fs.readFileSync(file, 'utf8') }))
}

describe('the browser storage and cookies this app writes (spec 0078, AC-26)', () => {
  it('writes only keys on the list, across every non test file under src', () => {
    expect(unlistedWrites(findStorageWrites(realTree()))).toEqual([])
  })

  it('finds each key on the list in the real code, so the scan cannot pass by seeing nothing', () => {
    const found = findStorageWrites(realTree())
    const keys = found.map((write) => write.key)
    for (const entry of ALLOWED) expect(keys).toContain(entry.name)
    // The SOS keys are written through constants (ENABLED_KEY, NOTIFIED_KEY) and the cookie through LANGUAGE_COOKIE.
    expect(found.find((write) => write.key === 'sosAlertsEnabled')?.file).toMatch(/sosAlerts\.ts$/)
    expect(found.find((write) => write.key === 'oc_lang')?.via).toBe('document.cookie')
    expect(found.find((write) => write.key === 'persist:opencourier')?.via).toBe('redux-persist key')
  })

  it('scans a real number of files', () => {
    expect(sourceFiles(SRC).length).toBeGreaterThan(100)
  })

  describe('the scanner itself, on small made up files', () => {
    const scan = (text: string, file = 'src/example.ts') => unlistedWrites(findStorageWrites([{ file, text }]))

    it('accepts the listed writes however they are spelled', () => {
      expect(scan("window.localStorage.setItem('sosAlertsEnabled', '1')")).toEqual([])
      expect(scan("const K = 'sosNotifiedIds'\nlocalStorage.setItem(K, '[]')")).toEqual([])
      expect(scan("document.cookie = `oc_lang=${language}; path=/`")).toEqual([])
      expect(scan("const persistConfig = { key: 'opencourier', storage }")).toEqual([])
    })

    it('fails, naming the key, for a new localStorage key', () => {
      const problems = scan("window.localStorage.setItem('oc_new_thing', '1')")
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('"oc_new_thing"')
      expect(problems[0]).toContain('src/example.ts:1')
    })

    it('fails for sessionStorage, for an assignment form, and for a helper that wraps setItem', () => {
      expect(scan("sessionStorage.setItem('tmp', '1')")[0]).toContain('"tmp"')
      expect(scan("localStorage['sneaky'] = '1'")[0]).toContain('"sneaky"')
      expect(scan("localStorage.direct = '1'")[0]).toContain('"direct"')
      expect(scan("function remember(store: Storage, k: string) { store.setItem('wrapped_key', k) }")[0]).toContain('"wrapped_key"')
    })

    it('fails when a listed key’s constant is renamed to an unlisted text', () => {
      const problems = scan("const ENABLED_KEY = 'sosAlertsOn'\nwindow.localStorage.setItem(ENABLED_KEY, '1')")
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('"sosAlertsOn"')
    })

    it('resolves a constant defined in another file', () => {
      const problems = unlistedWrites(
        findStorageWrites([
          { file: 'src/keys.ts', text: "export const THE_KEY = 'from_elsewhere'" },
          { file: 'src/use.ts', text: "import { THE_KEY } from './keys'\nlocalStorage.setItem(THE_KEY, '1')" },
        ]),
      )
      expect(problems[0]).toContain('"from_elsewhere"')
    })

    it('resolves a key inside the writing file first: a parameter sharing a listed constant’s name hides nothing', () => {
      const problems = unlistedWrites(
        findStorageWrites([
          { file: 'src/keys.ts', text: "export const KEY = 'sosAlertsEnabled'" },
          { file: 'src/use.ts', text: 'export function remember(KEY: string) { localStorage.setItem(KEY, "1") }' },
        ]),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('src/use.ts:1')
      expect(problems[0]).toContain('cannot work out')
    })

    it('resolves a key inside the writing file first: a local const sharing another file’s listed name is read for what it says', () => {
      const problems = unlistedWrites(
        findStorageWrites([
          { file: 'src/keys.ts', text: "export const KEY = 'sosAlertsEnabled'" },
          { file: 'src/use.ts', text: "export function remember() {\n  const KEY = 'oc_new_key'\n  localStorage.setItem(KEY, '1')\n}" },
        ]),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('"oc_new_key"')
      expect(problems[0]).toContain('src/use.ts:3')
    })

    it('still follows an imported constant when the file declares no such name itself', () => {
      const problems = unlistedWrites(
        findStorageWrites([
          { file: 'src/keys.ts', text: "export const KEY = 'sosAlertsEnabled'" },
          { file: 'src/use.ts', text: "import { KEY } from './keys'\nlocalStorage.setItem(KEY, '1')" },
        ]),
      )
      expect(problems).toEqual([])
    })

    it('fails for a cookie, written with = or +=, or by a header, that is not listed', () => {
      expect(scan("document.cookie = 'tracking=1; path=/'")[0]).toContain('"tracking"')
      expect(scan("document.cookie += 'other=1'")[0]).toContain('"other"')
      expect(scan("res.setHeader('Set-Cookie', 'session=abc; HttpOnly')")[0]).toContain('"session"')
    })

    it('fails for a redux-persist config under another key', () => {
      expect(scan("const config = { key: 'root', whitelist: ['auth'], storage }")[0]).toContain('"persist:root"')
    })

    it('fails for IndexedDB and cookie library writes', () => {
      expect(scan("indexedDB.open('cache-db')")[0]).toContain('"cache-db"')
      expect(scan("req.cookies.set('x', '1')")[0]).toContain('"x"')
    })

    it('fails, rather than skipping it, when the key cannot be worked out', () => {
      const problems = scan('localStorage.setItem(someFunction(), "1")')
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('cannot work out')
    })

    it('fails when a name is used for two different texts (it cannot tell which one is written)', () => {
      const problems = unlistedWrites(
        findStorageWrites([
          { file: 'src/a.ts', text: "const KEY = 'sosAlertsEnabled'" },
          { file: 'src/b.ts', text: "const KEY = 'oc_other'\nlocalStorage.setItem(KEY, '1')" },
        ]),
      )
      expect(problems).toHaveLength(1)
    })

    it('ignores reads, and a prefix only counts when the key really starts with a listed prefix', () => {
      expect(scan("localStorage.getItem('anything_at_all')")).toEqual([])
      expect(scan("localStorage.setItem(`sosAlertsEnabled_${id}`, '1')")[0]).toContain('not on the list')
    })
  })
})
