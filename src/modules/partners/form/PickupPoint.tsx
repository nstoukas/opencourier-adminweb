import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslation } from 'react-i18next'
import { Info, Warning } from '@phosphor-icons/react'
import { Alert, AlertDescription, Button, Skeleton } from '@/admin-web-components'
import { EnumCountryCodeAdmin } from '@/backend-admin-sdk'
import { FormBox } from '@/components/forms/FormBox'
import { loadCoopArea } from '@/components/map/coopArea'
import type { PickupAddressFormValues } from '@/utils/partnerFormInput'
import { buildPickupFormattedAddress, streetEndsInHouseNumber } from '@/utils/partnerPickupAddress'
import { AddressSearch } from './AddressSearch'
import type { PickedAddress } from './addressSearch'
import type { Point } from './PinPicker'
import { RESTAURANT_BOXES, hasAddress, type RestaurantProblems } from './restaurantBoxes'

// Leaflet needs `window`, so the map loads only in the browser.
const PinPicker = dynamic(() => import('./PinPicker'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 lg:h-72" />,
})

// Where the map opens when nobody can say where the co-op's area is: Volos, as the Dispatch map does.
const FALLBACK: Point = { latitude: 39.3622, longitude: 22.9425 }
const ZOOM = { placed: 16, looking: 13 }
// Six decimals are about 10 cm.
const DECIMALS = 6

type Props = {
  value: PickupAddressFormValues
  // Only the parts that changed.
  onChange: (change: Partial<PickupAddressFormValues>) => void
  problems: RestaurantProblems
  outside: boolean
  // A new restaurant with no address yet is told what that means.
  isNew: boolean
  // Only where there was no address when the page opened: a saved one can be changed but not taken away.
  canRemovePin: boolean
  locked: boolean
}

// Spec 0105 (AC-8 to AC-14): where riders collect. The pin decides which riders are asked, the boxes what they read.
export function PickupPoint({ value, onChange, problems, outside, isNew, canRemovePin, locked }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const placed = value.latitude !== ''
  const start = useAreaCentre()
  const center = placed ? { latitude: Number(value.latitude), longitude: Number(value.longitude) } : start

  const short = (degrees: number) => String(Number(degrees.toFixed(DECIMALS)))
  const setPin = ({ latitude, longitude }: Point) =>
    onChange({ latitude: short(latitude), longitude: short(longitude) })

  const pick = ({ latitude, longitude, numberFromTyping: _, countryCode, ...address }: PickedAddress) => {
    // A country the server does not know would be refused, so the one there stays.
    const known = (Object.values(EnumCountryCodeAdmin) as string[]).includes(countryCode)
    onChange(known ? { ...address, countryCode } : address)
    setPin({ latitude, longitude })
  }

  // An address can be left out, so a pin put down by mistake can be taken up again.
  const removePin = () => {
    onChange({ latitude: '', longitude: '' })
    // The pressed button goes, so the keyboard's place moves to the map.
    document.getElementById(RESTAURANT_BOXES.pin)?.focus()
  }

  const wrong = problems.pin ?? (outside ? t('partners.pickup.outside') : null)
  const box = (part: 'street' | 'houseNumber' | 'city' | 'state' | 'zipCode', id: string, problem?: string) => (
    <FormBox
      id={id}
      label={t(`partners.pickup.${part}`)}
      value={value[part]}
      problem={problem}
      placeholder={t(`partners.pickup.${part}Placeholder`)}
      autoComplete="off"
      readOnly={locked}
      onChange={(text) => onChange({ [part]: text })}
    />
  )

  return (
    <section aria-labelledby="restaurant-pickup-title" className="min-w-0 space-y-5">
      <h2 id="restaurant-pickup-title" className="text-lg font-semibold">
        {t('partners.pickup.heading')}
      </h2>
      <AddressSearch locked={locked} onPick={pick} />
      <div className="space-y-2">
        {center ? (
          <PinPicker
            id={RESTAURANT_BOXES.pin}
            center={center}
            zoom={placed ? ZOOM.placed : ZOOM.looking}
            placed={placed}
            wrong={wrong !== null}
            locked={locked}
            describedBy={wrong ? 'restaurant-pin-problem restaurant-pin-line' : 'restaurant-pin-line'}
            onMove={setPin}
          />
        ) : (
          <Skeleton className="h-64 lg:h-72" />
        )}
        {/* Always on the page, so a screen reader hears its words change. */}
        <p id="restaurant-pin-problem" role="status" className="text-sm text-destructive empty:hidden">
          {wrong}
        </p>
        <p id="restaurant-pin-line" className="text-sm text-muted-foreground">
          {placed
            ? t('partners.pickup.pinAt', {
                point: `${short(Number(value.latitude))}, ${short(Number(value.longitude))}`,
              })
            : t('partners.pickup.pinNotSet')}
        </p>
        {placed && canRemovePin && !locked ? (
          <Button type="button" variant="outline" size="sm" className="max-md:min-h-12" onClick={removePin}>
            {t('partners.pickup.removePin')}
          </Button>
        ) : null}
      </div>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
        {box('street', RESTAURANT_BOXES.street, problems.street)}
        {box('houseNumber', 'restaurant-house-number')}
      </div>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
        {box('city', RESTAURANT_BOXES.city, problems.city)}
        {box('zipCode', 'restaurant-zip')}
      </div>
      {box('state', 'restaurant-state')}

      {/* Row 282: the line that is saved, made by the same function, so the admin reads it before saving. */}
      {value.street.trim() ? (
        <div className="text-sm">
          <p className="font-medium">{t('partners.pickup.fullAddress')}</p>
          <p className="break-words text-muted-foreground" data-testid="pickup-full-address">
            {buildPickupFormattedAddress(value)}
          </p>
        </div>
      ) : null}
      {/* Always on the page, as above. Only a hint: no box is changed (twice is better than missing). */}
      <div aria-live="polite">
        {streetEndsInHouseNumber(value.street, value.houseNumber) ? (
          <Alert variant="info" role="note">
            <Info aria-hidden="true" className="size-4" />
            <AlertDescription>
              {t('partners.pickup.numberTwice', { number: value.houseNumber.trim() })}
            </AlertDescription>
          </Alert>
        ) : null}
        {isNew && !hasAddress(value) ? (
          <Alert variant="warning" role="note">
            <Warning aria-hidden="true" className="size-4" />
            <AlertDescription>{t('partners.pickup.noneYet')}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </section>
  )
}

// The middle of the co-op's own map; null while it is asked for.
function useAreaCentre(): Point | null {
  const [centre, setCentre] = useState<Point | null>(null)
  useEffect(() => {
    let live = true
    // `void`: this read never fails, it answers null instead.
    void loadCoopArea().then((area) => {
      if (!live) return
      if (!area) return setCentre(FALLBACK)
      const [west, south, east, north] = area.bounds
      setCentre({ latitude: (south + north) / 2, longitude: (west + east) / 2 })
    })
    return () => {
      live = false
    }
  }, [])
  return centre
}
