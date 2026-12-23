import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle, Copy, Warning } from '@phosphor-icons/react'
import { Alert, AlertDescription, Button } from '@/admin-web-components'

type Props = {
  // The green line: who can log in now.
  done: string
  email: string
  password: string
  // What one press copies, for a button that copies both; left out, there is no such button.
  copyAll?: string
  // The buttons under it all.
  children: React.ReactNode
}

// A login the admin has just made, for a rider (spec 0104, AC-17) or a restaurant (spec 0105, AC-15): shown this once.
// The password comes from the form's own state and is in no store, address or log.
export function NewLogin({ done, email, password, copyAll, children }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // The form that had the keyboard's place is gone, so it moves to the line that says it worked.
  const line = useRef<HTMLDivElement>(null)
  useEffect(() => line.current?.focus(), [])
  return (
    <div className="space-y-5">
      <Alert ref={line} tabIndex={-1} role="status" variant="success" className="focus:outline-none">
        <CheckCircle aria-hidden="true" className="size-4" />
        <AlertDescription>{done}</AlertDescription>
      </Alert>
      <dl className="divide-y border-y">
        <CopyLine label={t('components.newLogin.email')} value={email} />
        <CopyLine label={t('components.newLogin.password')} value={password} />
      </dl>
      {copyAll ? <CopyBoth text={copyAll} /> : null}
      <Alert variant="warning" role="note">
        <Warning aria-hidden="true" className="size-4" />
        <AlertDescription>{t('components.newLogin.keepPassword')}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-2 max-md:[&_:is(a,button)]:min-h-12">{children}</div>
    </div>
  )
}

type CopyState = 'idle' | 'copied' | 'failed'

// Copies a text and says whether it worked.
function useCopy(text: string): { state: CopyState; copy: () => Promise<void> } {
  const [state, setState] = useState<CopyState>('idle')
  const copy = async () => {
    // Emptied first, so a second press is read out too.
    setState('idle')
    try {
      // The types say the clipboard always exists, but browsers leave it out on insecure pages: then this line throws,
      // and the catch below asks the admin to select the text.
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  return { state, copy }
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation()
  const { state, copy } = useCopy(value)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-start-1 break-all font-mono text-base">{value}</dd>
      <dd className="col-start-2 row-span-2 row-start-1">
        <Button
          type="button"
          variant="outline"
          className="max-md:min-h-12"
          aria-label={t('components.newLogin.copyLabel', { what: label })}
          onClick={() => void copy()}
        >
          <Copy aria-hidden="true" className="mr-2 size-4" />
          {t('components.newLogin.copy')}
        </Button>
      </dd>
      <dd className="col-span-2">
        <CopyWords state={state} />
      </dd>
    </div>
  )
}

function CopyBoth({ text }: { text: string }) {
  const { t } = useTranslation()
  const { state, copy } = useCopy(text)
  return (
    <div className="space-y-1 text-sm">
      <Button type="button" variant="outline" className="max-md:min-h-12" onClick={() => void copy()}>
        <Copy aria-hidden="true" className="mr-2 size-4" />
        {t('components.newLogin.copyAll')}
      </Button>
      <CopyWords state={state} />
    </div>
  )
}

// Always on the page, so a screen reader hears its words change.
function CopyWords({ state }: { state: CopyState }) {
  const { t } = useTranslation()
  return (
    <p role="status" className={state === 'failed' ? 'text-destructive' : undefined}>
      {state === 'copied'
        ? t('components.newLogin.copied')
        : state === 'failed'
        ? t('components.newLogin.copyFailed')
        : null}
    </p>
  )
}
