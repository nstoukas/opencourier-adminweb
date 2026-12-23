import { useTranslation } from 'react-i18next'
import { ListFilterButtons, ListFilters, ListSearch } from '@/components/lists/ListFilters'
import type { CourierApiGetManyCouriersRequest } from '@/backend-admin-sdk'

// The couriers list's filter row (row 97, the board's tabs and search): which riders to show, and a
// search by name or phone. Both reach the backend.
// The values come from the SDK's request, so the two can never disagree.
// `NonNullable<…>` drops `undefined` from the optional field's type.
export type CourierListStatus = NonNullable<CourierApiGetManyCouriersRequest['status']>

// "Working now" is Online or Last call: a rider finishing their last deliveries is still working
// (decision 97.1).
// Each label is a translation key, looked up when the buttons are drawn (spec 0054).
export const COURIER_LIST_STATUSES: { value: CourierListStatus; labelKey: string }[] = [
  { value: 'all', labelKey: 'couriers.filters.all' },
  { value: 'working', labelKey: 'couriers.filters.working' },
  { value: 'offline', labelKey: 'couriers.filters.offline' },
  // Spec 0051 (AC-6): riders whose account is deactivated.
  { value: 'deactivated', labelKey: 'couriers.filters.deactivated' },
]

type Props = {
  status: CourierListStatus
  onStatusChange: (status: CourierListStatus) => void
  // The search box's text, held by the page so "Clear filters" can empty it.
  text: string
  onTextChange: (text: string) => void
}

export function CouriersListFilters({ status, onStatusChange, text, onTextChange }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <ListFilters>
      <ListFilterButtons
        label={t('couriers.filters.show')}
        value={status}
        options={COURIER_LIST_STATUSES}
        onChange={onStatusChange}
      />
      <ListSearch
        label={t('couriers.filters.search')}
        placeholder={t('couriers.filters.searchPlaceholder')}
        text={text}
        onChange={onTextChange}
      />
    </ListFilters>
  )
}
