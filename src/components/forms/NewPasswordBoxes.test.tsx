// Spec 0108 (AC-18): a password form sent empty says what is missing under both boxes.
import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { EMPTY_PAIR, NewPasswordBoxes } from './NewPasswordBoxes'

it('AC-18: sent with both boxes empty, both say "This is needed."', () => {
  render(
    <I18nextProvider i18n={createI18n('en')}>
      {/* `checked` is what the form passes once it has been sent. */}
      <NewPasswordBoxes id="own" pair={EMPTY_PAIR} onChange={() => {}} checked />
    </I18nextProvider>,
  )

  expect(screen.getByLabelText('New password')).toHaveAccessibleDescription('This is needed.')
  expect(screen.getByLabelText(/again|repeat/i)).toHaveAccessibleDescription('This is needed.')
})
