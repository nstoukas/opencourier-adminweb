import type { NextPage } from 'next'
import { useRouter } from 'next/router'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { EditRestaurantPage } from '@/modules/partners/form/EditRestaurantPage'

// Spec 0105 (AC-2): /partners/<id>/edit.
const EditRestaurantRoute: NextPage = () => {
  const router = useRouter()
  // Empty on the first render, before Next.js has read the id from the URL.
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''
  return (
    <DefaultLayout>
      <EditRestaurantPage partnerId={partnerId} />
    </DefaultLayout>
  )
}

export default EditRestaurantRoute
