import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '@/i18n/createI18n'
import { ChargeBillLink } from './ChargeBillLink'

// Next.js <Link> throws on dynamic Pages-router href objects outside a Pages router, so resolve [param] into href.
jest.mock('next/link', () => {
  return function MockLink({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode
    href: string | { pathname?: string; query?: Record<string, string> }
    className?: string
  }) {
    let resolvedHref = typeof href === 'string' ? href : href.pathname ?? ''
    if (typeof href === 'object' && href.query) {
      for (const [key, value] of Object.entries(href.query)) {
        resolvedHref = resolvedHref.replace(`[${key}]`, value)
      }
    }
    return (
      <a href={resolvedHref} {...rest}>
        {children}
      </a>
    )
  }
})

describe('ChargeBillLink (spec 0110, review minor: bill link without reference)', () => {
  // 12:05 UTC in November is 14:05 in Athens (UTC+2).
  const createdAt = '2026-11-18T12:05:00Z'
  const month = '2026-11'
  const partnerId = 'partner-42'
  const expectedHref = `/charges/${month}/${partnerId}`

  // Wrap in a pinned i18n instance so each assertion explicitly checks English or Greek.
  function renderLink(reference: string | null, language: 'en' | 'el') {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <ChargeBillLink bill={{ reference, createdAt, month }} partnerId={partnerId} />
      </I18nextProvider>
    )
  }

  it('names a bill with a reference in English and Greek and links to that restaurant month', () => {
    const { unmount } = renderLink('INV-1', 'en')
    const enLink = screen.getByRole('link', { name: 'On bill INV-1' })
    expect(enLink).toHaveAttribute('href', expectedHref)
    unmount()

    renderLink('  INV-1  ', 'el')
    const elLink = screen.getByRole('link', { name: 'Στην τιμολόγηση INV-1' })
    expect(elLink).toHaveAttribute('href', expectedHref)
  })

  it.each([
    ['null', null],
    ['only spaces', '   '],
  ])(
    'names a bill whose reference is %s by its Athens day and time, never doubling the word',
    (_label, reference) => {
      const { unmount } = renderLink(reference, 'en')
      const enLink = screen.getByRole('link', { name: 'On the bill of 18/11/2026 14:05' })
      expect(enLink).toHaveAttribute('href', expectedHref)
      expect(enLink.textContent).not.toMatch(/On bill Billed/i)
      unmount()

      renderLink(reference, 'el')
      const elLink = screen.getByRole('link', { name: 'Στην τιμολόγηση της 18/11/2026 14:05' })
      expect(elLink).toHaveAttribute('href', expectedHref)
      expect(elLink.textContent).not.toContain('Στην τιμολόγηση Τιμολόγηση')
    }
  )
})
