// logins: Greek texts, key for key with ../en/logins.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['logins']` makes TypeScript refuse a key missing here or added only here.
export const logins: Translations['logins'] = {
  title: 'Λογαριασμοί',
  description: 'Ποιοι συνδέονται στη διαχείριση.',
  one: 'Λογαριασμός',
  name: 'Όνομα',
  email: 'Email',
  role: 'Ρόλος',
  action: 'Ενέργεια',
  roles: { ADMIN: 'Διαχειριστής', DISPATCHER: 'Συντονιστής' },
  open: 'Ανοιχτός',
  closed: 'Κλειστός',
  you: 'Εσείς',
  empty: 'Κανένας λογαριασμός ακόμη.',
  loadFailed: 'Δεν φορτώθηκαν οι λογαριασμοί.',
  failed: 'Δεν αποθηκεύτηκε. Δοκιμάστε ξανά.',
  add: {
    title: 'Νέος λογαριασμός',
    nameHint: 'Φαίνεται δίπλα στις ενέργειές του.',
    emailHint: 'Δεν αλλάζει αργότερα.',
    roles: {
      DISPATCHER: 'Συντονιστής: η μέρα',
      ADMIN: 'Διαχειριστής: όλα, και ρυθμίσεις, λογαριασμοί, χρεώσεις',
    },
    submit: 'Δημιουργία',
    created: 'Έτοιμος ο λογαριασμός: {{name}}',
    failed: 'Ο λογαριασμός δεν δημιουργήθηκε. Δοκιμάστε ξανά.',
  },
  close: {
    title: 'Κλείσιμο λογαριασμού: {{name}};',
    body: 'Αποσυνδέεται αμέσως και δεν συνδέεται μέχρι να τον ανοίξει διαχειριστής.',
    submit: 'Κλείσιμο',
    done: 'Έκλεισε ο λογαριασμός: {{name}}.',
  },
  reopen: {
    title: 'Να ανοίξει ξανά: {{name}}',
    body: 'Δώστε νέο κωδικό. Ο παλιός δεν ισχύει πια.',
    submit: 'Άνοιγμα ξανά',
    done: 'Άνοιξε ξανά ο λογαριασμός: {{name}}.',
  },
  changeRole: {
    title: '{{name}}: αλλαγή σε {{role}};',
    body: {
      ADMIN: 'Θα αλλάζει τα πάντα, και ρυθμίσεις, λογαριασμούς, χρεώσεις. Συνδέεται ξανά.',
      DISPATCHER: 'Μόνο η μέρα: όχι ρυθμίσεις, λογαριασμοί, χρεώσεις. Συνδέεται ξανά.',
    },
    submit: 'Αλλαγή ρόλου',
    done: '{{name}}: {{role}}.',
  },
  password: {
    title: 'Νέος κωδικός: {{name}}',
    body: 'Αποσυνδέεται παντού και συνδέεται με αυτόν.',
    submit: 'Νέος κωδικός',
    done: 'Ορίστηκε νέος κωδικός: {{name}}.',
  },
  changes: 'Αλλαγές',
  changesFailed: 'Δεν φορτώθηκαν οι αλλαγές.',
  noChanges: 'Καμία αλλαγή ακόμη.',
  change: {
    CREATED: 'Δημιουργία ως {{role}}',
    CLOSED: 'Κλείσιμο',
    REOPENED: 'Άνοιγμα ξανά',
    ROLE_CHANGED: 'Ρόλος: {{before}} → {{after}}',
    PASSWORD_SET: 'Νέος κωδικός',
  },
}
