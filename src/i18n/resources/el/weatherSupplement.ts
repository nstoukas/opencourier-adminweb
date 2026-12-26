// weatherSupplement: Greek texts, key for key with ../en/weatherSupplement.ts. Drafted by Claude; a Greek speaking member
// checks them before go live (docs/translations/greek-review.md at the workspace root).
import type { Translations } from '../en'

// `: Translations['weatherSupplement']` makes TypeScript refuse a key missing here or added only here.
export const weatherSupplement: Translations['weatherSupplement'] = {
  name: 'Προσαύξηση κακοκαιρίας',
  on: 'Προσαύξηση κακοκαιρίας: ισχύει ({{weather}}), +{{percent}}%',
  onOther: 'Προσαύξηση κακοκαιρίας: ισχύει, +{{percent}}%',
  withEnd: '{{sentence}}, έως {{time}}',
  off: 'Η προσαύξηση κακοκαιρίας δεν ισχύει ({{percent}}%)',
  nextTime: '{{percent}}% από την επόμενη φορά',
  setPercent: 'Ορίστε πρώτα το ποσοστό',
  loadFailed: 'Δεν φορτώθηκε αν ισχύει η προσαύξηση κακοκαιρίας.',
  switchOn: 'Ενεργοποίηση',
  changeEnd: 'Αλλαγή ώρας λήξης',
  switchOff: 'Απενεργοποίηση',
  switchedOff: 'Η προσαύξηση κακοκαιρίας σταμάτησε.',
  saveFailed: 'Αυτό δεν έγινε. Δοκιμάστε ξανά.',
  weather: {
    RAIN: 'Βροχή',
    WIND: 'Άνεμος',
    COLD_SNOW: 'Κρύο ή χιόνι',
    HEAT: 'Ζέστη',
    OTHER: 'Άλλο',
  },
  dialog: {
    titleOn: 'Ενεργοποίηση προσαύξησης κακοκαιρίας',
    descriptionOn:
      'Κάθε παραγγελία που τιμολογείται από τώρα δίνει στον διανομέα {{percent}}% παραπάνω, και το πληρώνει ο πελάτης. Αν η οδήγηση δεν είναι ασφαλής, κάντε παύση διανομών. Οι ώρες είναι ώρα Ελλάδας.',
    descriptionEnd:
      'Αυτή την ώρα η προσαύξηση λήγει μόνη της. Όσες παραγγελίες έχουν ήδη τιμή την κρατούν. Οι ώρες είναι ώρα Ελλάδας.',
    weather: 'Καιρός',
    hasEnd: 'Ορισμός ώρας λήξης (αλλιώς μέχρι να την απενεργοποιήσετε)',
    endsOn: 'Ημερομηνία λήξης',
    at: 'Ώρα',
    farEnd: 'Απέχει πάνω από μία ημέρα: {{time}}. Είστε σίγουροι;',
    farEndYes: 'Ναι, σίγουρα',
    save: 'Αποθήκευση',
    switchedOn: 'Η προσαύξηση κακοκαιρίας ισχύει.',
    endChanged: 'Η ώρα λήξης αποθηκεύτηκε.',
  },
  periods: {
    title: 'Περίοδοι κακοκαιρίας',
    none: 'Καμία περίοδος ακόμη.',
    loadFailed: 'Δεν φορτώθηκαν οι περίοδοι κακοκαιρίας.',
    columnFrom: 'Από',
    columnBy: 'Ενεργοποίηση από',
    columnWeather: 'Καιρός',
    columnPercent: 'Προσαύξηση',
    columnEnd: 'Λήξη',
    onNow: 'Ισχύει τώρα',
    switchedOffBy: '{{time}}, απενεργοποίηση από {{user}}',
    endedBySelf: '{{time}}, στην ώρα λήξης',
    noEnd: 'χωρίς ώρα λήξης',
    endChange: '{{time}}, αλλαγή ώρας λήξης από {{user}}: {{from}} → {{to}}',
  },
}
