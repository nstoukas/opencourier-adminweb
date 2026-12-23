// Spec 0105 (AC-18): admin asks Google for nothing any more. Reads every non test source file under src and the
// dependencies in package.json, and fails if Google's map or place search comes back. GOOGLE_MATRIX_API is the name
// of a backend setting that the settings page lists, not a call to Google, so it stays.
import fs from 'fs'
import path from 'path'

const SRC = __dirname

// Google's addresses, its script's global, its key and the two packages.
const GOOGLE =
  /maps\.googleapis|places\.googleapis|maps\.google\.|google\.maps|google[ _-]?(maps|places)|react-google-maps|use-places-autocomplete/i

function isTestFile(file: string): boolean {
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(path.basename(file)) || file.split(path.sep).includes('__tests__')
}

function nonTestSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return nonTestSourceFiles(full)
    return isTestFile(full) ? [] : [full]
  })
}

describe('nothing is asked of Google (spec 0105, AC-18)', () => {
  it('the pattern catches the old search and not the backend setting', () => {
    for (const bad of [
      'https://maps.googleapis.com/maps/api/js?libraries=places',
      "import { useLoadScript } from '@react-google-maps/api'",
      "import usePlacesAutocomplete from 'use-places-autocomplete'",
      'process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY',
      'new window.google.maps.Geocoder()',
    ]) {
      expect({ bad, caught: GOOGLE.test(bad) }).toEqual({ bad, caught: true })
    }
    expect(GOOGLE.test("GOOGLE_MATRIX_API: 'Google Matrix API'")).toBe(false)
  })

  it('no source file under src names Google’s maps or places', () => {
    const files = nonTestSourceFiles(SRC)
    // The files it is meant to guard are among those read.
    expect(files.map((file) => path.basename(file))).toEqual(
      expect.arrayContaining(['AddressSearch.tsx', 'PickupPoint.tsx', '_app.tsx']),
    )

    const offenders = files.filter((file) => GOOGLE.test(fs.readFileSync(file, 'utf8')))

    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([])
  })

  it('package.json depends on no Google map or places package', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(SRC, '..', 'package.json'), 'utf8'))
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })

    expect(names).toContain('next')
    expect(names.filter((name) => /google|use-places/i.test(name))).toEqual([])
  })
})
