import { useTranslation } from 'react-i18next'
import { useRetentionRuns } from './useRetentionRuns'

// Spec 0078 (AC-12): the sidebar's mark beside Privacy when an erasing job has had no success for 48 hours. The "!"
// and the label say it, not the colour alone.
export function PrivacyBadge() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { data, isError } = useRetentionRuns()
  const warning = data?.warning === true

  // An answer that never came is not "all well": say the jobs could not be checked.
  const notChecked = !data && isError
  if (!warning && !notChecked) return null
  const label = t(warning ? 'privacy.badge.warning' : 'privacy.badge.notChecked')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`ml-auto rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none ${
        warning ? 'bg-warning text-warning-foreground' : 'bg-secondary text-secondary-foreground'
      }`}
    >
      {warning ? '!' : '?'}
    </span>
  )
}
