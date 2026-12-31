import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { useRouter } from 'next/router'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { EditRestaurantPage } from '@/modules/partners/form/EditRestaurantPage'

// Spec 0105 (AC-2): /partners/<id>/edit.
const EditRestaurantRoute: NextPageWithLayout = () => {
  const router = useRouter()
  // Empty on the first render, before Next.js has read the id from the URL.
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''
  return <EditRestaurantPage partnerId={partnerId} />
}

EditRestaurantRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default EditRestaurantRoute
