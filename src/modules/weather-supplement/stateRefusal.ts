import type { ServerError } from '@/i18n/serverText'
import { keyMessage, type ShownMessage } from '@/i18n/shownMessage'

// The refusals that mean the panel was showing an old state: another admin was first, or the percentage was set to 0.
const STATE_CODES = [
  'WEATHER_SUPPLEMENT_ALREADY_ON',
  'WEATHER_SUPPLEMENT_ALREADY_OFF',
  'WEATHER_SUPPLEMENT_NOT_FOUND',
  'WEATHER_SUPPLEMENT_PERCENT_NOT_SET',
]

// Such a refusal as a message the panel shows beside the new state, or null for any other failure (a wrong end time, no
// connection), which stays where the admin is typing.
export function stateRefusal(error: unknown): ShownMessage | null {
  if (typeof error !== 'object' || error === null) return null
  const { code } = error as ServerError
  return typeof code === 'string' && STATE_CODES.includes(code) ? keyMessage(`server.error.${code}`) : null
}
