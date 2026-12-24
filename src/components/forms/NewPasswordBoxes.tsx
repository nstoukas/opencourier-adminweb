import React from 'react'
import { useTranslation } from 'react-i18next'
import { PASSWORD_MAX, PASSWORD_MIN, passwordProblem } from '@/modules/couriers/courierAccountRules'
import { FormBox } from './FormBox'

type PasswordPair = { password: string; again: string }
export const EMPTY_PAIR: PasswordPair = { password: '', again: '' }

// Which of the two boxes is wrong, or null. The first one that is, so the keyboard goes there.
export function wrongBox({ password, again }: PasswordPair): keyof PasswordPair | null {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return 'password'
  return password === again ? null : 'again'
}

type Props = {
  // The start of the two boxes' ids: `${id}-password` and `${id}-again`.
  id: string
  pair: PasswordPair
  onChange: (pair: PasswordPair) => void
  // True once the form was sent with something wrong: only then do the boxes say what.
  checked: boolean
  readOnly?: boolean
}

// A new password, typed twice, by the rule of every login here (spec 0108): 8 to 72 characters.
export function NewPasswordBoxes({ id, pair, onChange, checked, readOnly }: Props) {
  const { t } = useTranslation()
  const box = { type: 'password', autoComplete: 'new-password', readOnly }
  const needed = t('couriers.add.needed')
  return (
    <>
      <FormBox
        {...box}
        id={`${id}-password`}
        label={t('couriers.rotate.newPassword')}
        value={pair.password}
        hint={t('couriers.password.placeholder', { min: PASSWORD_MIN, max: PASSWORD_MAX })}
        problem={checked ? (pair.password === '' ? needed : passwordProblem(pair.password, '', t)) : null}
        onChange={(password) => onChange({ ...pair, password })}
      />
      <FormBox
        {...box}
        id={`${id}-again`}
        label={t('couriers.rotate.newPasswordAgain')}
        value={pair.again}
        problem={
          !checked
            ? null
            : pair.again === ''
              ? needed
              : pair.again === pair.password
                ? null
                : t('couriers.password.mismatch')
        }
        onChange={(again) => onChange({ ...pair, again })}
      />
    </>
  )
}
