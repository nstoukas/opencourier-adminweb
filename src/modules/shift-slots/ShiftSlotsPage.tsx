import React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Trans, useTranslation } from 'react-i18next'
import { Info } from '@phosphor-icons/react'
import { Alert, AlertDescription, Tabs, TabsContent, TabsList, TabsTrigger } from '@/admin-web-components'
import { useGetDispatchSettingsQuery } from '@/api/configApi'
import { useGetComingShiftsQuery } from '@/api/shiftSlotApi'
import { PageHeader } from '@/components/layouts/PageHeader'
import { EAdminRoutes } from '@/hooks/useAdminPageNavigator'
import { usePageVisible } from '@/hooks/usePageVisible'
import { useIsAdmin } from '@/modules/auth/role'
import { ComingShiftsTab } from './ComingShiftsTab'
import { WeeklySlotsTab } from './WeeklySlotsTab'

const COMING_POLL_MS = 30_000

const TABS = ['coming', 'weekly'] as const

// The co-op's shifts (specs 0026, 0103, 0111): who is booked on each coming one, and the weekly slots they come from.
// Riders see none of it while shifts are off.
export function ShiftSlotsPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const router = useRouter()
  const settings = useGetDispatchSettingsQuery().data
  // Spec 0108: a dispatcher reads this page; every change on it is an admin's.
  const isAdmin = useIsAdmin()
  const visible = usePageVisible()
  // Riders book from their phones, which refreshes nothing here (AC-6). Asked for on both tabs: the slot dialogs name
  // the changed dates in it.
  const comingQuery = useGetComingShiftsQuery(undefined, { refetchOnFocus: true, pollingInterval: visible ? COMING_POLL_MS : 0 })
  // The open tab stands in the address, so a link and the Back button work.
  const tab = router.query.tab === 'weekly' ? 'weekly' : 'coming'
  const shiftsOff = settings !== undefined && settings.shiftsEnabled !== true

  return (
    <>
      <PageHeader title={t('shiftSlots.page.title')} description={t('shiftSlots.page.description')} />

      {shiftsOff ? (
        // Not an alert: it stands here from the start and interrupts nobody.
        <Alert variant="info" role="note" className="mb-6">
          <Info aria-hidden="true" className="size-4" />
          <AlertDescription>
            {isAdmin ? (
              // Trans puts the link where the sentence has <settings>…</settings>, in either language.
              <Trans
                i18nKey="shiftSlots.page.shiftsOff"
                components={{
                  settings: (
                    <Link
                      href={`${EAdminRoutes.INSTANCE_CONFIGURATION}#shifts`}
                      className="underline underline-offset-2"
                    />
                  ),
                }}
              />
            ) : (
              t('shiftSlots.page.shiftsOffDispatcher')
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(next) =>
          // `shallow` changes the address without loading the page again.
          void router.push({ pathname: EAdminRoutes.SHIFT_SLOTS, query: next === 'weekly' ? { tab: next } : {} }, undefined, {
            shallow: true,
          })
        }
        // Nothing under the tabs until the address is read, or ?tab=weekly would open on the other one first.
        panels={
          router.isReady ? (
            <>
              <TabsContent value="coming" className="mt-6">
                <ComingShiftsTab query={comingQuery} isAdmin={isAdmin} />
              </TabsContent>
              <TabsContent value="weekly" className="mt-6">
                <WeeklySlotsTab isAdmin={isAdmin} coming={comingQuery.currentData} />
              </TabsContent>
            </>
          ) : null
        }
      >
        <TabsList>
          {TABS.map((id) => (
            <TabsTrigger key={id} value={id} className="max-md:h-12">
              {t(`shiftSlots.page.tabs.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </>
  )
}
