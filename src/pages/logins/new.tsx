import type { ReactElement } from 'react'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { AddLoginPage } from '@/modules/logins/AddLoginPage'
import type { NextPageWithLayout } from '@/pages/_app'

// Spec 0108: /logins/new. Next.js prefers this fixed address over [loginId].tsx beside it.
const AddLoginRoute: NextPageWithLayout = () => <AddLoginPage />

AddLoginRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default AddLoginRoute
