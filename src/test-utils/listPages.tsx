// The real list pages over a real Redux store and the real RTK Query (spec 0099). Only the server (the SDK's
// calls), the router, the admin frame and the dispatch panel are faked, so slow, failed and refreshed answers
// behave as in the browser. Import this before anything else from the app, so the fakes are in place first.
import React, { type ComponentType } from 'react'
import { act, render, type RenderResult } from '@testing-library/react'
import { Provider } from 'react-redux'
import { I18nextProvider } from 'react-i18next'
import { api } from '../api'
import { Tags } from '../api/utils/tags'
import { makeStore, type AppStore } from '../redux/store'
import { createI18n } from '../i18n/createI18n'
import type { Language } from '../i18n/language'

type Answer = (...args: any[]) => unknown

/** The fake server: one answer per SDK call, named as `group.method`, and every call that was made. */
export const server = {
  answers: {} as Record<string, Answer>,
  calls: [] as { name: string; args: any[] }[],
  /** The arguments of every call of one name, oldest first. */
  asked(name: string): any[][] {
    return server.calls.filter((call) => call.name === name).map((call) => call.args)
  },
}

function mockAsk(name: string, args: any[]): Promise<unknown> {
  server.calls.push({ name, args })
  const answer = server.answers[name]
  // A call nobody answers stays in flight.
  return answer ? Promise.resolve().then(() => answer(...args)) : new Promise(() => {})
}

/** A refusal or a fallen server, for an answer to throw. */
export function fail(statusCode = 500, message?: string): Answer {
  return () => {
    throw { statusCode, message }
  }
}

/** An answer that waits until the test sends it. */
export function held(): { answer: () => Promise<unknown>; send: (value: unknown) => void; refuse: (reason: unknown) => void } {
  let send: (value: unknown) => void = () => {}
  let refuse: (reason: unknown) => void = () => {}
  const answer = new Promise((resolve, reject) => {
    send = resolve
    refuse = reject
  })
  return { answer: () => answer, send: (value: unknown) => send(value), refuse: (reason: unknown) => refuse(reason) }
}

export const router = {
  pathname: '/list',
  query: {} as Record<string, string>,
  isReady: true,
  push: jest.fn((..._: unknown[]) => Promise.resolve(true)),
  replace: jest.fn((..._: any[]) => Promise.resolve(true)),
}
const mockListeners = new Set<() => void>()
let mockSnapshot = { ...router }
function redraw(): void {
  mockSnapshot = { ...router }
  mockListeners.forEach((listener) => listener())
}

jest.mock('next/router', () => {
  const react = require('react')
  const subscribe = (listener: () => void) => {
    mockListeners.add(listener)
    return () => mockListeners.delete(listener)
  }
  return { __esModule: true, useRouter: () => react.useSyncExternalStore(subscribe, () => mockSnapshot) }
})
jest.mock('next/link', () => {
  const react = require('react')
  return {
    __esModule: true,
    default: react.forwardRef(({ href, children, ...rest }: any, ref: unknown) => (
      <a
        ref={ref}
        href={typeof href === 'string' ? href : `${href.pathname}?${new URLSearchParams(href.query)}`}
        {...rest}
        // jsdom cannot follow a link; the click itself still travels up to the row.
        onClick={(event: React.MouseEvent) => event.preventDefault()}
      >
        {children}
      </a>
    )),
  }
})
jest.mock('../backend-admin-sdk', () => {
  const actual = jest.requireActual('../backend-admin-sdk')
  // A Proxy answers for any name: `sdk.deliveries().getDeliveries(…)` becomes `mockAsk('deliveries.getDeliveries', …)`.
  class FakeSdk {
    constructor() {
      return new Proxy(this, {
        get: (_, group: string) => () =>
          new Proxy({}, { get: (__, method: string) => (...args: any[]) => mockAsk(`${group}.${method}`, args) }),
      })
    }
  }
  return { ...actual, BackendAdminSdk: FakeSdk }
})
jest.mock('../components/layouts/DefaultLayout', () => ({
  DefaultLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}))
jest.mock('../modules/dispatch-stop/DispatchPanel', () => ({ DispatchPanel: () => null }))

/** The moment every test starts at: 20:14 on 23 December in Athens. */
export const NOW = new Date('2026-12-23T18:14:00Z')

export function resetListPages(): void {
  server.answers = {}
  server.calls = []
  router.query = {}
  router.push = jest.fn((..._: unknown[]) => Promise.resolve(true))
  router.replace = jest.fn((url: any) => {
    router.query = { ...url.query }
    redraw()
    return Promise.resolve(true)
  })
  redraw()
  jest.useFakeTimers()
  jest.setSystemTime(NOW)
}

/** Lets what is in flight land, and what follows from it draw. */
export async function pass(milliseconds = 0): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(milliseconds)
  })
}

export type ShownPage = RenderResult & {
  store: AppStore
  i18n: ReturnType<typeof createI18n>
  /** Asks every list on show again, as a poll or a saved change does. */
  askAgain: () => Promise<void>
}

export async function showPage(Page: ComponentType<any>, language: Language = 'en'): Promise<ShownPage> {
  // Takes in an address the test set before showing the page.
  redraw()
  const store = makeStore()
  const i18n = createI18n(language)
  const shown = render(
    <Provider store={store as any}>
      <I18nextProvider i18n={i18n}>
        <Page />
      </I18nextProvider>
    </Provider>,
  )
  await pass()
  const askAgain = async () => {
    act(() => {
      store.dispatch(api.util.invalidateTags(Object.values(Tags.tagTypes) as any) as any)
    })
    await pass()
  }
  return { ...shown, store, i18n, askAgain }
}
