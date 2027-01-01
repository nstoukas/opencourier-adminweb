// Row 442: AppLanguage loads only the reader's language on first draw and fetches the other only
// when asked for, without remounting the page or losing typed text on a language switch.
import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useTranslation } from 'react-i18next'
import type { i18n as I18n } from 'i18next'
import { AppLanguage } from './AppLanguage'
import { applyLanguage, forgetChosenBeforeSignIn, languageSettled } from './languageChoice'
import { el } from './resources/el'
import { en } from './resources/en'

function Probe({ onI18n }: { onI18n?: (i18n: I18n) => void }) {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState('')
  onI18n?.(i18n)

  return (
    <div>
      <p data-testid="word">{t('auth.submit')}</p>
      <input
        aria-label="Draft"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
    </div>
  )
}

describe('AppLanguage one-language loading (row 442)', () => {
  afterEach(async () => {
    await languageSettled()
    forgetChosenBeforeSignIn()
  })

  it('draws first in Greek with only Greek texts loaded', async () => {
    let instance: I18n | undefined

    render(
      <AppLanguage language="el">
        <Probe onI18n={(i18n) => (instance = i18n)} />
      </AppLanguage>
    )

    expect(await screen.findByText(el.auth.submit)).toBeInTheDocument()
    expect(screen.queryByText(en.auth.submit)).toBeNull()
    expect(instance?.language).toBe('el')
    expect(instance?.hasResourceBundle('el', 'translation')).toBe(true)
    expect(instance?.hasResourceBundle('en', 'translation')).toBe(false)
  })

  it('draws first in English with only English texts loaded', async () => {
    let instance: I18n | undefined

    render(
      <AppLanguage language="en">
        <Probe onI18n={(i18n) => (instance = i18n)} />
      </AppLanguage>
    )

    expect(await screen.findByText(en.auth.submit)).toBeInTheDocument()
    expect(screen.queryByText(el.auth.submit)).toBeNull()
    expect(instance?.language).toBe('en')
    expect(instance?.hasResourceBundle('en', 'translation')).toBe(true)
    expect(instance?.hasResourceBundle('el', 'translation')).toBe(false)
  })

  it('keeps typed text and the same input element when switching language with one language loaded', async () => {
    let instance: I18n | undefined

    const { rerender } = render(
      <AppLanguage language="el">
        <Probe onI18n={(i18n) => (instance = i18n)} />
      </AppLanguage>
    )

    expect(await screen.findByText(el.auth.submit)).toBeInTheDocument()

    const input = screen.getByLabelText('Draft') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Unsaved note in Greek session' } })
    expect(input.value).toBe('Unsaved note in Greek session')

    await act(async () => {
      if (!instance) throw new Error('expected i18n instance')
      await applyLanguage(instance, 'en')
    })

    await waitFor(() => {
      expect(screen.getByTestId('word')).toHaveTextContent(en.auth.submit)
    })

    // Re-rendering with the new cookie prop (as on navigation) must not remount the tree either.
    rerender(
      <AppLanguage language="en">
        <Probe onI18n={(i18n) => (instance = i18n)} />
      </AppLanguage>
    )

    const inputAfter = screen.getByLabelText('Draft') as HTMLInputElement
    expect(inputAfter).toBe(input)
    expect(inputAfter.value).toBe('Unsaved note in Greek session')
  })

  it('follows a language prop change (e.g. another tab changed the cookie) while keeping typed text', async () => {
    const { rerender } = render(
      <AppLanguage language="el">
        <Probe />
      </AppLanguage>
    )

    expect(await screen.findByText(el.auth.submit)).toBeInTheDocument()

    const input = screen.getByLabelText('Draft') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'Keep this draft' } })

    rerender(
      <AppLanguage language="en">
        <Probe />
      </AppLanguage>
    )

    await waitFor(() => {
      expect(screen.getByTestId('word')).toHaveTextContent(en.auth.submit)
    })
    expect((screen.getByLabelText('Draft') as HTMLInputElement).value).toBe('Keep this draft')
  })
})
