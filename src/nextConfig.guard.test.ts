// Spec 0120 (AC-1, AC-2, AC-13, AC-14): guards package.json and next.config.js so Next stays pinned
// to an exact 16+ version, webpack stays enforced, old browsers stay listed, and unused Next features stay off.
import fs from 'fs'
import path from 'path'

const REPO_ROOT = path.resolve(__dirname, '..')
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json')
const NEXT_CONFIG_PATH = path.join(REPO_ROOT, 'next.config.js')

// Exact semver with no range prefix (^, ~, >=, *, etc.) and major >= minMajor.
function isExactVersionAtLeast(version: unknown, minMajor: number): boolean {
  if (typeof version !== 'string') return false
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) return false
  return Number(match[1]) >= minMajor
}

function readPackageJson(): {
  browserslist?: unknown
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
} {
  return JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'))
}

function loadNextConfig(): Record<string, unknown> {
  // Delete from require cache so the file is always read freshly from disk.
  delete require.cache[require.resolve(NEXT_CONFIG_PATH)]
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require(NEXT_CONFIG_PATH) as Record<string, unknown>
}

describe('Next.js version, webpack, browserslist and config guards (spec 0120)', () => {
  it('exact version helper rejects ranges (^, ~) and older majors while accepting exact 16+ versions', () => {
    expect(isExactVersionAtLeast('16.5.3', 16)).toBe(true)
    expect(isExactVersionAtLeast('16.6.0', 16)).toBe(true)
    expect(isExactVersionAtLeast('17.0.0', 16)).toBe(true)

    expect(isExactVersionAtLeast('^16.5.3', 16)).toBe(false)
    expect(isExactVersionAtLeast('~16.5.3', 16)).toBe(false)
    expect(isExactVersionAtLeast('>=16.5.3', 16)).toBe(false)
    expect(isExactVersionAtLeast('15.5.3', 16)).toBe(false)
    expect(isExactVersionAtLeast('13.5.3', 16)).toBe(false)
    expect(isExactVersionAtLeast(undefined, 16)).toBe(false)
  })

  it('package.json pins next (and eslint-config-next if present) to an exact version of major 16 or newer (AC-1)', () => {
    const pkg = readPackageJson()
    const nextVersion = pkg.dependencies?.next ?? pkg.devDependencies?.next

    expect(nextVersion).toBeDefined()
    expect(isExactVersionAtLeast(nextVersion, 16)).toBe(true)

    const eslintNextVersion = pkg.dependencies?.['eslint-config-next'] ?? pkg.devDependencies?.['eslint-config-next']
    if (eslintNextVersion !== undefined) {
      expect(isExactVersionAtLeast(eslintNextVersion, 16)).toBe(true)
    }
  })

  it('package.json passes --webpack in both dev and build scripts (AC-2)', () => {
    const pkg = readPackageJson()
    const devScript = pkg.scripts?.dev ?? ''
    const buildScript = pkg.scripts?.build ?? ''

    expect(devScript).toMatch(/(^|\s)--webpack(\s|$)/)
    expect(buildScript).toMatch(/(^|\s)--webpack(\s|$)/)
  })

  it('package.json names chrome 109, edge 109, firefox 115, and safari 15.6 in browserslist (AC-14)', () => {
    const pkg = readPackageJson()

    expect(Array.isArray(pkg.browserslist)).toBe(true)
    expect(pkg.browserslist).toEqual(
      expect.arrayContaining(['chrome 109', 'edge 109', 'firefox 115', 'safari 15.6']),
    )
  })

  it('next.config.js turns off agentRules, agentUpgrade and image optimization, keeps webpack, and sets no turbopack (AC-2, AC-3, AC-13)', () => {
    const config = loadNextConfig()
    const experimental = config.experimental as Record<string, unknown> | undefined
    const images = config.images as Record<string, unknown> | undefined

    expect(config.agentRules).toBe(false)
    expect(experimental?.agentUpgrade).toBe(false)
    expect(images?.unoptimized).toBe(true)
    expect(typeof config.webpack).toBe('function')
    expect('turbopack' in config).toBe(false)
    expect(config.turbopack).toBeUndefined()
  })
})
