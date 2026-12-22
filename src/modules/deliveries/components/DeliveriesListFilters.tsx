import { useEffect, useRef, useState } from 'react'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Input, NativeSelect } from '@/admin-web-components'
import type { DeliveriesApiGetDeliveriesRequest } from '@/backend-admin-sdk'
import { useDebouncedValue } from '@/ui-shared-utils'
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

// How long after the last key the search is sent, so typing a word sends one request, not one per letter.
export const SEARCH_DELAY_MS = 300

type Props = {
  state: DeliveryListState
  onStateChange: (state: DeliveryListState) => void
  onSearchChange: (search: string | undefined) => void
  // One restaurant's whole history (spec 0017): '' is every restaurant.
  partnerId?: string
  restaurants?: RestaurantOption[]
  onPartnerChange?: (partnerId: string) => void
}

export function DeliveriesListFilters({
  state,
  onStateChange,
  onSearchChange,
  partnerId = '',
  restaurants = [],
  onPartnerChange,
}: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [text, setText] = useState('')
  // The text as it was SEARCH_DELAY_MS after the last key (the shared debounce hook).
  const settled = useDebouncedValue(text, SEARCH_DELAY_MS)
  // The search last handed to the page, so an unchanged one (on first render, or "abc" then
  // "abc ") does not reset the page for nothing (row 96 review).
  const lastSent = useRef<string | undefined>(undefined)

  useEffect(() => {
    const next = settled.trim() || undefined
    if (next === lastSent.current) return
    lastSent.current = next
    onSearchChange(next)
    // onSearchChange is left out on purpose: the page passes a new one each render, and the
    // search must follow the text, not the render.
  }, [settled])

  return (
    // Row 264: the controls wrap as whole controls (the search moves to the next line) rather than the
    // segmented control breaking its own buttons over two or three lines, as it did at 820 px.
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {/* A segmented control: plain buttons, the pressed one marked with aria-pressed. */}
      <div role="group" aria-label={t('deliveries.filters.show')} className="inline-flex max-w-full flex-wrap rounded-md border border-border-strong p-0.5">
        {DELIVERY_LIST_STATES.map((option) => {
          const pressed = option.value === state
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => onStateChange(option.value)}
              className={`rounded border border-transparent px-3 py-1 text-sm font-medium focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                pressed ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              {t(option.labelKey)}
            </button>
          )
        })}
      </div>
      {onPartnerChange ? (
        // A plain select: one control, keyboard and screen reader friendly as it is.
        <NativeSelect
          aria-label={t('deliveries.filters.restaurant')}
          value={partnerId}
          onChange={(event) => onPartnerChange(event.target.value)}
          className="md:w-56"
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
      <div className="relative w-full md:ml-auto md:w-80">
        <MagnifyingGlass
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label={t('deliveries.filters.search')}
          placeholder={t('deliveries.filters.searchPlaceholder')}
          maxLength={100}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="pl-8"
        />
      </div>
    </div>
  )
}
