import { FormEvent, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  NativeSelect,
  useToast,
} from '@/admin-web-components'
import type { DataRequestKind, DataRequestSubjectKind } from '@/backend-admin-sdk'
import { useGetAllCouriersQuery } from '@/api/couriersApi'
import { useOpenDataRequestMutation } from '@/api/dataRequestApi'
import { useGetPartnersQuery } from '@/api/partnersApi'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { useServerText } from '@/i18n/useServerText'
import { namesToPick } from './dataRequestDisplay'

const KINDS: DataRequestKind[] = ['ACCESS', 'ERASURE', 'CORRECTION', 'OBJECTION']
const SUBJECTS: DataRequestSubjectKind[] = ['CUSTOMER', 'RIDER', 'RESTAURANT']

// Today in Athens as YYYY-MM-DD: the day a request arrives is the co-op's day, whatever the browser's zone.
function athensToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date())
}

// Spec 0078 (AC-13): opens a request. Nothing about a person can be looked up before this, so every look is on record.
// The server checks the phone and the day and answers in its own words; this form only gathers them.
export function OpenDataRequestButton() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // Focus goes back to this button when the dialog closes without opening a request.
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => opener.current?.focus())
  }
  return (
    <>
      <Button ref={opener} type="button" onClick={() => setOpen(true)}>
        {t('privacy.requests.newRequest')}
      </Button>
      {open ? <OpenDataRequestDialog onClose={close} /> : null}
    </>
  )
}

function OpenDataRequestDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const { errorText } = useServerText()
  const router = useRouter()
  const [openRequest, { isLoading: busy }] = useOpenDataRequestMutation()
  const [kind, setKind] = useState<DataRequestKind>('ACCESS')
  const [subjectKind, setSubjectKind] = useState<DataRequestSubjectKind>('CUSTOMER')
  const [phone, setPhone] = useState('')
  const [courierId, setCourierId] = useState('')
  const [partnerId, setPartnerId] = useState('')
  const [receivedDay, setReceivedDay] = useState(athensToday)
  const [problem, setProblem] = useState<string | null>(null)

  // A request may come from a rider who left, so riders are listed whatever their status. Fetched only when needed.
  const couriers = useGetAllCouriersQuery(undefined, { skip: subjectKind !== 'RIDER' })
  const partners = useGetPartnersQuery({ page: 1, perPage: 100 }, { skip: subjectKind !== 'RESTAURANT' })
  const riderNames = namesToPick(
    (couriers.data ?? []).map((courier) => ({
      id: courier.id,
      name: `${courier.firstName} ${courier.lastName}`.trim(),
      phone: courier.phoneNumber,
    })),
  )
  const restaurantNames = namesToPick(
    (partners.data?.data ?? []).map((partner) => ({
      id: partner.id,
      name: partner.name.trim(),
      phone: partner.phoneNumber,
    })),
  )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setProblem(null)
    try {
      const created = await openRequest({
        kind,
        subjectKind,
        receivedDay,
        ...(subjectKind === 'CUSTOMER' ? { phone } : {}),
        ...(subjectKind === 'RIDER' ? { courierId } : {}),
        ...(subjectKind === 'RESTAURANT' ? { partnerId } : {}),
      }).unwrap()
      toast({ title: t('privacy.requests.open.done') })
      onClose()
      void router.push({ pathname: EAdminRoutes.DATA_REQUEST_DETAILS, query: { requestId: created.id } })
    } catch (error) {
      setProblem(errorText(error, t('privacy.requests.open.failed')))
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !busy && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('privacy.requests.open.title')}</DialogTitle>
            <DialogDescription>{t('privacy.requests.open.description')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="data-request-kind">{t('privacy.requests.open.kind')}</Label>
            <NativeSelect id="data-request-kind" value={kind} onChange={(e) => setKind(e.target.value as DataRequestKind)}>
              {KINDS.map((value) => (
                <option key={value} value={value}>
                  {t(`privacy.requests.kind.${value}`)}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-2">
            <Label htmlFor="data-request-subject">{t('privacy.requests.open.subjectKind')}</Label>
            <NativeSelect
              id="data-request-subject"
              value={subjectKind}
              onChange={(e) => setSubjectKind(e.target.value as DataRequestSubjectKind)}
            >
              {SUBJECTS.map((value) => (
                <option key={value} value={value}>
                  {t(`privacy.requests.subject.${value}`)}
                </option>
              ))}
            </NativeSelect>
          </div>

          {subjectKind === 'CUSTOMER' ? (
            <div className="space-y-2">
              <Label htmlFor="data-request-phone">{t('privacy.requests.open.phone')}</Label>
              <Input
                id="data-request-phone"
                type="tel"
                autoComplete="off"
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby="data-request-phone-hint"
              />
              <p id="data-request-phone-hint" className="text-xs text-muted-foreground">
                {t('privacy.requests.open.phoneHint')}
              </p>
            </div>
          ) : null}

          {subjectKind === 'RIDER' ? (
            <div className="space-y-2">
              <Label htmlFor="data-request-rider">{t('privacy.requests.open.rider')}</Label>
              <NativeSelect id="data-request-rider" value={courierId} onChange={(e) => setCourierId(e.target.value)}>
                <option value="">{t('privacy.requests.open.choose')}</option>
                {(couriers.data ?? []).map((courier) => {
                  const name = riderNames.get(courier.id)
                  return (
                    <option key={courier.id} value={courier.id}>
                      {courier.deactivatedAt ? t('privacy.requests.open.formerRider', { name }) : name}
                    </option>
                  )
                })}
              </NativeSelect>
              {couriers.isError ? (
                <p role="alert" className="text-xs text-destructive">
                  {t('privacy.requests.open.listFailed')}
                </p>
              ) : null}
            </div>
          ) : null}

          {subjectKind === 'RESTAURANT' ? (
            <div className="space-y-2">
              <Label htmlFor="data-request-restaurant">{t('privacy.requests.open.restaurant')}</Label>
              <NativeSelect
                id="data-request-restaurant"
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
              >
                <option value="">{t('privacy.requests.open.choose')}</option>
                {(partners.data?.data ?? []).map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {restaurantNames.get(partner.id)}
                  </option>
                ))}
              </NativeSelect>
              {partners.isError ? (
                <p role="alert" className="text-xs text-destructive">
                  {t('privacy.requests.open.listFailed')}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="data-request-received">{t('privacy.requests.open.received')}</Label>
            <Input
              id="data-request-received"
              type="date"
              max={athensToday()}
              value={receivedDay}
              onChange={(e) => setReceivedDay(e.target.value)}
            />
          </div>

          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('privacy.requests.open.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
