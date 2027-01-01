// Spec 0074: SURGE (1.5x at night, set by the clock) was removed from the backend, because binding
// value 5 forbids a price that moves on its own. This copy follows the backend's two values.
export enum EnumQuoteCalculationType {
  BY_DISTANCE = 'BY_DISTANCE',
  CUSTOM = 'CUSTOM',
}
