import type { Translations } from '../en'

// Spec 0036's Greek statement and CSV, word for word (not a draft). `charges.statement.*` in the Greek texts, and the
// only words src/modules/charges/greekStatement.ts loads (row 442).
export const chargeStatement: Translations['charges']['statement'] = {
  title: 'Κατάσταση χρεώσεων',
  columns: {
    when: 'Ημερομηνία και ώρα',
    order: 'Παραγγελία',
    reason: 'Αιτία',
    amount: 'Ποσό',
  },
  total: 'Σύνολο',
  notATaxDocument: 'Αυτό δεν είναι φορολογικό παραστατικό.',
  customerPaysDelivery: 'Τα έξοδα αποστολής τα πληρώνει ο πελάτης και δεν εμφανίζονται εδώ.',
  undoneBanner: 'Ακυρώθηκε',
  billedAt: 'Χρέωση {{when}}',
  csv: {
    restaurant: 'Κατάστημα',
    when: 'Ημερομηνία και ώρα',
    order: 'Παραγγελία',
    reason: 'Αιτία',
    minutesLate: 'Λεπτά μετά τη συμφωνημένη ώρα',
    amount: 'Ποσό',
    currency: 'Νόμισμα',
    billed: 'Τιμολογήθηκε',
    bill: 'Χρέωση',
    deliveryId: 'Κωδικός διανομής',
  },
  yes: 'ναι',
  no: 'όχι',
  reason: {
    cancellation: 'Ακύρωση αφού διανομέας είχε αποδεχτεί την παραγγελία',
    waitingSplit: 'Αναμονή όσο η διανομή χώριζε την παραγγελία',
    waitingMinutes_one: 'Αναμονή διανομέα, {{count}} λεπτό μετά την ώρα που είχε συμφωνηθεί',
    waitingMinutes_other: 'Αναμονή διανομέα, {{count}} λεπτά μετά την ώρα που είχε συμφωνηθεί',
    waiting: 'Αναμονή διανομέα μετά την ώρα που είχε συμφωνηθεί',
    removal: 'Απομάκρυνση διανομέα από την παραγγελία: {{labelEl}}',
    splitLeg: 'Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε',
  },
}
