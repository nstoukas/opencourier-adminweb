import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, Button, Spinner } from '@/admin-web-components'
import { useGetInstanceConfigQuery } from '@/api/configApi'
import { FormBox } from '@/components/forms/FormBox'
import { useServerText } from '@/i18n/useServerText'
import { PickupPoint } from './PickupPoint'
import {
  RESTAURANT_BOXES,
  addressChanged,
  hasAddress,
  restaurantProblems,
  type RestaurantBox,
  type RestaurantProblems,
  type RestaurantValues,
} from './restaurantBoxes'
import { isOutsideArea } from './serviceArea'

type Props = {
  isNew: boolean
  // What the boxes start with. Read once: a later refresh never overwrites what was typed.
  initial: RestaurantValues
  submitLabel: string
  cancelHref: string
  // Said when the server gave no sentence of its own.
  failed: string
  // Sends it. What it throws is said over the boxes, and everything typed stays.
  save: (values: RestaurantValues) => Promise<void>
}

// Spec 0105 (AC-3 to AC-5): the one form behind Add a restaurant and Edit details.
export function RestaurantForm({ isNew, initial, submitLabel, cancelHref, failed, save }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { errorText } = useServerText()
  const [start] = useState(initial)
  const [values, setValues] = useState(initial)
  const [saving, setSaving] = useState(false)
  // The parts whose problem shows: all of them when Save is pressed, less each one changed since.
  const [checked, setChecked] = useState<RestaurantBox[]>([])
  // What the server threw, kept as it came: its words are worked out when drawn, in the current language.
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const failureBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (failure) failureBox.current?.focus()
  }, [failure])

  // The SDK types `details` as a bare object, so its one part read here is named by hand.
  const details = useGetInstanceConfigQuery({}).data?.details as { region?: unknown } | null | undefined
  const address = values.pickupAddress
  const outside =
    address.latitude !== '' &&
    isOutsideArea(details?.region, { latitude: Number(address.latitude), longitude: Number(address.longitude) })

  // On Edit only what was changed is sent, so only that is checked: an old value the rules refuse today must not stop
  // another correction.
  const isUntouched = (box: RestaurantBox) =>
    !isNew &&
    (box === 'pin' || box === 'street' || box === 'city'
      ? !addressChanged(start.pickupAddress, address)
      : values[box] === start[box])
  const all = Object.fromEntries(
    Object.entries(restaurantProblems(values, isNew, t)).filter(([box]) => !isUntouched(box as RestaurantBox)),
  ) as RestaurantProblems
  const problems = Object.fromEntries(Object.entries(all).filter(([box]) => checked.includes(box as RestaurantBox)))

  const submit = async (event: React.FormEvent) => {
    // Stop the browser's own form post (a full page reload); we send the request ourselves.
    event.preventDefault()
    if (saving) return
    setFailure(null)
    const boxes = Object.keys(RESTAURANT_BOXES) as RestaurantBox[]
    setChecked(boxes)
    // AC-14: a pin outside the area stops only a save that would move the pin there.
    const pinMoved =
      address.latitude !== start.pickupAddress.latitude || address.longitude !== start.pickupAddress.longitude
    const pinStops = outside && pinMoved
    const wrong = boxes.find((box) => all[box] || (box === 'pin' && pinStops))
    if (wrong) {
      document.getElementById(RESTAURANT_BOXES[wrong])?.focus()
      return
    }
    setSaving(true)
    try {
      await save(values)
    } catch (error) {
      setFailure({ error })
    } finally {
      setSaving(false)
    }
  }

  const change = (part: Partial<RestaurantValues>, touched: string[]) => {
    setValues((current) => ({ ...current, ...part }))
    setChecked((current) => current.filter((box) => !touched.includes(box)))
  }

  // One box of the left column. A plain function, not a component, so a box keeps the cursor while the form draws again.
  const field = (
    box: Exclude<keyof RestaurantValues, 'pickupAddress'>,
    id: string,
    label: string,
    input: Partial<React.ComponentProps<typeof FormBox>> = {},
  ) => (
    <FormBox
      id={id}
      label={label}
      value={values[box]}
      problem={(problems as Partial<Record<string, string>>)[box]}
      autoComplete="off"
      readOnly={saving}
      onChange={(value) => change({ [box]: value }, [box])}
      {...input}
    />
  )

  return (
    // noValidate: our own words under each box, not the browser's bubble.
    <form onSubmit={submit} noValidate className="space-y-6">
      {failure ? (
        <Alert ref={failureBox} tabIndex={-1} variant="destructive" className="focus:outline-none">
          <AlertDescription>{errorText(failure.error, failed)}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-x-8 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          {field('name', RESTAURANT_BOXES.name, t('partners.form.name'), {
            placeholder: t('partners.form.namePlaceholder'),
          })}
          {field('phoneNumber', RESTAURANT_BOXES.phoneNumber, t('partners.form.phone'), {
            type: 'tel',
            inputMode: 'tel',
            placeholder: t('partners.form.phonePlaceholder'),
          })}
          {/* Spec 0023 (AC-9): the order form starts its "Ready in" from this. */}
          {field('usualPrepMinutes', RESTAURANT_BOXES.usualPrepMinutes, t('partners.form.usualPrep'), {
            inputMode: 'numeric',
            hint: t('partners.form.usualPrepHint'),
          })}
          {isNew ? (
            <>
              {field('email', RESTAURANT_BOXES.email, t('partners.form.signInEmail'), {
                type: 'email',
                placeholder: t('partners.form.emailPlaceholder'),
              })}
              {field('password', RESTAURANT_BOXES.password, t('partners.form.password'), {
                type: 'password',
                autoComplete: 'new-password',
                hint: t('partners.form.passwordPlaceholder'),
              })}
            </>
          ) : (
            <>
              {field('logo', 'restaurant-logo', t('partners.form.logoUrl'), { placeholder: 'https://...' })}
              {field('webhookUrl', 'restaurant-webhook', t('partners.form.webhookUrl'), { placeholder: 'https://...' })}
            </>
          )}
        </div>
        <PickupPoint
          value={address}
          problems={problems}
          outside={outside}
          isNew={isNew}
          canRemovePin={!hasAddress(start.pickupAddress)}
          locked={saving}
          onChange={(part) => {
            setValues((current) => ({ ...current, pickupAddress: { ...current.pickupAddress, ...part } }))
            setChecked((current) => current.filter((box) => !(box in part) && !(box === 'pin' && 'latitude' in part)))
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:[&_:is(a,button)]:min-h-12">
        {/* aria-disabled, not disabled: the pressed button keeps the keyboard's place while it saves. */}
        <Button type="submit" aria-disabled={saving} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          {saving ? <Spinner className="mr-2" /> : null}
          {submitLabel}
        </Button>
        {saving ? null : (
          <Button asChild variant="outline">
            <Link href={cancelHref}>{t('common.cancel')}</Link>
          </Button>
        )}
      </div>
    </form>
  )
}
