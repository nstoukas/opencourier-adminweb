// Row 264 (review ruling): parity check for the two phone rules copied from opencourier-backend:
// 1. src/utils/phone.ts (compactPhone / PHONE_NUMBER) <-> ../opencourier-backend/src/domains/config/dispatch-phone-number.ts
// 2. src/modules/couriers/courierAccountRules.ts (compactEmergencyPhone) <-> ../opencourier-backend/src/domains/courier/emergency-contact-phone.ts
//
// Honours OPENCOURIER_BACKEND_DIR and REQUIRE_BACKEND=1 via src/test-utils/backendCopies.ts.
// When emergency-contact-phone.ts is not yet on the checked-out backend branch, that comparison
// warns naming the missing file and skips (or fails when REQUIRE_BACKEND=1).
import fs from 'fs'
import os from 'os'
import path from 'path'
import ts from 'typescript'
import { compactPhone } from '@/utils/phone'
import { compactEmergencyPhone } from '@/modules/couriers/courierAccountRules'
import {
  assertBackendFilesExist,
  getBackendPaths,
  loadBackendSharedFile,
  warnBackendAbsentOnce,
} from './backendCopies'

const ADMIN_PHONE_FILE = path.resolve(__dirname, '../utils/phone.ts')
const ADMIN_COURIER_RULES_FILE = path.resolve(__dirname, '../modules/couriers/courierAccountRules.ts')

const DISPATCH_PHONE_REL = 'src/domains/config/dispatch-phone-number.ts'
const EMERGENCY_PHONE_REL = 'src/domains/courier/emergency-contact-phone.ts'

// Inputs covering formatting characters, boundary lengths, local vs international, and invalid shapes.
const DISPATCH_PHONE_SAMPLES = [
  '',
  '   ',
  '()- .',
  '+30 24210 21421',
  '(2421) 0-21421',
  '+30.24210.21421',
  '12',
  '+12',
  '123',
  '+123',
  '123456789012345',
  '+123456789012345',
  '1234567890123456',
  '+1234567890123456',
  '+30 242x',
  '++302421021421',
  '24210+21421',
  '+',
  // Row 349: the extra 0 of a Greek number.
  '+30 (0)24210 21421',
  '+30 (0)24210 2142',
  '+30 (0)24210 214210',
  '+30 (0)04210 21421',
  '+300',
  '3001234567',
  '0030 24210 21421',
  '+39 06 6982 1234',
]

const EMERGENCY_PHONE_SAMPLES = [
  '',
  '   ',
  '()- .',
  '+30 690 000 0000',
  '+30 (690) 000-00.00',
  '6900000000',
  '210 1234567',
  '+0306900000000',
  '+123456',
  '+1234567',
  '+123456789012345',
  '+1234567890123456',
  '+30 690abc0000',
  '++306900000000',
  '+',
  // Row 349: the extra 0 of a Greek number.
  '+30 (0)691 234 5678',
  '+30 (0)691 234 567',
  '+30 (0)691 234 56789',
  '+30 (0)091 234 5678',
  '+39 06 6982 1234',
  '+33 (0)6 12 34 56 78',
  '+1 300 555 0199',
]

// Reads every regex literal inside a named top-level function (or const) from a TypeScript file.
function readRegexLiteralsInFunction(filePath: string, functionName: string): string[] {
  const code = fs.readFileSync(filePath, 'utf-8')
  const sf = ts.createSourceFile(path.basename(filePath), code, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  let matchedFn = false

  const collect = (node: ts.Node) => {
    if (ts.isRegularExpressionLiteral(node)) {
      found.push(node.getText(sf))
    }
    ts.forEachChild(node, collect)
  }

  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === functionName) {
      matchedFn = true
      collect(stmt)
    }
  }
  if (!matchedFn) {
    throw new Error(`Function '${functionName}' not found in ${filePath}`)
  }
  return found
}

// Reads the regex literal assigned to a top-level `const NAME = /.../` in a TypeScript file.
function readConstRegexLiteral(filePath: string, constName: string): string {
  const code = fs.readFileSync(filePath, 'utf-8')
  const sf = ts.createSourceFile(path.basename(filePath), code, ts.ScriptTarget.Latest, true)

  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue
    for (const decl of stmt.declarationList.declarations) {
      if (
        ts.isIdentifier(decl.name) &&
        decl.name.text === constName &&
        decl.initializer &&
        ts.isRegularExpressionLiteral(decl.initializer)
      ) {
        return decl.initializer.getText(sf)
      }
    }
  }
  throw new Error(`Regex constant '${constName}' not found in ${filePath}`)
}

// Compares adminweb's compactPhone with the backend's dispatch-phone-number.ts (regexes + behaviour).
function assertDispatchPhoneParity(
  adminPhoneFile: string,
  adminFn: (typed: string) => string | null,
  backendDispatchPhoneFile: string
) {
  const adminPattern = readConstRegexLiteral(adminPhoneFile, 'PHONE_NUMBER')
  const backendPattern = readConstRegexLiteral(backendDispatchPhoneFile, 'PHONE_NUMBER')
  expect(adminPattern).toBe(backendPattern)

  const adminStrip = readRegexLiteralsInFunction(adminPhoneFile, 'compactPhone')
  const backendStrip = readRegexLiteralsInFunction(backendDispatchPhoneFile, 'normalizeDispatchPhoneNumber')
  expect(adminStrip).toEqual(backendStrip)

  const backendMod = loadBackendSharedFile<{
    normalizeDispatchPhoneNumber: (typed: string) => string | null
  }>(backendDispatchPhoneFile)
  expect(typeof backendMod.normalizeDispatchPhoneNumber).toBe('function')

  for (const sample of DISPATCH_PHONE_SAMPLES) {
    expect({ sample, result: adminFn(sample) }).toEqual({
      sample,
      result: backendMod.normalizeDispatchPhoneNumber(sample),
    })
  }
}

// Compares adminweb's compactEmergencyPhone with the backend's emergency-contact-phone.ts (regexes + behaviour).
function assertEmergencyPhoneParity(
  adminCourierRulesFile: string,
  adminFn: (typed: string) => string | null,
  backendEmergencyPhoneFile: string
) {
  // In courierAccountRules.ts, compactEmergencyPhone holds [stripRegex, internationalRegex] inline.
  const adminRegexes = readRegexLiteralsInFunction(adminCourierRulesFile, 'compactEmergencyPhone')
  const backendInternational = readConstRegexLiteral(backendEmergencyPhoneFile, 'INTERNATIONAL_NUMBER')
  const backendFnRegexes = readRegexLiteralsInFunction(backendEmergencyPhoneFile, 'normalizeEmergencyContactPhone')

  expect(adminRegexes).toEqual([...backendFnRegexes, backendInternational])

  const backendMod = loadBackendSharedFile<{
    normalizeEmergencyContactPhone: (typed: string) => string | null
  }>(backendEmergencyPhoneFile)
  expect(typeof backendMod.normalizeEmergencyContactPhone).toBe('function')

  for (const sample of EMERGENCY_PHONE_SAMPLES) {
    expect({ sample, result: adminFn(sample) }).toEqual({
      sample,
      result: backendMod.normalizeEmergencyContactPhone(sample),
    })
  }
}

// Decides whether a single optional backend file check should skip (warning loudly) or run.
function decideSingleFileCheck(
  filePath: string,
  paths: ReturnType<typeof getBackendPaths>,
  warn: (message: string) => void = console.warn
): { skip: boolean } {
  if (paths.shouldSkip) {
    warnBackendAbsentOnce(paths.backendDir, 'phone rules parity checks')
    return { skip: true }
  }
  if (fs.existsSync(filePath)) {
    return { skip: false }
  }
  if (paths.requireBackend) {
    // Let the test run so assertBackendFilesExist fails explicitly under REQUIRE_BACKEND=1.
    return { skip: false }
  }
  warn(
    `WARNING: Backend rule file not found at ${filePath}. ` +
      'Skipping emergency phone parity check (set REQUIRE_BACKEND=1 to fail instead).'
  )
  return { skip: true }
}

const backendPaths = getBackendPaths()
if (backendPaths.shouldSkip) {
  warnBackendAbsentOnce(backendPaths.backendDir, 'phone rules parity checks')
}

const dispatchPhonePath = path.join(backendPaths.backendDir, DISPATCH_PHONE_REL)
const emergencyPhonePath = path.join(backendPaths.backendDir, EMERGENCY_PHONE_REL)

const itDispatch = backendPaths.shouldSkip ? it.skip : it
const emergencyDecision = decideSingleFileCheck(emergencyPhonePath, backendPaths)
const itEmergency = emergencyDecision.skip ? it.skip : it

describe('Phone rule parity with opencourier-backend (row 264 ruling)', () => {
  itDispatch('src/utils/phone.ts matches backend dispatch-phone-number.ts (PHONE_NUMBER, strip pattern, and behaviour)', () => {
    assertBackendFilesExist(backendPaths, { 'dispatch phone rule': dispatchPhonePath })
    assertDispatchPhoneParity(ADMIN_PHONE_FILE, compactPhone, dispatchPhonePath)
  })

  itEmergency(
    'src/modules/couriers/courierAccountRules.ts compactEmergencyPhone matches backend emergency-contact-phone.ts (INTERNATIONAL_NUMBER, strip pattern, and behaviour)',
    () => {
      assertBackendFilesExist(backendPaths, { 'emergency contact phone rule': emergencyPhonePath })
      assertEmergencyPhoneParity(ADMIN_COURIER_RULES_FILE, compactEmergencyPhone, emergencyPhonePath)
    }
  )

  describe('parity guard self-checks (proves drift and missing-file rules fail when they should)', () => {
    function withTempFile(name: string, content: string, run: (filePath: string) => void) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-parity-'))
      const filePath = path.join(dir, name)
      fs.writeFileSync(filePath, content, 'utf-8')
      try {
        run(filePath)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }

    it('passes on a matching dispatch-phone-number.ts and fails when PHONE_NUMBER drifts ({3,15} vs {3,16})', () => {
      const matchingBackend = [
        'const PHONE_NUMBER = /^(?!\\+300)\\+?[0-9]{3,15}$/',
        'export function normalizeDispatchPhoneNumber(typed: string): string | null {',
        '  const compact = typed.replace(/[\\s().-]/g, "").replace(/^\\+300(?=[0-9]{10}$)/, "+30")',
        '  if (compact === "") return ""',
        '  return PHONE_NUMBER.test(compact) ? compact : null',
        '}',
      ].join('\n')

      withTempFile('dispatch-phone-number.ts', matchingBackend, (scratchPath) => {
        expect(() => assertDispatchPhoneParity(ADMIN_PHONE_FILE, compactPhone, scratchPath)).not.toThrow()
      })

      const driftedBackend = matchingBackend.replace('{3,15}', '{3,16}')
      withTempFile('dispatch-phone-number.ts', driftedBackend, (scratchPath) => {
        expect(() => assertDispatchPhoneParity(ADMIN_PHONE_FILE, compactPhone, scratchPath)).toThrow()
      })
    })

    it('passes on a matching emergency-contact-phone.ts and fails when INTERNATIONAL_NUMBER drifts', () => {
      const matchingBackend = [
        'const INTERNATIONAL_NUMBER = /^\\+(?!300)[1-9][0-9]{6,14}$/',
        'export function normalizeEmergencyContactPhone(typed: string): string | null {',
        '  const compact = typed.replace(/[\\s().-]/g, "").replace(/^\\+300(?=[0-9]{10}$)/, "+30")',
        '  if (compact === "") return ""',
        '  return INTERNATIONAL_NUMBER.test(compact) ? compact : null',
        '}',
      ].join('\n')

      withTempFile('emergency-contact-phone.ts', matchingBackend, (scratchPath) => {
        expect(() =>
          assertEmergencyPhoneParity(ADMIN_COURIER_RULES_FILE, compactEmergencyPhone, scratchPath)
        ).not.toThrow()
      })

      const driftedBackend = matchingBackend.replace('{6,14}', '{6,15}')
      withTempFile('emergency-contact-phone.ts', driftedBackend, (scratchPath) => {
        expect(() =>
          assertEmergencyPhoneParity(ADMIN_COURIER_RULES_FILE, compactEmergencyPhone, scratchPath)
        ).toThrow()
      })
    })

    it('warns naming the missing file and skips when emergency-contact-phone.ts is absent, and does not skip under REQUIRE_BACKEND=1', () => {
      const missingFile = path.join(os.tmpdir(), 'definitely-missing-emergency-contact-phone.ts')
      const warnings: string[] = []

      const normalPaths = getBackendPaths({
        defaultDir: os.tmpdir(),
        env: { OPENCOURIER_BACKEND_DIR: os.tmpdir() },
      })
      const normalDecision = decideSingleFileCheck(missingFile, normalPaths, (msg) => warnings.push(msg))
      expect(normalDecision.skip).toBe(true)
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain(missingFile)

      const strictPaths = getBackendPaths({
        defaultDir: os.tmpdir(),
        env: { OPENCOURIER_BACKEND_DIR: os.tmpdir(), REQUIRE_BACKEND: '1' },
      })
      const strictDecision = decideSingleFileCheck(missingFile, strictPaths, () => {})
      expect(strictDecision.skip).toBe(false)
      expect(() =>
        assertBackendFilesExist(strictPaths, { 'emergency contact phone rule': missingFile })
      ).toThrow(missingFile)
    })
  })
})
