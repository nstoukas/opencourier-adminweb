import React, { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/admin-web-components'
import { useGetSettingChangesQuery } from '@/api/reviewRequestApi'
import { athensDayTime } from '@/utils/athensMonth'
import { payoutPolicyName } from '@/utils/payoutPolicyName'
import { ListBody } from '@/components/lists/ListBody'
import { ListPager } from '@/components/lists/ListPager'
import { useListPage, useListPager } from '@/components/lists/useListPage'
import { useSection } from '../openSection'
import { SETTINGS } from '../settingsDiff'
import { SettingsSection, optionLabel } from './SettingsCards'

export const CHANGE_HISTORY_PAGE_SIZE = 20

// A stored value, short enough for a table cell. A removal reason or a shift slot is an object, shown
// as "name: value" pairs; anything else is a number, a word, a switch or a list. "none" stands for a
// create or a removal. The stored names and values are data, shown as stored; only none, on and off are
// the page's own words, so it takes `t` (from useTranslation).
// Row 255: with the setting's `key`, a choice reads in the page's own words ("Whenever the two orders fit"), as
// the save bar shows it, never its code ("WHENEVER_FITS"); a value of a setting the page does not know stays as stored.
// Row 255 rulings: the pay policy menu is stored as { policy name: percent }, so in its value the names are the
// object's keys; they read in words too ("Full compensation: 100"), as the policy select shows them. The menu's default
// policy is a bare name with no select on this page, so it is worded the same way.
const POLICY_MENU_KEY = 'reassignmentPayoutPolicies'
const POLICY_NAME_KEY = 'reassignmentPayoutDefaultPolicy'

export function describeSettingValue(t: TFunction, value: unknown, key?: string): string {
  if (value === null || value === undefined || value === '') return t('settings.changeHistory.none')
  if (typeof value === 'boolean') return t(value ? 'settings.changeHistory.on' : 'settings.changeHistory.off')
  if (typeof value === 'string') {
    if (key === POLICY_NAME_KEY) return payoutPolicyName(t, value)
    const known = key ? SETTINGS.find((setting) => setting.key === key) : undefined
    return known ? optionLabel(t, known.key, value) : value
  }
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map((part) => describeSettingValue(t, part, key)).join(', ')
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return t('settings.changeHistory.none')
    return entries
      .map(([name, part]) => {
        const shownName = key === POLICY_MENU_KEY ? payoutPolicyName(t, name) : name
        return `${shownName}: ${describeSettingValue(t, part)}`
      })
      .join(', ')
  }
  return String(value)
}

// The backend names only the settings riders see, in English; for the others this page's own labels
// are used. A reader in Greek gets this page's Greek name for any setting it knows (spec 0054), and an
// English reader keeps the backend's name as before.
export function settingLabel(t: TFunction, language: string, change: { key: string; label: string }): string {
  const known = SETTINGS.find((setting) => setting.key === change.key)
  if (change.label !== change.key && (language === 'en' || !known)) return change.label
  return known ? t(known.labelKey) : change.key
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
export function ChangeHistoryCard() {
  // useTranslation gives t (a key to words) and i18n, whose `language` is the reader's.
  const { t, i18n } = useTranslation()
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
            {rows.map((change) => (
              <TableRow key={change.id}>
                <TableCell className="whitespace-nowrap" label={t('settings.changeHistory.when')}>
                  {athensDayTime(change.at)}
                </TableCell>
                <TableCell className="font-medium" label={t('settings.changeHistory.setting')}>
                  {settingLabel(t, i18n.language, change)}
                </TableCell>
                <TableCell className="max-w-xs [overflow-wrap:anywhere]" label={t('settings.changeHistory.before')}>
                  {describeSettingValue(t, change.oldValue, change.key)}
                </TableCell>
                <TableCell className="max-w-xs [overflow-wrap:anywhere]" label={t('settings.changeHistory.after')}>
                  {describeSettingValue(t, change.newValue, change.key)}
                </TableCell>
                <TableCell className="max-w-xs [overflow-wrap:anywhere]" label={t('settings.changeHistory.savedBy')}>
                  {savedByText(t, change)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ListBody>
      <ListPager pager={pager} />
    </SettingsSection>
  )
}
