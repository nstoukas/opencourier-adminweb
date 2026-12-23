import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/admin-web-components'
import type { PartnerAdminDto } from '@/backend-admin-sdk'
import { useGetPartnerQuery, useUpdatePartnerMutation } from '@/api/partnersApi'
import { DetailCard } from '@/components/details/DetailCard'
import { DetailPage } from '@/components/details/DetailPage'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { buildPartnerUpdateInput, type PartnerUpdateFormValues } from '@/utils/partnerFormInput'
import { mapLocationToPickupFormValues } from '@/utils/partnerPickupAddress'
import { ApiKeyShownOnce } from '../components/ApiKeyShownOnce'
import { isErasedRestaurant } from '../partnerErasure'
import { EMPTY_RESTAURANT, addressChanged, type RestaurantValues } from './restaurantBoxes'
import { RestaurantForm } from './RestaurantForm'

function valuesOf(partner: PartnerAdminDto): RestaurantValues {
  return {
    ...EMPTY_RESTAURANT,
    name: partner.name,
    phoneNumber: partner.phoneNumber ?? '',
    logo: partner.logo ?? '',
    webhookUrl: partner.webhookUrl ?? '',
    usualPrepMinutes: String(partner.usualPrepMinutes),
    pickupAddress: mapLocationToPickupFormValues(partner.pickupAddress),
  }
}

// Only what differs from `start` (AC-6), so two admins at once do not undo each other's changes.
function changesOf(start: RestaurantValues, values: RestaurantValues): PartnerUpdateFormValues {
  const changes: PartnerUpdateFormValues = {}
  for (const box of ['name', 'phoneNumber', 'logo', 'webhookUrl', 'usualPrepMinutes'] as const) {
    if (values[box] !== start[box]) changes[box] = values[box]
  }
  if (addressChanged(start.pickupAddress, values.pickupAddress)) changes.pickupAddress = values.pickupAddress
  return changes
}

// Spec 0105 (AC-2, AC-6, AC-7, AC-16): a restaurant's details on a page of their own.
export function EditRestaurantPage({ partnerId }: { partnerId: string }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const query = useGetPartnerQuery({ id: partnerId }, { skip: !partnerId })
  // `currentData`: the answer for this very restaurant, never the one before.
  const partner = query.currentData
  const href = `${EAdminRoutes.PARTNERS}/${partnerId}`

  return (
    <DetailPage
      list={{ label: partner?.name ?? t('partners.details.title'), href }}
      query={query}
      title={t('partners.form.editTitle')}
      failed={t('partners.details.failed')}
      notFound={t('partners.details.notFound')}
    >
      {!partner ? null : isErasedRestaurant(partner) ? (
        <p className="text-sm">{t('partners.form.erased')}</p>
      ) : (
        // `key`: another restaurant's page starts with its own values.
        <EditForm key={partner.id} partner={partner} href={href} />
      )}
    </DetailPage>
  )
}

function EditForm({ partner, href }: { partner: PartnerAdminDto; href: string }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const router = useRouter()
  const [updatePartner] = useUpdatePartnerMutation()
  // The restaurant as it was when the page opened. What differs from this is what is sent.
  const [start] = useState(() => valuesOf(partner))
  // Spec 0079 (AC-8): the webhook secret this save made, shown once.
  const [secret, setSecret] = useState<string | null>(null)
  // Whether this page is still open: an answer that comes after the admin went elsewhere must not pull them back.
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  const leave = async () => {
    if (!here.current) return
    await router.push(href)
    // The keyboard's place goes back to the button this page was opened with.
    document.getElementById('edit-restaurant')?.focus()
  }

  if (secret) {
    return (
      <div className="max-w-2xl max-md:[&_:is(button,input)]:min-h-12">
        <DetailCard title={t('partners.webhook.shownTitle')}>
          <p className="text-muted-foreground">{t('partners.webhook.shownDescription', { name: partner.name })}</p>
          <ApiKeyShownOnce
            apiKey={secret}
            label={t('partners.webhook.secretLabel')}
            warning={t('partners.webhook.secretWarning')}
            copyFailed={t('partners.form.copyFailed')}
            onDone={() => void leave()}
          />
        </DetailCard>
      </div>
    )
  }

  return (
    <RestaurantForm
      isNew={false}
      initial={start}
      submitLabel={t('partners.form.saveChanges')}
      cancelHref={href}
      failed={t('partners.form.updateFailed')}
      save={async (values) => {
        const changes = changesOf(start, values)
        if (Object.keys(changes).length === 0) return await leave()
        const input = buildPartnerUpdateInput(changes)
        // The form has checked the same rules, so this is only a net under it.
        if (!input.ok) throw new Error('The form let a wrong value through')
        // The request object, kept so its answer (which may hold a new webhook secret) can be dropped from the Redux
        // store once read: the secret must live only on this page.
        const request = updatePartner({ id: partner.id, data: input.value })
        try {
          const saved = await request.unwrap()
          toast({ title: t('partners.form.updated') })
          if (saved.newWebhookSecret) setSecret(saved.newWebhookSecret)
          else await leave()
        } finally {
          request.reset()
        }
      }}
    />
  )
}
