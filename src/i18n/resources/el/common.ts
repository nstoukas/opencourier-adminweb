// Words used on more than one screen, in Greek (spec 0054, row 47); key for key with ../en/common.ts.
import type { Translations } from '../en'

export const common: Translations['common'] = {
  appName: 'OpenCourier Διαχείριση',
  loading: 'Φόρτωση…',
  notLoadedYet: 'Δεν φορτώθηκε ακόμη',
  saving: 'Αποθήκευση…',
  save: 'Αποθήκευση',
  saveChanges: 'Αποθήκευση αλλαγών',
  cancel: 'Άκυρο',
  close: 'Κλείσιμο',
  open: 'Άνοιγμα',
  edit: 'Επεξεργασία',
  delete: 'Διαγραφή',
  remove: 'Αφαίρεση',
  back: 'Πίσω',
  confirm: 'Επιβεβαίωση',
  // After a link's own words, for a screen reader.
  newTab: 'ανοίγει σε νέα καρτέλα',
  tryAgain: 'Δοκιμάστε ξανά',
  retry: 'Ξανά',
  search: 'Αναζήτηση',
  yes: 'Ναι',
  no: 'Όχι',
  optional: '(προαιρετικό)',
  dash: '—',
  textErased: '(το κείμενο διαγράφηκε)',
  reason: {
    label: 'Λόγος (υποχρεωτικός)',
    hint: 'Έως {{max}} χαρακτήρες. Χωρίς στοιχεία πελάτη.',
    required: 'Γράψτε τον λόγο.',
  },
  minutes_one: '{{count}} λεπτό',
  minutes_other: '{{count}} λεπτά',
  hoursMinutes: '{{hours}} ώρ. {{minutes}} λεπ.',
  daysHours: '{{days}} ημ. {{hours}} ώρ.',
  atTime: 'στις {{time}}',
  atOneOClock: 'στη {{time}}',
  recordedInEnglish: 'καταγράφηκε στα αγγλικά',
}

export const language: Translations['language'] = {
  label: 'Γλώσσα',
  saveFailed: 'Η γλώσσα άλλαξε εδώ, αλλά ο διακομιστής δεν μπόρεσε να την αποθηκεύσει. Θα ξαναδοκιμάσει την επόμενη φορά.',
}
