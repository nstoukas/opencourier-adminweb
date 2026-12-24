import type { ReactElement } from 'react'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { LoginsPage } from '@/modules/logins/LoginsPage'
import type { NextPageWithLayout } from '@/pages/_app'

// Spec 0108: who can sign in to this dashboard. Admins only (navGroups.ts).
const LoginsRoute: NextPageWithLayout = () => <LoginsPage />

LoginsRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default LoginsRoute
