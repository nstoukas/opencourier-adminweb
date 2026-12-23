import { useTranslation } from 'react-i18next'
import { NativeSelect } from '@/admin-web-components'
import { ListFilterButtons, ListFilters, ListSearch } from '@/components/lists/ListFilters'
import type { DeliveriesApiGetDeliveriesRequest } from '@/backend-admin-sdk'
import type { RestaurantOption } from '../utils/restaurantNames'

// The deliveries list's filter row (row 96, the board's ToggleGroup and search): which deliveries
// to show, and a search by order reference, customer, restaurant or the end of the id. Both reach
// the backend (they did not before row 96).
// The values come from the SDK's request, so the two can never disagree (row 96 review).
// `NonNullable<…>` drops `undefined` from the optional field's type.
export type DeliveryListState = NonNullable<DeliveriesApiGetDeliveriesRequest['state']>

// `labelKey` is a translation key, looked up when the buttons are drawn, so a language switch reaches them.
export const DELIVERY_LIST_STATES: { value: DeliveryListState; labelKey: string }[] = [
  { value: 'all', labelKey: 'deliveries.filters.all' },
  { value: 'active', labelKey: 'deliveries.filters.active' },
  { value: 'dropped_off', labelKey: 'deliveries.filters.droppedOff' },
  { value: 'canceled', labelKey: 'deliveries.filters.canceled' },
]

type Props = {
  state: DeliveryListState
  onStateChange: (state: DeliveryListState) => void
  // The search box's text, held by the page so "Clear filters" can empty it.
  text: string
  onTextChange: (text: string) => void
  // One restaurant's whole history (spec 0017): '' is every restaurant.
  partnerId?: string
  restaurants?: RestaurantOption[]
  onPartnerChange?: (partnerId: string) => void
}

export function DeliveriesListFilters({
  state,
  onStateChange,
  text,
  onTextChange,
  partnerId = '',
  restaurants = [],
  onPartnerChange,
}: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <ListFilters>
      <ListFilterButtons
        label={t('deliveries.filters.show')}
        value={state}
        options={DELIVERY_LIST_STATES}
        onChange={onStateChange}
      />
      {onPartnerChange ? (
        // A plain select: one control, keyboard and screen reader friendly as it is.
        <NativeSelect
          aria-label={t('deliveries.filters.restaurant')}
          value={partnerId}
          onChange={(event) => onPartnerChange(event.target.value)}
          className="max-md:h-12 md:w-56"
        >
          <option value="">{t('deliveries.filters.allRestaurants')}</option>
          {restaurants.map((restaurant) => (
            <option key={restaurant.id} value={restaurant.id}>
              {restaurant.name}
            </option>
          ))}
          {/* A restaurant from the URL that the list does not have (deleted, or past 500) still shows. */}
          {partnerId && !restaurants.some((restaurant) => restaurant.id === partnerId) ? (
            <option value={partnerId}>{partnerId}</option>
          ) : null}
        </NativeSelect>
      ) : null}
      <ListSearch
        label={t('deliveries.filters.search')}
        placeholder={t('deliveries.filters.searchPlaceholder')}
        text={text}
        onChange={onTextChange}
      />
    </ListFilters>
  )
}
