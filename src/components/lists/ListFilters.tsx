import React, { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { Input } from '@/admin-web-components'
import { cn } from '@/ui-shared-utils'

const FOCUS = 'focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

type FilterButtonsProps<Value extends string> = {
  label: string
  value: Value
  // `labelKey` is a translation key, looked up when the buttons are drawn, so a language switch reaches them.
  options: readonly { value: Value; labelKey: string }[]
  onChange: (value: Value) => void
}

// Which rows to show: plain buttons, the pressed one marked with aria-pressed. `<Value extends string>` ties
// `onChange` to the very words in `options`, so a page never gets one it does not know.
export function ListFilterButtons<Value extends string>({ label, value, options, onChange }: FilterButtonsProps<Value>) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-md border border-border-strong p-0.5">
      {options.map((option) => {
        const pressed = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded border border-transparent px-3 py-1 text-sm font-medium max-md:min-h-12',
              FOCUS,
              pressed ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {t(option.labelKey)}
          </button>
        )
      })}
    </div>
  )
}

type SearchProps = { label: string; placeholder: string; text: string; onChange: (text: string) => void }

// A list's search box. The page holds the text (useListSearch), so "Clear filters" can empty it.
export function ListSearch({ label, placeholder, text, onChange }: SearchProps) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="relative w-full md:ml-auto md:w-80">
      <MagnifyingGlass
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        maxLength={100}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        // The browser's own small cross is hidden: only some browsers have one, and the keyboard cannot reach it.
        className="px-8 max-md:h-12 max-md:pr-12 [&::-webkit-search-cancel-button]:hidden"
      />
      {text ? (
        <button
          type="button"
          aria-label={t('components.list.clearSearch')}
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
          className={cn(
            'absolute right-0 top-0 inline-flex size-9 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:text-foreground max-md:size-12',
            FOCUS,
          )}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  )
}

// The row the filters stand in. They wrap as whole controls (row 264).
export function ListFilters({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-3">{children}</div>
}
