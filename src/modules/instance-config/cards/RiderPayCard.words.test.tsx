import React from 'react'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { RiderPayCard, optionLabel } from './SettingsCards'
import { ReassignmentPayoutPolicyEditor } from '../components/ReassignmentPayoutPolicyEditor'
import { EMPTY_FORM } from '../settingsDiff'
import { createI18n } from '@/i18n/createI18n'
import { en } from '@/i18n/resources/en'
import { el } from '@/i18n/resources/el'

// Row 255 (Done when: "every code worded"): the pay policies read in words on the settings page (the cancellation
// select and the save bar's optionLabel), and the policy help says what is kept without naming database tables.
const tEn = createI18n('en').t
const tEl = createI18n('el').t
const MENU = { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, NO_COMPENSATION: 0 }

function renderCard(language: 'en' | 'el', cancellationPayoutPolicy: string) {
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <RiderPayCard
        form={{ ...EMPTY_FORM, cancellationPayoutPolicy }}
        set={jest.fn()}
        options={undefined}
        loaded={true}
        policyEditor={null}
        payoutPolicies={MENU}
      />
    </I18nextProvider>,
  )
  return document.getElementById('cancellationPayoutPolicy') as HTMLSelectElement
}

describe('RiderPayCard cancellation policy in words (row 255)', () => {
  it('in English: each option worded, each value the stored name', () => {
    const select = renderCard('en', 'FULL_COMPENSATION')
    const options = Array.from(select.options).filter((option) => option.value !== '')
    expect(options.map((option) => option.text)).toEqual([
      'Full compensation (100%)',
      'Half compensation (50%)',
      'No compensation (0%)',
    ])
    expect(options.map((option) => option.value)).toEqual(['FULL_COMPENSATION', 'HALF_COMPENSATION', 'NO_COMPENSATION'])
  })

  it('in Greek: each option worded', () => {
    const select = renderCard('el', 'FULL_COMPENSATION')
    const texts = Array.from(select.options)
      .filter((option) => option.value !== '')
      .map((option) => option.text)
    expect(texts).toEqual(['Πλήρης αποζημίωση (100%)', 'Μισή αποζημίωση (50%)', 'Καμία αποζημίωση (0%)'])
  })

  it('a policy no longer on the menu is worded too, in both languages', () => {
    const select = renderCard('el', 'STORM_RULE')
    const retired = Array.from(select.options).find((option) => option.value === 'STORM_RULE')
    expect(retired?.text).toBe('Storm rule (δεν υπάρχει πια στη λίστα)')
  })
})

describe('optionLabel for the cancellation policy (row 255, the save bar)', () => {
  it('words the policy in English and Greek', () => {
    expect(optionLabel(tEn, 'cancellationPayoutPolicy', 'FULL_COMPENSATION')).toBe('Full compensation')
    expect(optionLabel(tEl, 'cancellationPayoutPolicy', 'HALF_COMPENSATION')).toBe('Μισή αποζημίωση')
    expect(optionLabel(tEn, 'cancellationPayoutPolicy', 'STORM_RULE')).toBe('Storm rule')
  })
})

describe('the payout policy help names no table (row 255)', () => {
  it('in English: plain words about the pay and the timeline line, no CourierCompensation or DeliveryEvent', () => {
    const text = en.settings.payoutPolicies.pastUnchanged
    expect(text).not.toMatch(/CourierCompensation|DeliveryEvent|<c>/)
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <ReassignmentPayoutPolicyEditor policies={MENU} defaultPolicy="FULL_COMPENSATION" isSaving={false} onSave={jest.fn()} />
      </I18nextProvider>,
    )
    expect(
      screen.getByText(
        // Row 390: a rename now shows on past deliveries too; the recorded pay still does not move.
        'A new name shows everywhere, past deliveries included. Pay already recorded does not change, and a policy you remove keeps its name on them.',
      ),
    ).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/CourierCompensation|DeliveryEvent/)
  })

  it('in Greek: the same, no table names', () => {
    expect(el.settings.payoutPolicies.pastUnchanged).not.toMatch(/CourierCompensation|DeliveryEvent|<c>/)
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <ReassignmentPayoutPolicyEditor policies={MENU} defaultPolicy="FULL_COMPENSATION" isSaving={false} onSave={jest.fn()} />
      </I18nextProvider>,
    )
    expect(
      screen.getByText(/^Το νέο όνομα εμφανίζεται παντού, και στις παλιές παραγγελίες\. Η αμοιβή που έχει ήδη καταγραφεί δεν αλλάζει/),
    ).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/CourierCompensation|DeliveryEvent/)
  })
})
