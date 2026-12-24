import { useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Breadcrumb, Button } from '@/admin-web-components'
import { useCreatePartnerMutation } from '@/api/partnersApi'
import { NewLogin } from '@/components/forms/NewLogin'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { buildPartnerCreateInput } from '@/utils/partnerFormInput'
import { EMPTY_RESTAURANT } from './restaurantBoxes'
import { RestaurantForm } from './RestaurantForm'

// What the admin sees once, after the restaurant is added.
// `hasPickup`: whether it was given a pickup address, without which it cannot send orders (row 361).
type Created = { id: string; name: string; email: string; password: string; hasPickup: boolean }

// Spec 0105 (AC-2, AC-15): a restaurant's login, its details and where riders collect. The password lives only in this
// component, so leaving the page forgets it.
export function AddRestaurantPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [createPartner] = useCreatePartnerMutation()
  const [created, setCreated] = useState<Created | null>(null)

  return (
    <>
      <Breadcrumb
        steps={[
          { label: t('partners.list.title'), href: EAdminRoutes.PARTNERS },
          { label: t('partners.form.addTitle') },
        ]}
      />
      <PageHeader
        title={t('partners.form.addTitle')}
        description={created ? undefined : t('partners.form.addDescription')}
      />
      {created ? (
        <div className="max-w-2xl">
          <NewLogin
            done={t(created.hasPickup ? 'partners.form.addedLine' : 'partners.form.addedNoPickupLine', { name: created.name })}
            email={created.email}
            password={created.password}
            copyAll={t('partners.form.clipboard', { email: created.email, password: created.password })}
          >
            <Button asChild>
              <Link href={EAdminRoutes.PARTNERS}>{t('partners.form.done')}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`${EAdminRoutes.PARTNERS}/${created.id}`}>
                {t('partners.form.open', { name: created.name })}
              </Link>
            </Button>
          </NewLogin>
        </div>
      ) : (
        <RestaurantForm
          isNew
          initial={EMPTY_RESTAURANT}
          submitLabel={t('partners.form.submitAdd')}
          cancelHref={EAdminRoutes.PARTNERS}
          failed={t('partners.form.createFailed')}
          save={async (values) => {
            const input = buildPartnerCreateInput(values)
            // The form has checked the same rules, so this is only a net under it.
            if (!input.ok) throw new Error('The form let a wrong value through')
            const saved = await createPartner(input.value).unwrap()
            // The email and password come from what was typed: the server never sends the password back. Its types are
            // not to be trusted on what may be missing, so the typed name stands in.
            setCreated({
              id: saved.id,
              name: saved.name || input.value.name,
              // As the server keeps it.
              email: input.value.email.toLowerCase(),
              password: input.value.password,
              // `!!` turns "an address or nothing" into true or false.
              hasPickup: !!saved.pickupAddress,
            })
          }}
        />
      )}
    </>
  )
}
