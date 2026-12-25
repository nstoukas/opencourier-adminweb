import React, { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/admin-web-components'
import { useGetSettingChangesQuery } from '@/api/reviewRequestApi'
import type { PayoutPolicyName, SettingChangeAdminDto, ShiftSlotFieldsAdmin } from '@/backend-admin-sdk'
import type { Language } from '@/i18n/language'
import { useFormat } from '@/i18n/useFormat'
import { describeDateValues, describeSlot, isDateValues } from '@/modules/shift-slots/shiftSlotDisplay'
import { athensDayTime } from '@/utils/athensMonth'
import { payoutPolicyName } from '@/utils/payoutPolicyName'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { useSection } from '../openSection'
import { SETTINGS, presetsOf, settingName } from '../settingsDiff'
import { PUBLIC_PAGES, SettingsSection, optionLabel } from './SettingsCards'

export const CHANGE_HISTORY_PAGE_SIZE = 20

// A stored value, short enough for a table cell: a number, a word, a switch, a list, or an object. A shift slot, a
// removal reason and the chat phrases read in words (row 389); any other object shows as "name: value" pairs. "none" stands for a
// create or a removal. The stored names and values are data, shown as stored; only none, on and off are
// the page's own words, so it takes `t` (from useTranslation).
// Row 255: with the setting's `key`, a choice reads in the page's own words ("Whenever the two orders fit"), as
// the save bar shows it, never its code ("WHENEVER_FITS"); a value of a setting the page does not know stays as stored.
// Row 255 rulings: the pay policy menu is stored as { policy name: percent }, so in its value the names are the
// object's keys; they read in words too ("Full compensation: 100"), as the policy select shows them. The menu's default
// policy is a bare name with no select on this page, so it is worded the same way.
const POLICY_MENU_KEY = 'reassignmentPayoutPolicies'
const POLICY_NAME_KEY = 'reassignmentPayoutDefaultPolicy'
// Row 390: the policies' names, stored as { code: { el, en } }.
const POLICY_NAMES_KEY = 'reassignmentPayoutPolicyNames'

type PolicyNames = Record<string, PayoutPolicyName>

type PlainObject = Record<string, unknown>

// `value is PlainObject` (a type guard): where this returns true, TypeScript knows the value is an object with keys.
function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// "Φαγητό όχι έτοιμο / Food not ready, Πληρώνεται στον διανομέα, Χρεώνεται στο κατάστημα".
function removalReasonWords(t: TFunction, reason: PlainObject): string {
  return [
    // Both labels, so a change to only one of them shows. An old row has no Greek one.
    [reason.labelEl, reason.label].filter(Boolean).join(' / '),
    t(reason.paidToRider ? 'settings.removalReasons.paid' : 'settings.removalReasons.notPaid'),
    t(reason.chargedToRestaurant ? 'settings.removalReasons.charged' : 'settings.removalReasons.notCharged'),
  ].join(', ')
}

// A type guard too: every field a slot's words need is there.
function isSlot(value: PlainObject): value is PlainObject & ShiftSlotFieldsAdmin {
  return ['weekday', 'startMinute', 'endMinute', 'riderCap'].every((field) => typeof value[field] === 'number')
}

// "Βροχή / Rain, Πλήρης αποζημίωση / Full compensation": both languages, so a change to only one of them shows.
function policyNamesWords(value: PlainObject): string {
  return Object.values(value)
    .map((name) => (isPlainObject(name) ? [name.el, name.en].filter(Boolean).join(' / ') : String(name)))
    .join(', ')
}

function describeList(
  t: TFunction,
  list: unknown[],
  key: string | undefined,
  language: Language,
  policyNames?: PolicyNames,
): string {
  if (list.length === 0) return t('settings.changeHistory.none')
  if (SETTINGS.find((setting) => setting.key === key)?.kind === 'presets') {
    return presetsOf(list)
      .map((preset) => [preset.el, preset.en].filter(Boolean).join(' / '))
      .join(' · ')
  }
  return list.map((part) => describeSettingValue(t, part, key, language, policyNames)).join(', ')
}

function describeObject(
  t: TFunction,
  value: PlainObject,
  key: string | undefined,
  language: Language,
  policyNames?: PolicyNames,
): string {
  if (key === 'removalReason' && typeof value.label === 'string') return removalReasonWords(t, value)
  if (key === 'shiftSlot' && isSlot(value)) return describeSlot(value, t, language)
  if (key === 'shiftDate' && isDateValues(value)) return describeDateValues(value, t, language)
  const entries = Object.entries(value)
  if (entries.length === 0) return t('settings.changeHistory.none')
  if (key === POLICY_NAMES_KEY) return policyNamesWords(value)
  return entries
    .map(([name, part]) => {
      const shownName = key === POLICY_MENU_KEY ? payoutPolicyName(t, name, policyNames, language) : name
      return `${shownName}: ${describeSettingValue(t, part)}`
    })
    .join(', ')
}

// `language` words a shift's day and a pay policy; it is left out where no key is given. `policyNames` is what the co-op
// calls its pay policies now (row 390).
export function describeSettingValue(
  t: TFunction,
  value: unknown,
  key?: string,
  language: Language = 'el',
  policyNames?: PolicyNames,
): string {
  // Spec 0111: a date with no change of its own is as usual, not "none".
  if (key === 'shiftDate' && value === null) return t('shiftSlots.date.state.asUsual')
  if (value === null || value === undefined || value === '') return t('settings.changeHistory.none')
  if (typeof value === 'boolean') return t(value ? 'settings.changeHistory.on' : 'settings.changeHistory.off')
  if (typeof value === 'string') {
    if (key === POLICY_NAME_KEY) return payoutPolicyName(t, value, policyNames, language)
    const known = key ? SETTINGS.find((setting) => setting.key === key) : undefined
    return known ? optionLabel(t, known.key, value, policyNames, language) : value
  }
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) return describeList(t, value, key, language, policyNames)
  if (isPlainObject(value)) return describeObject(t, value, key, language, policyNames)
  return String(value)
}

// The backend names only the settings riders see, in English; for the others this page's own labels
// are used. A reader in Greek gets this page's Greek name for any setting it knows (spec 0054), and an
// English reader keeps the backend's name as before.
export function settingLabel(t: TFunction, language: string, change: { key: string; label: string }): string {
  const name = settingName(t, change.key)
  if (change.label !== change.key && (language === 'en' || name === null)) return change.label
  return name ?? change.key
}

// Row 389: one line of the table. A save of `details` (stored whole) is split into the parts that changed.
type ChangeLine = { key: string; name: string; before: string; after: string }

const PAGE_ADDRESSES = ['rulesUrl', 'descriptionUrl', 'termsOfServiceUrl', 'privacyPolicyUrl']

// Only the part of a long text that changed, with up to 40 characters of what stands on each side of it.
export function changedStretch(beforeText: string, afterText: string): [string, string] {
  // Array.from splits a text into whole characters, so an emoji is never cut in half.
  const before = Array.from(beforeText)
  const after = Array.from(afterText)
  const shorter = Math.min(before.length, after.length)
  let start = 0
  while (start < shorter && before[start] === after[start]) start += 1
  let end = 0
  while (end < shorter - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1
  const from = Math.max(0, start - 40)
  const cut = (text: string[]) => {
    const to = Math.min(text.length, text.length - end + 40)
    return `${from > 0 ? '…' : ''}${text.slice(from, to).join('')}${to < text.length ? '…' : ''}`
  }
  return [cut(before), cut(after)]
}

// The service area, never by its coordinates: only that it was drawn, drawn again or cleared.
function areaLine(t: TFunction, before: unknown, after: unknown): ChangeLine {
  const none = t('settings.changeHistory.none')
  return {
    key: 'region',
    name: t('settings.labels.region'),
    before: before ? t('settings.changeHistory.areaBefore') : none,
    after: after ? t('settings.bar.redrawn') : none,
  }
}

// One changed part of `details`, by its key there.
function detailLine(t: TFunction, language: Language, key: string, before: unknown, after: unknown): ChangeLine {
  if (key === 'region') return areaLine(t, before, after)
  const page = PUBLIC_PAGES.find((candidate) => candidate.key === key)
  if (page) {
    const [was, is] = changedStretch(String(before ?? ''), String(after ?? ''))
    return { key, name: t(page.titleKey), before: describeSettingValue(t, was), after: describeSettingValue(t, is) }
  }
  return {
    key,
    name: PAGE_ADDRESSES.includes(key) ? t('settings.changeHistory.names.pageAddress') : settingName(t, key) ?? key,
    before: describeSettingValue(t, before, key, language),
    after: describeSettingValue(t, after, key, language),
  }
}

export function changeLines(
  t: TFunction,
  language: Language,
  change: SettingChangeAdminDto,
  policyNames?: PolicyNames,
): ChangeLine[] {
  const oldDetails = change.oldValue ?? {}
  const newDetails = change.newValue ?? {}
  if (change.key !== 'details' || !isPlainObject(oldDetails) || !isPlainObject(newDetails)) {
    return [
      {
        key: change.key,
        name: settingLabel(t, language, change),
        before: describeSettingValue(t, change.oldValue, change.key, language, policyNames),
        after: describeSettingValue(t, change.newValue, change.key, language, policyNames),
      },
    ]
  }
  // A Set drops repeats, so a key both sides have is looked at once. Missing, null and '' count as the same.
  const keys = Array.from(new Set([...Object.keys(oldDetails), ...Object.keys(newDetails)]))
  const lines = keys
    .filter((key) => JSON.stringify(oldDetails[key] ?? '') !== JSON.stringify(newDetails[key] ?? ''))
    .map((key) => detailLine(t, language, key, oldDetails[key], newDetails[key]))
  if (lines.length > 0) return lines
  // Nothing differs: one line all the same, so a saved row never disappears.
  const none = t('settings.changeHistory.none')
  return [{ key: change.key, name: t('settings.changeHistory.names.details'), before: none, after: none }]
}

// Who saved a change, for the "Saved by" column. An admin's login when there is one. With no admin, a
// row the app wrote itself carries a reason (spec 0074, AC-3b: the startup replacement of SURGE), shown
// as stored; a row with neither was saved by an admin who has since been deleted.
export function savedByText(t: TFunction, change: { changedBy: string | null; reason?: string | null }): string {
  if (change.changedBy) return change.changedBy
  if (change.reason) return t('settings.changeHistory.byApp', { reason: change.reason })
  return t('settings.changeHistory.removedAdmin')
}

// Spec 0038 (AC-13): every change to the co-op's settings, newest first, with the login of the
// person who saved it. Riders see the changes that affect their work, credited to "a representative";
// this list is the admins' full record. It starts on the day spec 0038 shipped.
// `policyNames`: what the co-op calls its pay policies now, from the settings page (row 390).
export function ChangeHistoryCard({ policyNames }: { policyNames?: PolicyNames }) {
  // useTranslation gives t (a key to words).
  const { t } = useTranslation()
  const { language } = useFormat()
  const { isOpen } = useSection('change-history')
  // Asked for only once the section has been opened, and kept from then on (spec 0102, AC-5).
  const [asked, setAsked] = useState(isOpen)
  useEffect(() => {
    if (isOpen) setAsked(true)
  }, [isOpen])
  const list = useListPage('', CHANGE_HISTORY_PAGE_SIZE)
  const query = useGetSettingChangesQuery({ page: list.page, perPage: list.perPage }, { skip: !asked })
  // `currentData`: never the last page's rows under the new page's number.
  const data = query.currentData
  const rows = data?.data ?? []
  const pager = useListPager(list, data?.pagination?.totalItems)
  const title = t('settings.sections.changeHistory')

  // athensDayTime writes digits only ("19/11/2026 12:00"), the same in both languages. `query.data` is the last answer,
  // so the sentence stays while another page loads.
  const recordedSince = query.data?.recordedSince
  const description = recordedSince
    ? t('settings.changeHistory.recordedSince', { date: athensDayTime(recordedSince) })
    : t('settings.changeHistory.noneYet')

  return (
    <SettingsSection id="change-history" title={title} description={description} wide>
      <ListBody
        query={query}
        label={title}
        isEmpty={rows.length === 0}
        empty={t('settings.changeHistory.empty')}
        failed={t('settings.changeHistory.loadFailed')}
      >
        <Table stacked aria-label={title}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('settings.changeHistory.when')}</TableHead>
              <TableHead>{t('settings.changeHistory.setting')}</TableHead>
              <TableHead>{t('settings.changeHistory.before')}</TableHead>
              <TableHead>{t('settings.changeHistory.after')}</TableHead>
              <TableHead>{t('settings.changeHistory.savedBy')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* flatMap: each saved change gives one line or more, all in one list. The pager still counts changes. */}
            {rows.flatMap((change) =>
              changeLines(t, language, change, policyNames).map((line) => (
                <TableRow key={`${change.id}-${line.key}`}>
                  <TableCell className="whitespace-nowrap" label={t('settings.changeHistory.when')}>
                    {athensDayTime(change.at)}
                  </TableCell>
                  <TableCell className="font-medium" label={t('settings.changeHistory.setting')}>
                    {line.name}
                  </TableCell>
                  {/* overflow-wrap: anywhere breaks a long URL inside the cell; break-words would leave the table wide. */}
                  <TableCell
                    className="max-w-xs whitespace-pre-line [overflow-wrap:anywhere]"
                    label={t('settings.changeHistory.before')}
                  >
                    {line.before}
                  </TableCell>
                  <TableCell
                    className="max-w-xs whitespace-pre-line [overflow-wrap:anywhere]"
                    label={t('settings.changeHistory.after')}
                  >
                    {line.after}
                  </TableCell>
                  <TableCell className="max-w-xs [overflow-wrap:anywhere]" label={t('settings.changeHistory.savedBy')}>
                    {savedByText(t, change)}
                  </TableCell>
                </TableRow>
              )),
            )}
          </TableBody>
        </Table>
      </ListBody>
      <ListPager pager={pager} />
    </SettingsSection>
  )
}
