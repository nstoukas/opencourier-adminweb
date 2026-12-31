import React from 'react'
import type { ReactElement } from 'react'
import type { NextPageWithLayout } from '@/pages/_app'
import { useRouter } from 'next/router'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { RestaurantDetails } from '@/modules/partners/RestaurantDetails'

// A restaurant's page (spec 0024). The route keeps its old name, /partners/[partnerId].
const PartnerDetailsPage: NextPageWithLayout = () => {
  const router = useRouter()
  // Empty on the first render, before Next.js has read the id from the URL.
  const partnerId = typeof router.query.partnerId === 'string' ? router.query.partnerId : ''

  return <RestaurantDetails partnerId={partnerId} />
}

PartnerDetailsPage.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default PartnerDetailsPage
