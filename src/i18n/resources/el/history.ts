import type { Translations } from '../en'

// history: Greek texts (spec 0107), the same keys as ../en/history.ts.
export const history: Translations['history'] = {
  title: 'Ιστορικό ενεργειών',
  description: 'Τι έκαναν οι διαχειριστές στις παραγγελίες, με τα νεότερα πρώτα. Ημέρες σε ώρα Ελλάδας.',
  admin: 'Διαχειριστής',
  closedLogin: '{{name}} (κλειστός)',
  everyone: 'Όλοι',
  from: 'Από',
  to: 'Έως',
  when: 'Καταγράφηκε',
  act: 'Ενέργεια',
  order: 'Παραγγελία',
  newer: 'Νεότερα',
  older: 'Παλαιότερα',
  empty: 'Καμία ενέργεια διαχειριστή σε παραγγελία ακόμα.',
  loadFailed: 'Δεν φορτώθηκε το ιστορικό.',
  adminsFailed: 'Δεν φορτώθηκε η λίστα των διαχειριστών.',
  badDay: 'Επιλέξτε μια υπαρκτή ημέρα.',
  badOrder: 'Η πρώτη ημέρα πρέπει να είναι πριν ή ίδια με την τελευταία.',
}
