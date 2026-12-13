// Spec 0077 (row 271, adminweb half), AC-7: no web map here may call a public tile server. Reads every non
// test source file under src and fails on any tile.openstreetmap.org (with or without a {s}. part), and on
// any http:// or https:// literal in CoopTileLayer itself (its credit links live in mapAttribution.ts).
import fs from 'fs'
import path from 'path'

const SRC = __dirname
const COOP_TILE_LAYER = path.join(SRC, 'components', 'map', 'CoopTileLayer.tsx')
// The map tests that used to stub a TileLayer with a URL (AC-7: they no longer assert one).
const MAP_TESTS = [
  path.join(SRC, 'modules', 'dispatch', 'DispatchMap.test.tsx'),
  path.join(SRC, 'modules', 'sos', 'SosTrailMap.test.tsx'),
  path.join(SRC, 'modules', 'partners', 'components', 'PickupPinMap.test.tsx'),
]

const PUBLIC_TILES = /tile\.openstreetmap\.org/i
const WEB_ADDRESS = /https?:\/\//gi

function isTestFile(file: string): boolean {
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(path.basename(file)) || file.split(path.sep).includes('__tests__')
}

function nonTestSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...nonTestSourceFiles(full))
    else if (entry.isFile() && !isTestFile(full)) files.push(full)
  }
  return files
}

describe('no public tiles (spec 0077, AC-7)', () => {
  it('the pattern catches both forms of the public tile address and not the co-op file', () => {
    expect(PUBLIC_TILES.test('https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(true)
    expect(PUBLIC_TILES.test('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(true)
    expect(PUBLIC_TILES.test('/tiles/area.pmtiles')).toBe(false)
  })

  it('reads the map sources it is meant to guard', () => {
    const files = nonTestSourceFiles(SRC).map((file) => path.relative(SRC, file))
    for (const map of [
      'components/Map.tsx',
      'components/map/CoopTileLayer.tsx',
      'modules/dispatch/DispatchMap.tsx',
      'modules/sos/SosTrailMap.tsx',
      'modules/partners/components/PickupPinMap.tsx',
    ]) {
      expect(files).toContain(map.split('/').join(path.sep))
    }
  })

  it('no non test source file under src names tile.openstreetmap.org', () => {
    const offenders = nonTestSourceFiles(SRC)
      .filter((file) => PUBLIC_TILES.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC, file))

    expect(offenders).toEqual([])
  })

  it('CoopTileLayer.tsx holds no http:// or https:// literal', () => {
    const source = fs.readFileSync(COOP_TILE_LAYER, 'utf8')

    expect(source.match(WEB_ADDRESS) ?? []).toEqual([])
  })

  it('the existing map tests assert no TileLayer URL', () => {
    for (const file of MAP_TESTS) {
      const source = fs.readFileSync(file, 'utf8')
      expect({ file: path.relative(SRC, file), publicTiles: PUBLIC_TILES.test(source) }).toEqual({
        file: path.relative(SRC, file),
        publicTiles: false,
      })
      expect({ file: path.relative(SRC, file), urlStub: /data-url|\bTileLayer:/.test(source) }).toEqual({
        file: path.relative(SRC, file),
        urlStub: false,
      })
    }
  })
})
