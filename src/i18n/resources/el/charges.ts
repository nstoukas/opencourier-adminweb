// charges: Greek texts, key for key with ../en/charges.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'
import { chargeStatement } from './chargeStatement'

// `: Translations['charges']` makes TypeScript refuse a key missing here or added only here.
export const charges: Translations['charges'] = {
  // "Έξοδα αποστολής", as the statement says, rather than "χρέωση διανομής": on a page called Χρεώσεις
  // that word could read as one of the restaurant's charges.
  deliveryFeeNote: 'Τα έξοδα αποστολής τα πληρώνουν οι πελάτες και δεν εμφανίζονται ποτέ εδώ.',
  title: 'Χρεώσεις',
  loadFailed: 'Δεν φορτώθηκαν οι χρεώσεις.',
  downloadCsv: 'Λήψη CSV',
  previous: 'Προηγούμενος',
  next: 'Επόμενος',
  noChargesIn: 'Καμία χρέωση: {{month}}',
  atMostCharacters: 'Έως {{max}} χαρακτήρες.',
  reason: {
    cancellation: 'Ακύρωση αφού την αποδέχτηκε διανομέας',
    waitingSplit: 'Αναμονή όσο ο συντονισμός χώριζε την παραγγελία',
    waitingMinutes_one: 'Ο διανομέας περίμενε {{count}} λεπτό μετά τη συμφωνημένη ώρα',
    waitingMinutes_other: 'Ο διανομέας περίμενε {{count}} λεπτά μετά τη συμφωνημένη ώρα',
    waiting: 'Ο διανομέας περίμενε μετά τη συμφωνημένη ώρα',
    removal: 'Ο διανομέας αποδεσμεύτηκε από την παραγγελία: {{labelEl}}',
    splitLeg: 'Επιπλέον διανομέας: η παραγγελία δεν χωρούσε στο μέγεθος που δηλώθηκε',
  },
  billedAt: 'Τιμολόγηση {{when}}',
  columns: {
    restaurant: 'Κατάστημα',
    charges: 'Χρεώσεις',
    charged: 'Χρεώθηκαν',
    billed: 'Τιμολογήθηκαν',
    unbilled: 'Προς τιμολόγηση',
    waived: 'Αναιρέθηκαν',
    waivedCount: 'Χρεώσεις που αναιρέθηκαν',
    actions: 'Ενέργειες',
    // The head over a line's bill, or "Not billed".
    billing: 'Τιμολόγηση',
    when: 'Πότε',
    order: 'Παραγγελία',
    reason: 'Αιτία',
    amount: 'Ποσό',
  },
  overview: {
    description:
      'Τι χρεώθηκε κάθε κατάστημα για αργές ακυρώσεις, αναμονές και διανομείς που αποδεσμεύτηκαν από παραγγελίες του. Οι μήνες είναι σε ώρα Ελλάδας.',
    monthNav: 'Μήνας',
    earlierUnbilled_one: '{{count}} χρέωση προς τιμολόγηση σε προηγούμενους μήνες:',
    earlierUnbilled_other: '{{count}} χρεώσεις προς τιμολόγηση σε προηγούμενους μήνες:',
  },
  partnerMonth: {
    // The title while there is no name to show.
    restaurant: 'Κατάστημα',
    // Under each total. `_zero` is what i18next takes for a count of 0.
    lineCount_zero: 'καμία',
    lineCount_one: '{{count}} γραμμή',
    lineCount_other: '{{count}} γραμμές',
    notAMonth: 'Αυτή η διεύθυνση δεν δείχνει μήνα (ΕΕΕΕ-ΜΜ).',
    description: 'Χρεώσεις: {{month}}, ώρα Ελλάδας.',
    markAsBilled: 'Σήμανση ως τιμολογημένες',
    partnerNotFound: 'Το κατάστημα δεν βρέθηκε.',
    totals: 'Σύνολα',
    lines: 'Γραμμές',
    notBilled: 'Δεν τιμολογήθηκε',
    bills: 'Τιμολογήσεις',
    noBills: 'Καμία τιμολόγηση ακόμα: {{month}}.',
    billSummary_one: 'Από {{name}}, {{when}} · {{count}} γραμμή · {{amounts}}',
    billSummary_other: 'Από {{name}}, {{when}} · {{count}} γραμμές · {{amounts}}',
    undoneBy: 'Αναιρέθηκε από {{name}}, {{when}}: {{reason}}',
    undoneByNoReason: 'Αναιρέθηκε από {{name}}, {{when}}',
    statement: 'Κατάσταση',
    statementLabel: 'Κατάσταση για {{bill}}, ανοίγει σε νέα καρτέλα',
    undo: 'Αναίρεση',
    undoLabel: 'Αναίρεση: {{bill}}',
  },
  // Always "αναίρεση χρέωσης", never "αναίρεση" alone: that is what undoing a bill says on the same page.
  waived: {
    by: 'Η χρέωση αναιρέθηκε από {{name}}, {{when}}',
    byWithReason: 'Η χρέωση αναιρέθηκε από {{name}}, {{when}}: {{reason}}',
    legEnded: 'Η χρέωση αναιρέθηκε από την εφαρμογή, {{when}}: δεν έμεινε διανομέας σε αυτό το σκέλος',
    onBill: 'Στην τιμολόγηση {{bill}}',
    onBillOf: 'Στην τιμολόγηση της {{when}}',
    WAIVE: {
      button: 'Αναίρεση χρέωσης',
      buttonLabel: 'Αναίρεση χρέωσης: {{charge}}',
      title: 'Αναίρεση αυτής της χρέωσης;',
      description: 'Το κατάστημα δεν την οφείλει πια. Μένει στο αρχείο, με το όνομά σας και τον λόγο.',
      confirm: 'Αναίρεση χρέωσης',
      done: 'Η χρέωση αναιρέθηκε.',
      failed: 'Η χρέωση δεν αναιρέθηκε. Δοκιμάστε ξανά σε λίγο.',
    },
    PUT_BACK: {
      button: 'Επαναφορά χρέωσης',
      buttonLabel: 'Επαναφορά χρέωσης: {{charge}}',
      title: 'Επαναφορά αυτής της χρέωσης;',
      description: 'Το κατάστημα την οφείλει ξανά, προς τιμολόγηση, στον μήνα που είχε χρεωθεί.',
      confirm: 'Επαναφορά χρέωσης',
      done: 'Η χρέωση επανήλθε.',
      failed: 'Η χρέωση δεν επανήλθε. Δοκιμάστε ξανά σε λίγο.',
    },
  },
  markBilled: {
    total: 'Σύνολο',
    description:
      'Επιλέξτε τις γραμμές που καλύπτει το τιμολόγιό σας. Όσες αποεπιλέξετε μένουν προς τιμολόγηση για αργότερα.',
    noneLeft: 'Δεν έμεινε γραμμή του μήνα προς τιμολόγηση.',
    reference: 'Αριθμός τιμολογίου (προαιρετικό)',
    referenceHint: 'Ο αριθμός του τιμολογίου που στείλατε, για να ταιριάζουν τα δύο.',
    someoneBilled:
      'Δεν τιμολογήθηκε τίποτα: κάποιος άλλος μόλις τιμολόγησε {{names}}. Η λίστα ενημερώθηκε· ελέγξτε την και επιβεβαιώστε ξανά.',
    someoneBilledUnknown:
      'Δεν τιμολογήθηκε τίποτα: κάποιες από αυτές τις γραμμές μόλις τιμολογήθηκαν από άλλον. Η λίστα ενημερώθηκε.',
    someoneWaived:
      'Δεν τιμολογήθηκε τίποτα: κάποιος άλλος μόλις αναίρεσε {{names}}. Η λίστα ενημερώθηκε· ελέγξτε την και επιβεβαιώστε ξανά.',
    someoneWaivedUnknown:
      'Δεν τιμολογήθηκε τίποτα: κάποιες από αυτές τις γραμμές μόλις αναιρέθηκαν από άλλον. Η λίστα ενημερώθηκε.',
    reloadFailed:
      'Δεν τιμολογήθηκε τίποτα: κάποιες γραμμές μόλις άλλαξαν και η νέα λίστα δεν διαβάστηκε. Ανανεώστε τη σελίδα.',
    saveFailed: 'Η τιμολόγηση δεν αποθηκεύτηκε. Δοκιμάστε ξανά σε λίγο.',
    confirm_one: 'Επιβεβαίωση {{count}} γραμμής',
    confirm_other: 'Επιβεβαίωση {{count}} γραμμών',
  },
  undoBill: {
    title: 'Αναίρεση: {{bill}};',
    description_one:
      'Η γραμμή της γίνεται ξανά προς τιμολόγηση. Η τιμολόγηση μένει στο αρχείο ως αναιρεμένη, με τον λόγο σας.',
    description_other:
      'Οι {{count}} γραμμές της γίνονται ξανά προς τιμολόγηση. Η τιμολόγηση μένει στο αρχείο ως αναιρεμένη, με τον λόγο σας.',
    why: 'Λόγος',
    hint: 'Για παράδειγμα: λάθος γραμμές ή ακυρώθηκε το τιμολόγιο.',
    failed: 'Η τιμολόγηση δεν αναιρέθηκε. Δοκιμάστε ξανά σε λίγο.',
    confirm: 'Αναίρεση τιμολόγησης',
  },
  unbilledLine: {
    loadFailed: 'Δεν φορτώθηκαν οι χρεώσεις αυτού του μήνα.',
    none: 'Καμία χρέωση αυτόν τον μήνα',
    noneUnbilled: 'Καμία χρέωση προς τιμολόγηση αυτόν τον μήνα',
    unbilled: 'Προς τιμολόγηση αυτόν τον μήνα: {{amounts}}',
  },
  statementPage: {
    print: 'Εκτύπωση',
    notFound: 'Η τιμολόγηση δεν βρέθηκε.',
    loadFailed: 'Δεν φορτώθηκε η κατάσταση.',
  },
  // Spec 0036's Greek. In its own file: the statement and the CSV read it whatever the reader's language.
  statement: chargeStatement,
}
