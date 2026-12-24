// dispatchStop: Greek texts, key for key with ../en/dispatchStop.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['dispatchStop']` makes TypeScript refuse a key missing here or added only here.
export const dispatchStop: Translations['dispatchStop'] = {
  reason: {
    HEAT: 'Καύσωνας',
    STORM: 'Καταιγίδα',
    OTHER: 'Άλλο',
  },
  // Row 263: η αιτία με τα γραπτά λόγια του διαχειριστή μετά.
  reasonWithText: '{{reason}}: {{text}}',
  unavailable: 'Δεν γίνεται τώρα, οι διανομές έχουν σταματήσει.',
  outcome: {
    cancelled: 'Ακυρώθηκε {{time}}',
    cancelledBy: 'Ακυρώθηκε {{time}} από {{user}}',
    restarted: 'Ξεκίνησε ξανά {{time}}',
    restartedBy: 'Ξεκίνησε ξανά {{time}} από {{user}}',
    endedAsPlanned: 'Έληξε όπως είχε οριστεί',
    on: 'Σε ισχύ',
    scheduled: 'Προγραμματισμένη',
  },
  // Spec 0101: the line on Deliveries while dispatch is stopped.
  line: {
    open: 'Άνοιγμα συντονισμού',
  },
  panel: {
    label: 'Παύση διανομών',
    loading: 'Φόρτωση συντονισμού…',
    loadFailed: 'Δεν φορτώθηκε αν οι διανομές είναι σε παύση.',
    stoppedUntil: 'Οι διανομές είναι σε παύση έως {{time}} ({{reason}}).',
    stoppedUntilRestart: 'Οι διανομές είναι σε παύση μέχρι να τις ξεκινήσετε ξανά ({{reason}}).',
    on: 'Οι διανομές λειτουργούν.',
    scheduled: 'Προγραμματισμένη: {{start}} ({{reason}}).',
    scheduledTo: 'Προγραμματισμένη: {{start}} έως {{end}} ({{reason}}).',
    cancel: 'Ακύρωση',
    cancelStop: 'Ακύρωση παύσης: {{time}}',
    // Row 402: Cancel asks first.
    cancelTitle: 'Ακύρωση της προγραμματισμένης παύσης;',
    keepStop: 'Να μείνει',
    cancelConfirm: 'Ακύρωση παύσης',
    restartNow: 'Επανέναρξη τώρα',
    stopNow: 'Παύση τώρα',
    schedule: 'Προγραμματισμός παύσης',
    history: 'Ιστορικό',
    restarted: 'Οι διανομές λειτουργούν ξανά.',
    cancelled: 'Η προγραμματισμένη παύση ακυρώθηκε.',
    actionFailed: 'Αυτό δεν έγινε. Δοκιμάστε ξανά.',
    restartTitle: 'Επανέναρξη διανομών;',
    restartDescription:
      'Οι διανομείς παίρνουν ξανά προτάσεις και τα καταστήματα μπορούν να ζητούν διανομή. Κάθε παραγγελία που περιμένει τώρα προτείνεται αμέσως σε διανομείς.',
    keepStopped: 'Να μείνει σε παύση',
    historyTitle: 'Παύσεις διανομών',
    noStops: 'Καμία παύση ακόμη.',
    columnReason: 'Αιτία',
    columnFrom: 'Από',
    columnTo: 'Έως (όπως ορίστηκε)',
    columnBy: 'Από ποιον',
    columnOutcome: 'Έκβαση',
    untilRestarted: 'Μέχρι την επανέναρξη',
  },
  dialog: {
    titleNow: 'Παύση διανομών τώρα',
    titleSchedule: 'Προγραμματισμός παύσης',
    description:
      'Όσο ισχύει, κανένας διανομέας δεν παίρνει πρόταση και κανένα κατάστημα δεν μπορεί να ζητήσει διανομή. Όσες παραγγελίες έχουν παραληφθεί ολοκληρώνονται. Οι ώρες είναι ώρα Ελλάδας.',
    previewFailed: 'Δεν μετρήθηκαν οι ανοιχτές προτάσεις και παραγγελίες· η παύση λειτουργεί κανονικά.',
    preview:
      'Τερματίζει {{offers}} και επιστρέφει σε αναμονή {{deliveries}} που δεν έχουν παραληφθεί. Οι διανομείς που χάνουν παραγγελία πληρώνονται σύμφωνα με τη ρύθμιση ανάθεσης σε άλλον του συνεταιρισμού.',
    offers_one: '{{count}} ανοιχτή πρόταση',
    offers_other: '{{count}} ανοιχτές προτάσεις',
    deliveries_one: '{{count}} παραγγελία',
    deliveries_other: '{{count}} παραγγελίες',
    counting: 'Μέτρηση ανοιχτών προτάσεων και παραγγελιών που δεν έχουν παραληφθεί…',
    reason: 'Αιτία',
    // Row 263: η γραπτή αιτία.
    reasonText: 'Με δικά σας λόγια (προαιρετικό)',
    reasonTextHint: 'Οι διανομείς και τα καταστήματα το βλέπουν μαζί με την παύση. Έως 140 χαρακτήρες.',
    startsOn: 'Ημερομηνία έναρξης',
    at: 'Ώρα',
    hasEnd: 'Ορισμός ώρας λήξης (αλλιώς μέχρι την επανέναρξη)',
    endsOn: 'Ημερομηνία λήξης',
    saveFailed: 'Η παύση δεν αποθηκεύτηκε. Δοκιμάστε ξανά.',
    stopped: 'Οι διανομές είναι σε παύση.',
    scheduled: 'Η παύση προγραμματίστηκε.',
    submitNow: 'Παύση διανομών',
    submitSchedule: 'Προγραμματισμός',
  },
}
