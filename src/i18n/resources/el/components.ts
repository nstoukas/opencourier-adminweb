// components: Greek texts, key for key with ../en/components.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['components']` makes TypeScript refuse a key missing here or added only here.
export const components: Translations['components'] = {
  // A login just made for a rider or a restaurant, shown once (src/components/forms/NewLogin.tsx).
  newLogin: {
    keepPassword: 'Αντιγράψτε τον κωδικό τώρα. Δεν θα εμφανιστεί ξανά.',
    copy: 'Αντιγραφή',
    copyLabel: 'Αντιγραφή: {{what}}',
    copied: 'Αντιγράφηκε',
    copyFailed: 'Ο περιηγητής δεν αντέγραψε. Επιλέξτε το κείμενο και αντιγράψτε το.',
    email: 'Email',
    password: 'Κωδικός πρόσβασης',
    copyAll: 'Αντιγραφή όλων',
  },
  // What stands where a list goes, and its search box (spec 0099, src/components/lists).
  list: {
    noMatch: 'Δεν βρέθηκε κάτι',
    clearFilters: 'Καθαρισμός φίλτρων',
    clearSearch: 'Καθαρισμός αναζήτησης',
    refreshFailed: 'Δεν ανανεώθηκε.',
    asOf: 'Εικόνα από τις {{time}}.',
    // At one o'clock, where Greek needs another word.
    asOfOneOClock: 'Εικόνα από τη {{time}}.',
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
    // Which rows of the whole list show.
    range: '{{from}} έως {{to}} από {{total}}',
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
  // The co-op's own map (spec 0077): the note on a map whose area file did not load (AC-5), and the line
  // under the Instance configuration region map (AC-4).
  map: {
    backgroundUnavailable: 'Ο χάρτης δεν είναι διαθέσιμος',
    regionHelp: 'Ο χάρτης καλύπτει την περιοχή που εξυπηρετεί αυτή η εγκατάσταση, και περίπου 10 χλμ. γύρω της. Μεγαλύτερη περιοχή είναι ρύθμιση στον διακομιστή.',
    // Row 389: the drawing tools' names, where they are clearer than the map library's own.
    draw: {
      edit: 'Αλλαγή σχήματος',
      move: 'Μετακίνηση σχήματος',
      cut: 'Αφαίρεση κομματιού',
      remove: 'Διαγραφή σχήματος',
      turn: 'Περιστροφή σχήματος',
    },
  },
}
