// privacy: Greek texts, key for key with ../en/privacy.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['privacy']` makes TypeScript refuse a key missing here or added only here.
export const privacy: Translations['privacy'] = {
  title: 'Απόρρητο',
  description: 'Τι διαγράφεται αυτόματα, και αν οι διαγραφές γίνονται όντως.',
  jobs: {
    title: 'Αυτόματη διαγραφή',
    periodsLink: 'Αλλαγή διαστημάτων',
    loadFailed: 'Οι εργασίες διαγραφής δεν φορτώθηκαν. Δοκιμάστε ξανά σε λίγο.',
    notRefreshed: 'Η ανανέωση απέτυχε. Όσα βλέπετε παρακάτω μπορεί να είναι παλιά.',
    what: 'Τι διαγράφεται',
    lastSuccess: 'Τελευταία επιτυχία',
    erased: 'Διαγράφηκαν τότε',
    status: 'Κατάσταση',
    name: {
      'customer-details-retention': 'Στοιχεία πελάτη σε παλιές παραγγελίες',
      'saved-customer-retention': 'Αποθηκευμένοι πελάτες χωρίς νέα παραγγελία',
      'address-note-retention': 'Σημειώσεις διευθύνσεων χωρίς θετική ψήφο',
      'sos-location-retention': 'Θέσεις από SOS',
      'chat-retention': 'Μηνύματα',
      'unused-quote-retention': 'Τιμές χωρίς παραγγελία και διευθύνσεις χωρίς χρήση',
      'case-text-retention': 'Κείμενα και φωτογραφίες κλειστών υποθέσεων και παλιές σημειώσεις παραγγελιών',
      'offer-comparison-retention': 'Οι άλλοι διανομείς που συγκρίθηκαν για μια πρόταση',
      'old-records-retention': 'Παλιά αρχεία εργασίας',
      'former-people-retention': 'Ονόματα διανομέων και καταστημάτων που έφυγαν πριν από χρόνια',
      'live-position-retention': 'Θέση διανομέα που το κινητό του σταμάτησε να στέλνει',
    },
    never: 'Ποτέ',
    onTime: 'Στην ώρα της',
    firstRun: 'Περιμένει την πρώτη εκτέλεση',
    late: 'Καμία επιτυχία εδώ και 48 ώρες',
    alertTitle_one: 'Μια εργασία διαγραφής έχει σταματήσει',
    alertTitle_other: '{{count}} εργασίες διαγραφής έχουν σταματήσει',
    alertBody:
      'Καμία επιτυχία εδώ και 48 ώρες: {{jobs}}. Αυτά τα δεδομένα μένουν περισσότερο από όσο πρέπει. Ενημερώστε όποιον φροντίζει τον διακομιστή.',
  },
  waiting: {
    title: 'Περιμένουν να κλείσει μια υπόθεση',
    none: 'Καμία παραγγελία δεν περιμένει.',
    count_one:
      '{{count}} παραγγελία κρατά τα στοιχεία του πελάτη μέχρι να κλείσει η ανοιχτή υπόθεσή της. Τελείωσε στις {{date}}.',
    count_other:
      '{{count}} παραγγελίες κρατούν τα στοιχεία του πελάτη μέχρι να κλείσουν οι ανοιχτές υποθέσεις τους. Η παλαιότερη τελείωσε στις {{date}}.',
  },
  badge: {
    warning: 'Μια εργασία διαγραφής δεν έχει πετύχει εδώ και 48 ώρες',
    notChecked: 'Δεν ελέγχθηκαν οι εργασίες διαγραφής',
  },
}
