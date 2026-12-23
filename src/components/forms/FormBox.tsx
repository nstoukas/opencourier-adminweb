import React from 'react'
import { Input, Label } from '@/admin-web-components'
import { cn } from '@/ui-shared-utils'

// `Omit<…>`: every prop of the Input, less the two this box gives in its own way.
type Props = Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value'> & {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  // What is wrong with it, said under the box in place of the hint.
  problem?: string | null
  hint?: string
}

// One box of a form with its name over it and, under it, what is wrong or a hint (specs 0104 and 0105).
export function FormBox({ id, label, value, onChange, problem, hint, className, ...input }: Props) {
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : hint ? `${id}-hint` : undefined}
        className={cn('max-md:min-h-12', className)}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      {problem ? (
        <p id={`${id}-problem`} className="text-sm text-destructive">
          {problem}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
