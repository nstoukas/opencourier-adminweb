import * as React from 'react'

import { cn } from '../../../ui-shared-utils'

/**
 * shadcn's NativeSelect: the browser's own <select>, styled like the design system's Input
 * (36px tall, the field edge, the common ring on focus). The redesign uses it for short option
 * lists, where a native list is quicker to use by keyboard and on phones than a custom menu.
 */
// `React.ComponentProps<'select'>` = every prop a plain <select> takes (value, onChange, id, …).
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        'h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-sm transition',
        'focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        'disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive focus-visible:aria-[invalid=true]:border-ring',
        className
      )}
      {...props}
    />
  )
}

export { NativeSelect }
