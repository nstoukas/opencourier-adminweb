import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { DataRequestDetails } from '@/modules/privacy/requests/DataRequestDetails'
import { NextPageWithLayout } from '@/pages/_app'
import { useRouter } from 'next/router'
import { ReactElement } from 'react'

// One request about a person's data (spec 0078), at EAdminRoutes.DATA_REQUEST_DETAILS.
const DataRequestRoute: NextPageWithLayout = () => {
  const router = useRouter()
  // Empty on the first render, before Next.js has read the id from the URL.
  const requestId = (router.query.requestId as string | undefined) ?? ''
  return <DataRequestDetails requestId={requestId} />
}

DataRequestRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default DataRequestRoute
