// layout: Greek texts, key for key with ../en/layout.ts. Drafted by Claude; a Greek speaking member checks
// them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['layout']` makes TypeScript refuse a key missing here or added only here.
export const layout: Translations['layout'] = {
  skipToContent: 'Μετάβαση στο περιεχόμενο',
  mainNav: 'Κύριο μενού',
  signOut: 'Αποσύνδεση',
  goToPage: {
    title: 'Μετάβαση σε σελίδα',
    none: 'Καμία σελίδα δεν ταιριάζει',
  },
  // Row 391: η σελίδα του Next για λάθος σύνδεσμο.
  notFound: {
    title: 'Δεν υπάρχει τέτοια σελίδα',
    line: 'Ο σύνδεσμος ίσως είναι παλιός ή λάθος.',
  },
  // Row 268: το όνομα του διαχειριστή στα αρχεία, από την πλαϊνή στήλη.
  displayName: {
    edit: 'Το όνομά σας στα αρχεία',
    title: 'Το όνομά σας στα αρχεία',
    body: 'Φαίνεται στο ιστορικό αντί για τη σύνδεσή σας ({{login}}). Αφήστε κενό για να φαίνεται η σύνδεση.',
    label: 'Όνομα',
    cancel: 'Ακύρωση',
    save: 'Αποθήκευση',
    saving: 'Αποθήκευση…',
    saved: 'Το όνομα αποθηκεύτηκε',
    cleared: 'Το όνομα σβήστηκε, φαίνεται η σύνδεσή σας',
    failed: 'Το όνομα δεν αποθηκεύτηκε. Δοκιμάστε ξανά.',
  },
  password: {
    title: 'Αλλαγή κωδικού',
    body: 'Μένετε σε σύνδεση εδώ και αποσυνδέεστε παντού αλλού.',
    current: 'Τωρινός κωδικός',
    submit: 'Αλλαγή κωδικού',
    saved: 'Ο κωδικός άλλαξε',
    failed: 'Ο κωδικός δεν άλλαξε. Δοκιμάστε ξανά.',
  },
  navGroup: {
    runTheDay: 'Η μέρα',
    people: 'Άνθρωποι',
    coop: 'Συνεταιρισμός',
  },
  nav: {
    dispatch: 'Συντονισμός',
    deliveries: 'Παραγγελίες',
    messages: 'Μηνύματα',
    sos: 'SOS',
    productReports: 'Αναφορές προϊόντων',
    splitRequests: 'Αιτήματα διαχωρισμού',
    couriers: 'Διανομείς',
    restaurants: 'Καταστήματα',
    settings: 'Ρυθμίσεις',
    logins: 'Λογαριασμοί',
    shiftSlots: 'Βάρδιες',
    charges: 'Χρεώσεις',
    reviews: 'Επανεξετάσεις',
    complaints: 'Παράπονα',
    addressNotes: 'Σημειώσεις διευθύνσεων',
    timeWorked: 'Χρόνος εργασίας',
    history: 'Ιστορικό ενεργειών',
    privacy: 'Απόρρητο',
    dataRequests: 'Αιτήματα δεδομένων',
  },
}
