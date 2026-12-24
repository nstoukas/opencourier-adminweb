import type { ReactElement } from 'react'
import { useRouter } from 'next/router'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { LoginDetails } from '@/modules/logins/LoginDetails'
import type { NextPageWithLayout } from '@/pages/_app'

// Spec 0108: one dashboard login.
const LoginRoute: NextPageWithLayout = () => {
  const { loginId } = useRouter().query
  return typeof loginId === 'string' ? <LoginDetails loginId={loginId} /> : null
}

LoginRoute.getLayout = (page: ReactElement) => <DefaultLayout>{page}</DefaultLayout>

export default LoginRoute
