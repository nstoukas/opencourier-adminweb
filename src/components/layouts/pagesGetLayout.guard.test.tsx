// Row 438: Every signed-in admin page must attach its frame through Page.getLayout returning a
// DefaultLayout element, so _app.tsx keeps the menu and SOS ticker mounted between pages.
// Reading src/pages from disk ensures any newly added page is automatically covered.
import fs from 'fs'
import path from 'path'
import React from 'react'

// ESM-only packages imported by a few pages (markdown preview, Leaflet maps); we only inspect getLayout, never render them.
jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }))
jest.mock('react-leaflet', () => ({}))
jest.mock('protomaps-leaflet', () => ({ leafletLayer: jest.fn() }))

import { DefaultLayout } from './DefaultLayout'
import type { NextPageWithLayout } from '@/pages/_app'
import ChatRoutePage from '@/pages/chat/[[...threadId]]'
import InstanceConfigurationPage from '@/pages/instance-configuration'
import LoginPage from '@/pages/login'
import ChargesStatementRoute from '@/pages/charges/statement/[billId]'

const PAGES_DIR = path.resolve(__dirname, '../../pages')

// Every page file excepted from the getLayout rule, with the reason it stands outside DefaultLayout.
const EXCEPTIONS: Record<string, string> = {
  '_app.tsx': 'Next.js App shell that invokes each page getLayout',
  '_document.tsx': 'Next.js server-side HTML document wrapper, not an admin page',
  'login/index.tsx': 'Public sign-in screen rendered outside the signed-in admin frame',
  'charges/statement/[billId].tsx': 'Printable bill statement rendered alone with no sidebar (spec 0036, AC-9)',
}

// Recursively lists every .ts/.tsx/.js/.jsx file under src/pages as posix paths relative to src/pages.
function collectPageFiles(dir: string, base = dir): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const out: string[] = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectPageFiles(full, base))
    } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      out.push(path.relative(base, full).split(path.sep).join('/'))
    }
  }
  return out.sort()
}

function isExcepted(relPath: string): boolean {
  // Next.js API route handlers under src/pages/api/ are server endpoints, not React pages.
  if (relPath.startsWith('api/')) return true
  return relPath in EXCEPTIONS
}

describe('every admin page uses Page.getLayout with DefaultLayout (row 438)', () => {
  const allFiles = collectPageFiles(PAGES_DIR)
  const adminPageFiles = allFiles.filter((rel) => !isExcepted(rel))

  it('discovers the admin pages from src/pages on disk (sanity check so the guard cannot pass empty)', () => {
    expect(adminPageFiles.length).toBeGreaterThanOrEqual(30)
    expect(adminPageFiles).toContain('404.tsx')
    expect(adminPageFiles).toContain('deliveries/index.tsx')
    expect(adminPageFiles).toContain('partners/[partnerId]/edit.tsx')
    expect(adminPageFiles).toContain('chat/[[...threadId]].tsx')
    expect(adminPageFiles).toContain('instance-configuration/index.tsx')
  })

  it.each(adminPageFiles)('%s exports a default page whose getLayout wraps the page in DefaultLayout', (relPath) => {
    const fullPath = path.join(PAGES_DIR, relPath)
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require(fullPath) as { default?: NextPageWithLayout }
    const Page = mod.default

    expect(typeof Page).toBe('function')
    expect(typeof Page?.getLayout).toBe('function')

    const probe = <span data-testid="layout-probe">probe</span>
    const wrapped = Page?.getLayout?.(probe)

    expect(React.isValidElement(wrapped)).toBe(true)
    const element = wrapped as React.ReactElement<{ children?: React.ReactNode }>
    expect(element.type).toBe(DefaultLayout)
    expect(element.props.children).toBe(probe)
  })

  it('keeps the documented exceptions without DefaultLayout getLayout', () => {
    // Login is public and never wrapped in DefaultLayout.
    expect((LoginPage as NextPageWithLayout & { public?: boolean }).public).toBe(true)
    expect((LoginPage as NextPageWithLayout).getLayout).toBeUndefined()
    // Printable bill statement deliberately omits getLayout so it prints without the sidebar.
    expect(ChargesStatementRoute.getLayout).toBeUndefined()
  })

  it('keeps chat getLayout props: fillViewport and className "p-0 lg:p-0"', () => {
    const probe = <div />
    const wrapped = ChatRoutePage.getLayout?.(probe)

    expect(React.isValidElement(wrapped)).toBe(true)
    const element = wrapped as React.ReactElement<{ fillViewport?: boolean; className?: string; children?: React.ReactNode }>
    expect(element.type).toBe(DefaultLayout)
    expect(element.props.fillViewport).toBe(true)
    expect(element.props.className).toBe('p-0 lg:p-0')
    expect(element.props.children).toBe(probe)
  })

  it('keeps settings (instance-configuration) getLayout props: className "flex flex-col"', () => {
    const probe = <div />
    const wrapped = InstanceConfigurationPage.getLayout?.(probe)

    expect(React.isValidElement(wrapped)).toBe(true)
    const element = wrapped as React.ReactElement<{ className?: string; children?: React.ReactNode }>
    expect(element.type).toBe(DefaultLayout)
    expect(element.props.className).toBe('flex flex-col')
    expect(element.props.children).toBe(probe)
  })
})
