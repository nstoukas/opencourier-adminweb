import type { NextPage } from 'next'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { AddRestaurantPage } from '@/modules/partners/form/AddRestaurantPage'

// Spec 0105 (AC-2): /partners/new. Next.js prefers this fixed address over the [partnerId] folder beside it.
const AddRestaurantRoute: NextPage = () => (
  <DefaultLayout>
    <AddRestaurantPage />
  </DefaultLayout>
)

export default AddRestaurantRoute
