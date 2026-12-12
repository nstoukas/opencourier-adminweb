// components: Greek texts, key for key with ../en/components.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['components']` makes TypeScript refuse a key missing here or added only here.
export const components: Translations['components'] = {
  dataTable: {
    noResults: 'Κανένα αποτέλεσμα.',
  },
  pagination: {
    label: 'σελίδες',
    previousLabel: 'Μετάβαση στην προηγούμενη σελίδα',
    previous: 'Προηγούμενη',
    nextLabel: 'Μετάβαση στην επόμενη σελίδα',
    next: 'Επόμενη',
    firstLabel: 'Μετάβαση στην πρώτη σελίδα',
    lastLabel: 'Μετάβαση στην τελευταία σελίδα, σελίδα {{page}}',
    morePages: 'Περισσότερες σελίδες',
    pageOf: 'Σελίδα {{page}} από {{total}}',
  },
  sidebar: {
    menu: 'Μενού',
    description: 'Σύνδεσμοι προς κάθε σελίδα της διαχείρισης.',
    openMenu: 'Άνοιγμα μενού',
  },
  spinner: {
    loading: 'Φόρτωση',
  },
  breadcrumb: {
    label: 'Διαδρομή',
  },
  placesAutocomplete: {
    placeholder: 'Αναζήτηση διεύθυνσης',
    empty: 'Δεν βρέθηκε διεύθυνση.',
  },
}
