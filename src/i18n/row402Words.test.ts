import { createI18n } from './createI18n'

// Row 402: the exact words of the texts it changed and no component test reads in both languages.
it.each([
  ['partners.customers.searchPlaceholder', 'Name or phone', 'Όνομα ή τηλέφωνο'],
  ['privacy.notices.fillDetails', 'Fill it in under Settings', 'Συμπληρώστε το στις Ρυθμίσεις'],
  ['privacy.notices.changeValues', 'Change the values under Settings', 'Αλλάξτε τις τιμές στις Ρυθμίσεις'],
])('%s', (key, english, greek) => {
  expect(createI18n('en').t(key)).toBe(english)
  expect(createI18n('el').t(key)).toBe(greek)
})
