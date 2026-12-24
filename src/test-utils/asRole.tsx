// Spec 0108: a real page over the fake server of listPages, drawn as an admin or as a dispatcher. RoleGuard gives the role
// in the app; here RoleContext is set by hand. Import listPages (through this file) before anything else from the app.
import { server, showPage, type ShownPage } from './listPages'
import React, { type ComponentType } from 'react'
import { RoleContext } from '../modules/auth/role'
import { Toaster } from '../admin-web-components'
import type { DashboardRole } from '../backend-admin-sdk'
import type { Language } from '../i18n/language'

export function showAs(role: DashboardRole, Page: ComponentType<any>, language: Language = 'en'): Promise<ShownPage> {
  const WithRole = () => (
    <RoleContext.Provider value={role}>
      <Page />
      <Toaster />
    </RoleContext.Provider>
  )
  return showPage(WithRole, language)
}

/** Every SDK call made so far, as `group.method`, each name once. */
export const askedFor = (): string[] => Array.from(new Set(server.calls.map((call) => call.name))).sort()
