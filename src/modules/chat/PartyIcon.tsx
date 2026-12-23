import React from 'react'
import { Moped, Storefront } from '@phosphor-icons/react'

// Who a conversation is with, at a glance: a rider or a restaurant (spec 0101, AC-12). The word stands beside it.
export function PartyIcon({ kind }: { kind: 'COURIER' | 'PARTNER' }) {
  const KindIcon = kind === 'COURIER' ? Moped : Storefront
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
    >
      <KindIcon className="size-5" />
    </span>
  )
}
