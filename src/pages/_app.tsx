import AuthGuard from '@/modules/auth/components/auth-guard'
import { RoleGuard } from '@/modules/auth/components/RoleGuard'
import { SheetsManager } from '@/modules/shared/components/SheetManager'
import { wrapper } from '@/redux/store'
import {
	ModalManager,
	Toaster,
	TooltipProvider,
} from '../admin-web-components';
// The design's colours and radius: a generated copy, never edited here (spec 0082).
import '../admin-web-components/styles/theme.css';
import '../admin-web-components/styles/globals.css';
import dayjs from 'dayjs'
import enLocale from 'dayjs/locale/en'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import weekday from 'dayjs/plugin/weekday'
import { NextPage } from 'next'
// NextApp is Next's own App component; its getInitialProps runs each page's own getInitialProps.
import NextApp, { type AppContext, type AppProps } from 'next/app'
import Head from 'next/head'
import { IconContext } from '@phosphor-icons/react'
import { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { PersistGate } from 'redux-persist/integration/react'
import { AppLanguage } from '@/i18n/AppLanguage'
import { DEFAULT_LANGUAGE, languageFromCookies, type Language } from '@/i18n/language'
import { loadTexts } from '@/i18n/loadTexts'

dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(weekday)
dayjs.locale({
  ...enLocale,
  weekStart: 1,
})

export type NextPageWithLayout<P = object, IP = P> = NextPage<P, IP> & {
  getLayout?: (page: ReactElement) => ReactNode
}

export type WithLayout = {
  Component: NextPageWithLayout
}

export type WithAuth = {
  Component: {
    public?: boolean
  }
}

// The language getInitialProps read from the `oc_lang` cookie rides along with the page's props. `?` lets
// it be missing (Greek then, the default).
type AppPropsWithExtras = AppProps & WithLayout & WithAuth & { language?: Language }

// Phosphor icons are pictures beside words, so screen readers should skip them. lucide did
// this on its own; Phosphor does not, so every icon gets aria-hidden here by default. An icon
// that carries meaning alone (the Spinner) passes aria-hidden={false}, and an icon only button
// needs its own words (an sr-only span or aria-label).
// The value replaces Phosphor's defaults rather than adding to them, so they are repeated here.
const ICON_DEFAULTS = {
  color: 'currentColor',
  size: '1em',
  weight: 'regular',
  mirrored: false,
  'aria-hidden': true,
} as const

function App({ Component, language = DEFAULT_LANGUAGE, ...rest }: AppPropsWithExtras) {
  const { store, props } = wrapper.useWrappedStore(rest)
  const getLayout = Component.getLayout ?? ((page) => page)

  return (
    <AppLanguage language={language}>
    {/* A React context Provider hands a value to every component below it without passing props. */}
    <IconContext.Provider value={ICON_DEFAULTS}>
      <TooltipProvider>
        <AppTitle />
        <PersistGate persistor={store.__persistor} loading={null}>
          {Component.public ? (
            getLayout(<Component {...props.pageProps} />)
          ) : (
            <AuthGuard>
              {/* Around the layout too, so a page someone may not open sends none of its requests (spec 0108). */}
              <RoleGuard>
                {/* No <main> here: the shell (DefaultLayout) draws the page's one <main>. */}
                {getLayout(<Component {...props.pageProps} />)}
              </RoleGuard>
            </AuthGuard>
          )}
        </PersistGate>
        <Toaster />
        <SheetsManager />
        <ModalManager />
      </TooltipProvider>
    </IconContext.Provider>
    </AppLanguage>
  )
}

// The browser tab's title, in the reader's language. Its own component because useTranslation must run
// inside AppLanguage above.
function AppTitle() {
  const { t } = useTranslation()
  return (
    <Head>
      <title>{t('common.appName')}</title>
    </Head>
  )
}

// getInitialProps runs on the server for the first page load (with the request's Cookie header) and in
// the browser for each later page change (with document.cookie). Reading the language here, not in a
// useEffect, is what lets the first HTML already be in the right language with no flash and no hydration
// mismatch (spec 0054, AC-2). It also turns off Next's static pages for this app, which is fine: every
// page but the sign in sits behind the sign in anyway. withRedux below copies it onto the wrapped App.
App.getInitialProps = async (context: AppContext) => {
  const appProps = await NextApp.getInitialProps(context)
  const cookies = context.ctx.req
    ? context.ctx.req.headers.cookie
    : typeof document !== 'undefined'
      ? document.cookie
      : undefined
  const language = languageFromCookies(cookies)
  // In the browser only: another tab may have switched language, so its texts are here before the next page is drawn.
  // A failed fetch is ignored: the page then stays in the language it has (row 442).
  if (!context.ctx.req) await loadTexts(language).catch(() => undefined)
  return { ...appProps, language }
}

export default wrapper.withRedux(App)
