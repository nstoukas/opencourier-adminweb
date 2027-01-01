import type { Translations } from '../en'

// The built in pay policy names in Greek. A file of their own because the policy editor needs both languages at once,
// and importing a whole language there would load it for every reader (src/utils/payoutPolicyForm.ts, row 442).
export const policyNames: Translations['settings']['policyNames'] = {
  FULL_COMPENSATION: 'Πλήρης αποζημίωση',
  HALF_COMPENSATION: 'Μισή αποζημίωση',
  NO_COMPENSATION: 'Καμία αποζημίωση',
}
