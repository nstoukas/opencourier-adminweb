import fs from 'fs'
import path from 'path'
import type { ComplaintListAdminArgs } from '@/backend-admin-sdk'

// Spec 0052 (AC-8; cross check 12, 13; binding value 5):
// Value 5 guard for complaints:
// 1. CourierAdminDto must never contain a field matching /complaint/i.
// 2. No screen, component or query in the couriers module lists, counts or ranks complaints per rider.
// 3. The admin complaints list query args (ComplaintListAdminArgs) has NO courier/rider filter.
describe('Value 5 guard — Complaints (spec 0052, AC-8; cross check 12, 13)', () => {
  it('ensures CourierAdminDto source file contains no field matching /complaint/i (AC-8, cross check 12)', () => {
    const courierDtoPath = path.resolve(__dirname, '../../backend-admin-sdk/src/models/CourierAdminDto.ts')
    expect(fs.existsSync(courierDtoPath)).toBe(true)

    const content = fs.readFileSync(courierDtoPath, 'utf-8')
    expect(content).not.toMatch(/complaint/i)
  })

  it('ensures ComplaintListAdminArgs takes exactly page, perPage, status, about, finding and deliveryId, never a courier or rider (cross check 13; spec 0075, AC-6; row 413)', () => {
    // Read from the interface's source, not from a sample object: a new field must turn this red.
    const complaintApiSource = fs.readFileSync(
      path.resolve(__dirname, '../../backend-admin-sdk/src/apis/ComplaintApi.ts'),
      'utf-8'
    )
    const listArgsInterfaceMatch = complaintApiSource.match(/interface ComplaintListAdminArgs\s*\{([^}]+)\}/)
    expect(listArgsInterfaceMatch).not.toBeNull()
    const interfaceBody = listArgsInterfaceMatch?.[1] ?? ''
    const code = interfaceBody
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter(Boolean)
      .join('\n')
    const fields = Array.from(code.matchAll(/(\w+)\??\s*:/g), (match) => match[1]).sort()
    expect(fields).toEqual(['about', 'deliveryId', 'finding', 'page', 'perPage', 'status'])
    expect(code).not.toMatch(/courier/i)
    expect(code).not.toMatch(/rider/i)

    // The type agrees: a sample using all six compiles and has those keys.
    const sampleArgs: Required<ComplaintListAdminArgs> = {
      page: 1,
      perPage: 20,
      status: 'DECIDED',
      about: 'RIDER',
      finding: 'UPHELD',
      deliveryId: 'del-1',
    }
    expect(Object.keys(sampleArgs).sort()).toEqual(fields)
  })

  it('verifies that no file in src/modules/couriers/ imports complaintApi or references complaints (AC-6, AC-8)', () => {
    const couriersDir = path.resolve(__dirname, '../couriers')
    if (!fs.existsSync(couriersDir)) return

    function getSourceFiles(dir: string): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      const files: string[] = []
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          files.push(...getSourceFiles(fullPath))
        } else if (
          (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
          !entry.name.includes('.test.')
        ) {
          files.push(fullPath)
        }
      }
      return files
    }

    const files = getSourceFiles(couriersDir)
    expect(files.length).toBeGreaterThan(0)

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8')
      expect(content).not.toMatch(/complaintApi/i)
      expect(content).not.toMatch(/complaintCount/i)
      expect(content).not.toMatch(/complaintsPerRider/i)
    }
  })

  it('proves that a planted complaint count in CourierAdminDto triggers the guard (AC-8)', () => {
    const fakeCourierDtoContent = `
      export interface CourierAdminDto {
        id: string;
        name: string;
        complaintCount: number;
      }
    `
    expect(fakeCourierDtoContent).toMatch(/complaint/i)
  })

  it('proves that a planted courierId filter in ComplaintListAdminArgs triggers the guard (cross check 13)', () => {
    const fakeArgs = `
      export interface ComplaintListAdminArgs {
        status?: ComplaintStatus;
        courierId?: string;
        page: number;
      }
    `
    expect(fakeArgs).toMatch(/courier/i)
  })
})

// Spec 0075 (row 267, AC-6, AC-8; binding value 5): a finding is never counted, scored or tallied per
// rider. No rider view in adminweb (the couriers module, the couriers pages, the courier DTOs and the
// courier API slices, and the couriers words) names a finding, and the complaint findings stay in the
// complaints module and its own words.
describe('Value 5 guard — complaint findings (spec 0075, row 267)', () => {
  const src = path.resolve(__dirname, '../..')

  function sourceFiles(dir: string): string[] {
    if (!fs.existsSync(dir)) return []
    const files: string[] = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) files.push(...sourceFiles(fullPath))
      else if (/\.tsx?$/.test(entry.name) && !entry.name.includes('.test.')) files.push(fullPath)
    }
    return files
  }

  const riderViewFiles = () => [
    ...sourceFiles(path.join(src, 'modules/couriers')),
    ...sourceFiles(path.join(src, 'pages/couriers')),
    ...fs
      .readdirSync(path.join(src, 'backend-admin-sdk/src/models'))
      .filter((name) => /^Courier.*\.ts$/.test(name) && !name.includes('.test.'))
      .map((name) => path.join(src, 'backend-admin-sdk/src/models', name)),
    path.join(src, 'api/couriersApi.ts'),
    path.join(src, 'api/courierAccountApi.ts'),
    path.join(src, 'i18n/resources/en/couriers.ts'),
    path.join(src, 'i18n/resources/el/couriers.ts'),
  ]

  // A finding by name, its codes, its words in both languages, or the complaint display helpers.
  const FINDING_PATTERNS = [
    /finding/i,
    /\bNO_FAULT\b/,
    /\bUPHELD\b/,
    /\bUNCLEAR\b/,
    /εύρημα|ευρήματ/i,
    /Βάσιμ/,
    /υπαιτιότητα/,
    /complaintDisplay/,
    /complaintApi/,
  ]

  it('finds the rider views it scans (so an empty scan cannot pass)', () => {
    const files = riderViewFiles()
    expect(files.length).toBeGreaterThan(10)
    for (const file of files) expect(fs.existsSync(file)).toBe(true)
    expect(files.some((file) => file.endsWith('CourierDetails.tsx'))).toBe(true)
    expect(files.some((file) => file.endsWith('pages/couriers/index.tsx'))).toBe(true)
  })

  it('no rider view names a finding, a finding count or score, or the complaint helpers', () => {
    const hits: string[] = []
    for (const file of riderViewFiles()) {
      const content = fs.readFileSync(file, 'utf-8')
      for (const pattern of FINDING_PATTERNS) {
        if (pattern.test(content)) hits.push(`${path.relative(src, file)} matches ${pattern}`)
      }
    }
    expect(hits).toEqual([])
  })

  it('only the complaints module, its words and the complaint SDK and API name a finding code', () => {
    const allowed = [
      /^modules\/complaints\//,
      /^backend-admin-sdk\/src\/apis\/ComplaintApi\.ts$/,
      /^api\/complaintApi\.ts$/,
      /^i18n\/resources\/(en|el)\/complaints\.ts$/,
    ]
    const hits = sourceFiles(src)
      .map((file) => path.relative(src, file))
      .filter((file) => !allowed.some((pattern) => pattern.test(file)))
      .filter((file) => /\bNO_FAULT\b|\bUPHELD\b|ComplaintFinding|COMPLAINT_FINDINGS/.test(fs.readFileSync(path.join(src, file), 'utf-8')))
    expect(hits).toEqual([])
  })

  it('nothing in the complaints module counts, groups or sorts findings by rider', () => {
    const hits: string[] = []
    for (const file of sourceFiles(path.join(src, 'modules/complaints'))) {
      const content = fs.readFileSync(file, 'utf-8')
      for (const pattern of [
        /finding\w*Count|countFinding|findingsPer|findingTally|upheldCount|riderScore/i,
        /groupBy|\.reduce\(/,
        /sort\w*\([^)]*(aboutCourier|courier|rider)/i,
      ]) {
        if (pattern.test(content)) hits.push(`${path.relative(src, file)} matches ${pattern}`)
      }
    }
    expect(hits).toEqual([])
  })
})
