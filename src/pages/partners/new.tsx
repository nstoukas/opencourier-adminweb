import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { AddRestaurantPage } from '@/modules/partners/form/AddRestaurantPage'

// Spec 0105 (AC-2): /partners/new. Next.js prefers this fixed address over the [partnerId] folder beside it.
const AddRestaurantRoute: NextPageWithLayout = () => <AddRestaurantPage />

AddRestaurantRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default AddRestaurantRoute
