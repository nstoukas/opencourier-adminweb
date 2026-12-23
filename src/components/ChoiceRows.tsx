import React from 'react'
import { RadioGroup, RadioGroupItem } from '@/admin-web-components'

type Props<Value extends string> = {
  // The start of every id here: the rows are `${id}-${value}`.
  id: string
  label: string
  options: { value: Value; label: string }[]
  // '' while nothing is chosen.
  value: Value | ''
  onChange: (value: Value) => void
  // What is wrong with the choice, said under it.
  problem?: string | null
  disabled?: boolean
}

// Spec 0104 (AC-21): one choice out of a few, as rows in one frame. The whole row is pressed, 48 px high.
// `<Value extends string>`: the caller's own set of choices, so onChange gives back exactly one of them.
export function ChoiceRows<Value extends string>({
  id,
  label,
  options,
  value,
  onChange,
  problem,
  disabled,
}: Props<Value>) {
  return (
    <div className="space-y-2">
      <p id={`${id}-label`} className="text-sm font-medium">
        {label}
      </p>
      <RadioGroup
        aria-labelledby={`${id}-label`}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        value={value}
        onValueChange={(next) => onChange(next as Value)}
        disabled={disabled}
        className={`gap-0 divide-y rounded-md border ${problem ? 'border-destructive' : 'border-input'}`}
      >
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className="flex min-h-12 cursor-pointer items-center gap-3 px-3 text-sm"
          >
            <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
            <span>{option.label}</span>
          </label>
        ))}
      </RadioGroup>
      {problem ? (
        <p id={`${id}-problem`} className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  )
}
