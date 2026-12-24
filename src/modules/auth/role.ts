import { createContext, useContext } from 'react'
import type { DashboardRole } from '@/backend-admin-sdk'

// Spec 0108: who is signed in, an admin or a dispatcher; null until the server has said. A React context hands one value to
// everything drawn inside its Provider, without passing it from part to part. RoleGuard, around every page, gives the real
// one; 'ADMIN' is only what a part drawn on its own in a test gets. It decides what is drawn, never what is allowed: the
// server checks every request itself.
export const RoleContext = createContext<DashboardRole | null>('ADMIN')

export const useRole = (): DashboardRole | null => useContext(RoleContext)

// For the parts only an admin sees. False while the role is not known.
export const useIsAdmin = (): boolean => useRole() === 'ADMIN'
