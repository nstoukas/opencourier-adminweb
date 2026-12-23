// Spec 0105 (AC-15) and spec 0104 (AC-17): a login the admin has just made, shown once, for a rider or a restaurant.
import React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { NewLogin } from './NewLogin'

const BOTH = 'Email: a@b.gr\nPassword: secret-123'
const writeText = jest.fn((_: string) => Promise.resolve())

beforeEach(() => {
  writeText.mockClear()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
})

const show = (copyAll?: string, language: 'en' | 'el' = 'en') =>
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <NewLogin done="It worked" email="a@b.gr" password="secret-123" copyAll={copyAll}>
        <a href="/list">Back</a>
      </NewLogin>
    </I18nextProvider>,
  )
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }))
  // Lets the clipboard's answer land and be drawn.
  await act(() => Promise.resolve())
}

describe('NewLogin (spec 0105, AC-15)', () => {
  it('gives the keyboard to the green line, and shows the login, the yellow line and what comes after', () => {
    show()

    expect(document.activeElement).toBe(screen.getByText('It worked').closest('[role="status"]'))
    expect(screen.getByText('a@b.gr')).toBeInTheDocument()
    expect(screen.getByText('secret-123')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Copy the password now. It is not shown again.')
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument()
  })

  it('has no Copy all unless given a text for it (a rider)', () => {
    show()

    expect(screen.queryByRole('button', { name: 'Copy all' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy: Email' })).toBeInTheDocument()
  })

  it.each([
    ['en', 'Copy all', 'Copied'],
    ['el', 'Αντιγραφή όλων', 'Αντιγράφηκε'],
  ] as const)('Copy all puts exactly the given text on the clipboard and says so (%s)', async (language, button, copied) => {
    show(BOTH, language)

    await press(button)

    expect(writeText.mock.calls).toEqual([[BOTH]])
    expect(screen.getByText(copied)).toHaveAttribute('role', 'status')
  })

  it('says to select the text when the browser does not copy', async () => {
    writeText.mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')))
    show(BOTH)

    await press('Copy all')

    expect(screen.getByText('The browser did not copy. Select the text and copy it yourself.')).toHaveAttribute(
      'role',
      'status',
    )
    expect(screen.queryByText('Copied')).not.toBeInTheDocument()
  })

  it('every Copy button is at least 48 px high on a phone (AC-17)', () => {
    show(BOTH)

    for (const button of screen.getAllByRole('button')) expect(button.className).toContain('max-md:min-h-12')
  })
})
