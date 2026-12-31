import { useGetCurrentSosQuery } from '@/api/sosApi'
import { selectAccessToken } from '@/modules/auth/slices/authSlice'
import { useSelector } from 'react-redux'
import { useNow } from '@/hooks/useNow'
import type { SosIncidentAdminDto } from '@/backend-admin-sdk'
import { Button } from '../../admin-web-components'
import { cn } from '../../ui-shared-utils'
import { BellSlash, Siren } from '@phosphor-icons/react'
import Link from 'next/link'
// The router singleton, not the hook: it is only needed when a notification is clicked.
import Router from 'next/router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/i18n/useFormat'
import { bannerText } from './sosDisplay'
import {
  enableSosAlerts,
  notificationsAllowed,
  notificationsBlocked,
  notificationsSupported,
  notifyNewSos,
  playSosSound,
  sosAlertsChosen,
  soundUnlocked,
  startSosTicker,
  unlockSound,
} from './sosAlerts'

// The path of one incident's page.
const incidentPath = (id: string) => `/sos/${encodeURIComponent(id)}`

// Spec 0022 (AC-8): on top of every admin page. Asks the backend for active and awaiting close SOS
// incidents every 10 s, in a background tab too, and shows one red banner each (row 264: those awaiting close fold
// into one line when there are two or more). An active one also
// plays a sound on every poll and raises one browser notification, once "Enable SOS alerts" was
// clicked on this browser.
export function SosAlerts() {
  // useTranslation gives t, which looks a key up in the reader's language; useFormat gives the time in it.
  const { t } = useTranslation()
  const f = useFormat()
  // Only while signed in: after Sign Out nothing asks the backend again.
  const signedIn = !!useSelector(selectAccessToken)
  const { data, refetch, isError, fulfilledTimeStamp } = useGetCurrentSosQuery(undefined, {
    skip: !signedIn,
    // A new frame starts the 10 s below from zero, so it asks at once. `true` and not 10: an answer 9 s old would
    // count as fresh enough, and the next ask would come at 19 s (row 438).
    refetchOnMountOrArgChange: true,
  })
  const incidents = data ?? []
  // The last ask failed (backend down, network gone): the list above may be old, and a new SOS
  // would not show. Said in words, so a blind page never looks like a quiet one (row 73 review).
  const unreachable = signedIn && isError
  const now = useNow(10_000)
  // Row 264: an active SOS always has its own red banner, however many there are (safety beats tidiness).
  // Ones the rider already ended (safe, false alarm) only wait for an admin's close: one is shown as before,
  // two or more fold into one line that opens the SOS list, so old ones no longer stack on every page.
  // Only AWAITING_CLOSE folds (row 264 review): a state this page does not know yet keeps its own banner, so an
  // unknown SOS fails toward being seen, not toward being tidied away.
  const awaiting = incidents.filter((incident) => incident.state === 'AWAITING_CLOSE')
  // Active ones first: where the strips do not all fit, they are the ones in sight.
  const ownBanner = [
    ...incidents.filter((incident) => incident.state === 'ACTIVE'),
    ...incidents.filter((incident) => incident.state !== 'ACTIVE' && incident.state !== 'AWAITING_CLOSE'),
  ]
  const shown = awaiting.length > 1 ? ownBanner : [...ownBanner, ...awaiting]

  // Whether the admin turned alerts on here, and whether the browser lets this page play sound
  // right now (it locks it again after every reload, until the next click).
  // Read at the first draw and not in an effect, or "alerts off" would flash whenever the frame is made anew (after sign
  // in, or around a refused page). The frame is never drawn on the server, so the two draws cannot differ.
  const [chosen, setChosen] = useState(sosAlertsChosen)
  const [audible, setAudible] = useState(soundUnlocked)

  // The newest list, read by the ticker without restarting it.
  const latest = useRef<SosIncidentAdminDto[]>([])
  latest.current = incidents
  const chosenRef = useRef(chosen)
  chosenRef.current = chosen
  // The newest `t`, so a language switch does not count as a new SOS in the effect below.
  const tRef = useRef(t)
  tRef.current = t

  const open = useCallback((id: string) => void Router.push(incidentPath(id)), [])

  // Every 10 s: ask again, and sound the alarm while any SOS is active.
  useEffect(() => {
    if (!signedIn) return
    return startSosTicker(() => {
      void refetch()
      if (chosenRef.current && latest.current.some((incident) => incident.state === 'ACTIVE')) {
        playSosSound()
      }
    })
  }, [refetch, signedIn])

  // A new active SOS: a notification, and the sound at once rather than at the next tick.
  const activeIds = incidents
    .filter((incident) => incident.state === 'ACTIVE')
    .map((incident) => incident.id)
    .join(',')
  useEffect(() => {
    if (!chosen || activeIds === '') return
    notifyNewSos(latest.current, open, tRef.current)
    playSosSound()
  }, [activeIds, chosen, open])

  // After a reload the sound stays locked until the admin clicks anywhere: unlock it then.
  useEffect(() => {
    if (!chosen || audible) return
    const onClick = () => {
      void unlockSound().then(setAudible)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [chosen, audible])

  const onEnable = async () => {
    await enableSosAlerts()
    setChosen(true)
    setAudible(soundUnlocked())
  }

  // Notifications refused in this browser: the button cannot help, so say where to turn them on.
  // The banner and the sound still work, so the badge is a warning, not "off".
  const blocked = chosen && audible && notificationsBlocked()
  const alertsOff = !blocked && (!chosen || !audible || (notificationsSupported() && !notificationsAllowed()))

  return (
    <div className="flex flex-col empty:hidden">
      {incidents.length > 0 && (
        // A live region that announces a new banner only, not each minute's "4 min ago" change, and
        // leaves each banner a plain link for screen readers.
        <ul
          className="flex flex-col"
          aria-label={t('sos.banner.label')}
          aria-live="assertive"
          aria-relevant="additions"
          data-testid="sos-banners"
        >
          {shown.map((incident) => {
            const isActive = incident.state === 'ACTIVE'
            return (
              <li key={incident.id}>
                <Link
                  href={incidentPath(incident.id)}
                  className={cn(
                    'flex min-h-12 items-center gap-3 border-b px-4 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring lg:px-6',
                    isActive
                      ? // A light line between two strips, so two SOS never read as one.
                        'border-destructive-foreground/40 bg-destructive text-destructive-foreground'
                      : 'border-destructive bg-destructive-soft text-destructive',
                  )}
                >
                  <Siren size={20} aria-hidden="true" weight="fill" className={isActive ? 'animate-pulse' : undefined} />
                  <span className="flex-1">{bannerText(incident, now, t)}</span>
                  <span className="text-xs font-normal underline">{t('common.open')}</span>
                </Link>
              </li>
            )
          })}
          {awaiting.length > 1 ? (
            <li data-testid="sos-awaiting-summary">
              <Link
                href="/sos"
                className="flex min-h-12 items-center gap-3 border-b border-destructive bg-destructive-soft px-4 py-3 text-sm font-semibold text-destructive focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring lg:px-6"
              >
                <Siren size={20} aria-hidden="true" weight="fill" />
                <span className="flex-1">{t('sos.banner.awaitingMany', { number: awaiting.length })}</span>
                <span className="text-xs font-normal underline">{t('sos.banner.openList')}</span>
              </Link>
            </li>
          ) : null}
        </ul>
      )}
      {unreachable && (
        <div
          role="status"
          className="border-b border-destructive bg-destructive-soft px-4 py-3 text-sm font-semibold text-destructive lg:px-6"
          data-testid="sos-unreachable"
        >
          {fulfilledTimeStamp
            ? // f.time is on the co-op's time, never the browser's zone (adminweb AGENTS.md).
              t('sos.alerts.unreachableSince', { time: f.time(new Date(fulfilledTimeStamp)) })
            : t('sos.alerts.unreachable')}
        </div>
      )}
      {blocked && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-b px-4 py-1.5 lg:px-6" data-testid="sos-notifications-blocked">
          <span className="inline-flex items-center gap-1 rounded-full border border-warning-foreground/20 bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-foreground">
            <BellSlash size={14} aria-hidden="true" weight="bold" />
            {t('sos.alerts.blocked')}
          </span>
        </div>
      )}
      {alertsOff && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-b px-4 py-1.5 lg:px-6" data-testid="sos-alerts-off">
          <span className="inline-flex items-center gap-1 rounded-full bg-destructive px-2.5 py-0.5 text-xs font-semibold text-destructive-foreground">
            <BellSlash size={14} aria-hidden="true" weight="bold" />
            {t('sos.alerts.off')}
          </span>
          <Button size="sm" variant="outline" onClick={onEnable}>
            {chosen && !audible ? t('sos.alerts.soundOn') : t('sos.alerts.enable')}
          </Button>
        </div>
      )}
    </div>
  )
}
