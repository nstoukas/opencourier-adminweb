import { ReactElement } from 'react'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { DataRequestsPage } from '@/modules/privacy/requests/DataRequestsPage'
import { NextPageWithLayout } from '@/pages/_app'

// People's requests about their data (spec 0078, AC-13 to AC-20).
const DataRequestsRoute: NextPageWithLayout = () => <DataRequestsPage />

DataRequestsRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default DataRequestsRoute
