import { chargeStatement } from '@/i18n/resources/el/chargeStatement'
import { startI18n } from '@/i18n/startI18n'

// The restaurant's statement and the CSV are Greek documents whatever the reader's language (spec 0054, cross check
// 11). An English reader's page has no Greek texts loaded (row 442), so these words come from a small translator of
// their own, which knows `charges.statement.*` and nothing else.
export const tGreek = startI18n('el', { el: { translation: { charges: { statement: chargeStatement } } } }).t
