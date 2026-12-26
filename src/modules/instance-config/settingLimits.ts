import type { TFunction } from 'i18next'
import type { SettingKey } from './settingsDiff'

/**
 * Row 252: the limits of every number setting, so the settings page refuses a value outside them before
 * saving, in the reader's language, instead of sending it and showing the backend's refusal.
 *
 * A hand copy of the backend's `NUMERIC_SETTING_RULES` (opencourier-backend
 * `src/domains/config/instance-config.domain.service.ts`), with each min and max taken from the constant
 * named beside it in the backend's `src/constants.ts`. The backend checks the same and has the last word;
 * when a limit changes there, change it here too.
 */
export type SettingLimit = {
  // 0 is refused, and the words for why are `settings.limits.zeroWhy.<key>` (the backend's `whyZeroIsRefused`).
  zeroRefused?: boolean
  // A whole number of cents (the backend's `mustBeWholeCents`).
  wholeCents?: boolean
  // A whole number that is not money (the backend's `mustBeInteger`).
  wholeNumber?: boolean
  // Inclusive limits.
  min?: number
  max?: number
  // 0 is valid and switches something off, skipping min and max; the words for what are
  // `settings.limits.off.<key>` (the backend's `zeroSwitchesOff`).
  zeroSwitchesOff?: boolean
}

// `Partial<Record<SettingKey, SettingLimit>>` = an object whose keys may be any setting's name (a typo
// fails typecheck) and whose values are limits; Partial because text and choice settings have none.
// Every setting here is never negative, as in the backend.
export const SETTING_LIMITS: Partial<Record<SettingKey, SettingLimit>> = {
  feePercentageAmount: {},
  feePercentageCeiling: { wholeNumber: true, min: 0, max: 100 }, // FEE_PERCENTAGE_CEILING_MIN, _MAX
  quoteRatePerDistanceUnit: {}, // fractions allowed (87.5 cents per km), as in the backend
  quoteBaseFee: { wholeCents: true },
  defaultCourierPayRate: {},
  maxDriftDistance: {},
  maxAssignmentDistance: { zeroRefused: true },
  quoteExpirationMinutes: { zeroRefused: true },
  defaultMaxWorkingHours: { zeroRefused: true },
  offerExpirySeconds: { zeroRefused: true, wholeNumber: true, min: 20, max: 300 }, // OFFER_EXPIRY_SECONDS_*
  waitPayFreeMinutes: { wholeNumber: true, min: 0, max: 60 }, // WAIT_PAY_FREE_MINUTES_*
  shiftBreakMinutes: { wholeNumber: true, min: 0, max: 240 }, // SHIFT_BREAK_MINUTES_*
  waitPayCentsPerMinute: { wholeNumber: true, min: 0, max: 200 }, // WAIT_PAY_CENTS_PER_MINUTE_*
  waitLimitMinutes: { zeroRefused: true, wholeNumber: true, min: 1, max: 60 }, // WAIT_LIMIT_MINUTES_*
  splitAnswerMinutes: { zeroRefused: true, wholeNumber: true, min: 1, max: 60 }, // SPLIT_ANSWER_MINUTES_*
  returnTripPayPercent: { wholeNumber: true, min: 0, max: 100 }, // RETURN_TRIP_PAY_PERCENT_*
  weatherSupplementPercent: { wholeNumber: true, min: 0, max: 50 }, // WEATHER_SUPPLEMENT_PERCENT_*
  boxUnitsSmall: { zeroRefused: true, wholeNumber: true, min: 1, max: 100 }, // BOX_UNITS_*
  boxUnitsMedium: { zeroRefused: true, wholeNumber: true, min: 1, max: 100 }, // BOX_UNITS_*
  boxUnitsLarge: { zeroRefused: true, wholeNumber: true, min: 1, max: 100 }, // BOX_UNITS_*
  fairnessWeightRoadTime: { wholeNumber: true, min: 0, max: 100 }, // FAIRNESS_WEIGHT_*
  fairnessWeightEarnings: { wholeNumber: true, min: 0, max: 100 }, // FAIRNESS_WEIGHT_*
  fairnessWeightWaiting: { wholeNumber: true, min: 0, max: 100 }, // FAIRNESS_WEIGHT_*
  fairnessWeightShift: { wholeNumber: true, min: 0, max: 100 }, // FAIRNESS_WEIGHT_*
  fairnessCandidateLimit: { zeroRefused: true, wholeNumber: true, min: 1, max: 50 }, // FAIRNESS_CANDIDATE_LIMIT_*
  fairnessMinOnlineMinutes: { wholeNumber: true, min: 0, max: 240 }, // FAIRNESS_MIN_ONLINE_MINUTES_*
  offerLeadMinutes: { wholeNumber: true, min: 0, max: 30 }, // OFFER_LEAD_MINUTES_*
  offerTimingCandidates: { zeroRefused: true, wholeNumber: true, min: 1, max: 20 }, // OFFER_TIMING_CANDIDATES_*
  noCourierRetrySeconds: { zeroRefused: true, wholeNumber: true, min: 10, max: 300 }, // NO_COURIER_RETRY_SECONDS_*
  savedCustomerRetentionMonths: { zeroRefused: true, wholeNumber: true, min: 1, max: 36 }, // SAVED_CUSTOMER_RETENTION_MONTHS_*
  chatRetentionDays: { zeroRefused: true, wholeNumber: true, min: 7, max: 365 }, // CHAT_RETENTION_DAYS_*
  twoOrderDelayLimitMinutes: { wholeNumber: true, min: 0, max: 30 }, // TWO_ORDER_DELAY_LIMIT_MINUTES_*
  addressNoteRetentionDays: { zeroRefused: true, wholeNumber: true, min: 30, max: 730 }, // ADDRESS_NOTE_RETENTION_DAYS_*
  reviewAnswerDays: { zeroRefused: true, wholeNumber: true, min: 1, max: 14 }, // REVIEW_ANSWER_DAYS_*
  reviewCorrectionMaxCents: { zeroRefused: true, wholeNumber: true, min: 1, max: 100000 }, // REVIEW_CORRECTION_MAX_CENTS_*
  restaurantHistoryDays: { zeroRefused: true, wholeNumber: true, min: 1, max: 365 }, // RESTAURANT_HISTORY_DAYS_*
  sosLocationRetentionDays: { zeroRefused: true, wholeNumber: true, min: 1, max: 365 }, // SOS_LOCATION_RETENTION_DAYS_*
  customerDetailsRetentionMonths: { zeroRefused: true, wholeNumber: true, min: 3, max: 36 }, // CUSTOMER_DETAILS_RETENTION_MONTHS_*
  unusedQuoteRetentionDays: { zeroRefused: true, wholeNumber: true, min: 1, max: 30 }, // UNUSED_QUOTE_RETENTION_DAYS_*
  caseTextRetentionMonths: { zeroRefused: true, wholeNumber: true, min: 6, max: 60 }, // CASE_TEXT_RETENTION_MONTHS_*
  offerComparisonRetentionMonths: { zeroRefused: true, wholeNumber: true, min: 6, max: 60 }, // OFFER_COMPARISON_RETENTION_MONTHS_*
  recordsRetentionYears: { zeroRefused: true, wholeNumber: true, min: 1, max: 10 }, // RECORDS_RETENTION_YEARS_*
  livePositionRetentionMinutes: { zeroRefused: true, wholeNumber: true, min: 60, max: 1440 }, // LIVE_POSITION_RETENTION_MINUTES_*
  handBackSeconds: { wholeNumber: true, min: 0, max: 300 }, // HAND_BACK_SECONDS_*
  offerSkipMinutes: { zeroRefused: true, wholeNumber: true, min: 1, max: 60 }, // OFFER_SKIP_MINUTES_*
  stackPairBlockMinutes: { wholeNumber: true, min: 0, max: 60 }, // STACK_PAIR_BLOCK_MINUTES_*
  arrivalRadiusMetres: { wholeNumber: true, min: 20, max: 300, zeroSwitchesOff: true }, // ARRIVAL_RADIUS_METRES_*
  positionMaxAgeMinutes: { wholeNumber: true, min: 5, max: 60, zeroSwitchesOff: true }, // POSITION_MAX_AGE_MINUTES_*
  offerStuckMinutes: { wholeNumber: true, min: 1, max: 1440, zeroSwitchesOff: true }, // OFFER_STUCK_MINUTES_*
  shiftDropNoticeHours: { wholeNumber: true, min: 0, max: 168 }, // SHIFT_DROP_NOTICE_HOURS_*
}

// The lowest and highest value a number box lets its arrows reach. A setting whose 0 switches something
// off starts at 0, since 0 is a valid value there. A setting that refuses 0 and has no lower limit
// (maxAssignmentDistance, quoteExpirationMinutes, defaultMaxWorkingHours) starts at 1, the lowest value its
// arrows (steps of 1) can reach that it accepts; a fraction above 0 can still be typed (row 252 review).
export function boxBounds(key: string): { min: number; max?: number } {
  const limit = SETTING_LIMITS[key as SettingKey]
  if (!limit) return { min: 0 }
  if (limit.zeroSwitchesOff) return { min: 0, max: limit.max }
  return { min: limit.min ?? (limit.zeroRefused ? 1 : 0), max: limit.max }
}

// Why a typed value is outside its setting's limits, in the reader's language, else null. The checks run
// in the backend's order, on the number Save would send (`Number` of the trimmed text), so the page
// refuses exactly what the backend would. An empty box is left to the "is empty" check.
export function limitProblem(t: TFunction, key: SettingKey, label: string, text: string): string | null {
  const limit = SETTING_LIMITS[key]
  const trimmed = text.trim()
  if (!limit || trimmed === '') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value)) return t('settings.limits.notNumber', { label })
  if (value < 0) return t('settings.limits.negative', { label })
  if (limit.wholeCents && !Number.isInteger(value)) return t('settings.limits.wholeCents', { label })
  if (limit.wholeNumber && !Number.isInteger(value)) return t('settings.limits.wholeNumber', { label })
  if (value === 0 && limit.zeroRefused) {
    return t('settings.limits.zeroRefused', { label, why: t(`settings.limits.zeroWhy.${key}`) })
  }
  // 0 is this setting's off switch: the range is for the "on" values only.
  if (value === 0 && limit.zeroSwitchesOff) return null
  if (limit.min !== undefined && value < limit.min) {
    if (limit.zeroSwitchesOff) {
      return t('settings.limits.minOrOff', { label, min: limit.min, off: t(`settings.limits.off.${key}`) })
    }
    return t('settings.limits.min', { label, min: limit.min })
  }
  if (limit.max !== undefined && value > limit.max) return t('settings.limits.max', { label, max: limit.max })
  return null
}

// A setting's range in words, for a box whose help text does not already say it.
export function rangeText(t: TFunction, key: SettingKey): string {
  const limit = SETTING_LIMITS[key] ?? {}
  if (limit.min !== undefined && limit.max !== undefined) {
    if (limit.zeroSwitchesOff) {
      return t('settings.limits.rangeOrOff', { min: limit.min, max: limit.max, off: t(`settings.limits.off.${key}`) })
    }
    return t('settings.limits.range', { min: limit.min, max: limit.max })
  }
  return limit.zeroRefused ? t('settings.limits.aboveZero') : t('settings.limits.zeroOrMore')
}
