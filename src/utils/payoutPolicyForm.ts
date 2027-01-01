import type { PayoutPolicyName } from '@/backend-admin-sdk'
import { policyNames as namesEl } from '@/i18n/resources/el/policyNames'
import { policyNames as namesEn } from '@/i18n/resources/en/policyNames'
import { keyMessage, type ShownMessage } from '@/i18n/shownMessage'
import { codeInWords } from './payoutPolicyName'
import { listPayoutPolicies } from './reassignmentPayout'

// Represents a single editable row in the reassignment payout policy editor.
export type PayoutPolicyRow = {
  id: string
  // What past deliveries store, so it never changes once saved. null on a new row, which gets its code on Save (row 390).
  code: string | null
  // The policy's name in Greek and in English.
  el: string
  en: string
  percent: string
}

// Form state containing editable rows and selected default row ID.
export type PayoutPolicyFormState = {
  rows: PayoutPolicyRow[]
  defaultRowId: string
}

// Result of validating and building reassignment payout policy data. Each error is a translation key with
// its values (spec 0054), so the editor keeps it in state and words it in the reader's language when drawn.
export type BuiltPayoutPolicies =
  | {
      ok: true
      policies: Record<string, number>
      names: Record<string, PayoutPolicyName>
      defaultPolicy: string
    }
  | { ok: false; errors: ShownMessage[] }

// What the name boxes start with: the saved name, else the built in words, else the code as English words and no Greek.
function startingName(code: string, names: Record<string, PayoutPolicyName> | undefined): PayoutPolicyName {
  const saved = names?.[code]
  if (saved) return saved
  // Read from both languages' texts at once; t() would give only the reader's.
  const builtInEl: Record<string, string> = namesEl
  const builtInEn: Record<string, string> = namesEn
  return { el: builtInEl[code] ?? '', en: builtInEn[code] ?? codeInWords(code) }
}

// Maps backend policy record, default policy and saved names into editable form state.
export function policiesToRows(
  policies: Record<string, number> | null | undefined,
  defaultPolicy: string | null | undefined,
  names?: Record<string, PayoutPolicyName>,
): PayoutPolicyFormState {
  const options = listPayoutPolicies(policies, defaultPolicy)
  const rows: PayoutPolicyRow[] = options.map((option, index) => {
    const { el, en } = startingName(option.key, names)
    return { id: `policy-${index}`, code: option.key, el, en, percent: String(option.percent) }
  })

  const defaultRow = rows.find((row) => row.code === defaultPolicy)
  const firstRow = rows[0]
  const defaultRowId = defaultRow ? defaultRow.id : firstRow ? firstRow.id : ''

  return { rows, defaultRowId }
}

// A new policy's code, from its English name: "Rain pay" is RAIN_PAY, or RAIN_PAY_2 when that one is taken.
function newCode(englishName: string, taken: Set<string>): string {
  const base =
    englishName
      // NFD splits "é" into "e" and its accent, and \u0300-\u036f are the accents, so "Café" is CAFE.
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'POLICY'
  let code = base
  for (let number = 2; taken.has(code); number += 1) code = `${base}_${number}`
  return code
}

// The names more than one row has, ignoring case. Greek is compared with Greek and English with English.
function repeatedNames(names: string[]): string[] {
  const lowerCased = names.map((name) => name.toLowerCase())
  // Each repeated name once: only its second place in the list counts.
  return names.filter((name, index) => {
    const before = lowerCased.slice(0, index).filter((other) => other === name.toLowerCase())
    return name !== '' && before.length === 1
  })
}

// Validates policy form state and produces payload object or array of error messages.
// `takenCodes`: the codes a new row may not get, those of removed policies included.
export function buildPayoutPolicyInput(state: PayoutPolicyFormState, takenCodes: string[]): BuiltPayoutPolicies {
  const errors: ShownMessage[] = []
  const rows = state.rows.map((row) => ({ ...row, el: row.el.trim(), en: row.en.trim() }))

  if (rows.length === 0) {
    errors.push(keyMessage('settings.payoutPolicies.errors.none'))
  }

  rows.forEach((row, index) => {
    const position = index + 1

    if (row.el === '' || row.en === '') {
      errors.push(keyMessage('settings.payoutPolicies.errors.nameRequired', { position }))
    }

    if (row.percent.trim() === '') {
      errors.push(keyMessage('settings.payoutPolicies.errors.percentRequired', { position }))
    } else {
      const percent = Number(row.percent)
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
        errors.push(keyMessage('settings.payoutPolicies.errors.percentRange', { position }))
      }
    }
  })

  // A Set keeps each name once: two rows may share the same word in both languages.
  const repeated = new Set([
    ...repeatedNames(rows.map((row) => row.el)),
    ...repeatedNames(rows.map((row) => row.en)),
  ])
  repeated.forEach((name) => {
    errors.push(keyMessage('settings.payoutPolicies.errors.duplicate', { name }))
  })

  const hasDefaultRow = rows.some((row) => row.id === state.defaultRowId)
  if (rows.length > 0 && !hasDefaultRow) {
    errors.push(keyMessage('settings.payoutPolicies.errors.chooseDefault'))
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  const taken = new Set([...takenCodes, ...rows.map((row) => row.code ?? '')])
  const policies: Record<string, number> = {}
  const names: Record<string, PayoutPolicyName> = {}
  let defaultPolicy = ''
  rows.forEach((row) => {
    // `??`: a saved policy keeps its code whatever it is called now, so past deliveries still find its name.
    const code = row.code ?? newCode(row.en, taken)
    taken.add(code)
    policies[code] = Number(row.percent)
    names[code] = { el: row.el, en: row.en }
    if (row.id === state.defaultRowId) defaultPolicy = code
  })

  return { ok: true, policies, names, defaultPolicy }
}
