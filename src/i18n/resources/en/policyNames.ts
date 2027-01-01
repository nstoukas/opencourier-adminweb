// The built in pay policy names in English. A file of their own because the policy editor needs both languages at once,
// and importing a whole language there would load it for every reader (src/utils/payoutPolicyForm.ts, row 442).
export const policyNames = {
  FULL_COMPENSATION: 'Full compensation',
  HALF_COMPENSATION: 'Half compensation',
  NO_COMPENSATION: 'No compensation',
}
