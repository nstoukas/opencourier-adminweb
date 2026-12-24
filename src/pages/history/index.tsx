import { ReactElement } from 'react'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { HistoryPage } from '@/modules/history/HistoryPage'
import { NextPageWithLayout } from '@/pages/_app'

// What admins did on deliveries (spec 0107).
const HistoryRoute: NextPageWithLayout = () => <HistoryPage />

HistoryRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default HistoryRoute
