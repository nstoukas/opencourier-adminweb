import type { ReactElement } from 'react'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { AddCourierPage } from '@/modules/couriers/AddCourierPage'
import type { NextPageWithLayout } from '@/pages/_app'

// Spec 0104 (AC-13): /couriers/new. Next.js prefers this fixed address over [courierId].tsx beside it.
const AddCourierRoute: NextPageWithLayout = () => <AddCourierPage />

AddCourierRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default AddCourierRoute
