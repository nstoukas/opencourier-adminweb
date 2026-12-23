import {
  Button,
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '../../admin-web-components'
import { foldText, sameKeys } from '@/utils/foldText'
import { X } from '@phosphor-icons/react'
import { usePathname } from 'next/navigation'
// The router singleton, not the hook: it is only needed when a page is chosen.
import Router from 'next/router'
import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NAV_GROUPS } from './navGroups'

// Something that already holds the keyboard: a dialog, the phone's menu, an open list or menu.
const OPEN_LAYER = ['dialog', 'alertdialog', 'menu', 'listbox'].map((role) => `[role="${role}"][data-state="open"]`).join(',')

export function isMac(): boolean {
  return /mac|iphone|ipad/i.test(navigator.platform)
}

/** Opens "Go to page" with Ctrl K, or ⌘K on a Mac (spec 0098, AC-7). */
export function useGoToPageKeys(open: () => void) {
  // A ref keeps the newest function without adding the listener again on each render.
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const withModifier = isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
      // With the Greek keyboard on, the same key writes "κ".
      if (!withModifier || event.altKey || event.shiftKey || !['k', 'κ'].includes(event.key.toLowerCase())) return
      // Inside the open list the keys do nothing, and the browser's own search bar must not take the focus either.
      if (document.querySelector('[data-go-to-page]')) return event.preventDefault()
      if (document.querySelector(OPEN_LAYER)) return
      event.preventDefault()
      openRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

interface GoToPageProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Type a page's name, press Enter, and you are there. It lists the menu's own links (spec 0098, AC-7 to AC-11). */
export function GoToPage({ open, onOpenChange }: GoToPageProps) {
  const { t } = useTranslation()
  // What had the focus before, so closing gives it back: this dialog has no trigger of its own for Radix to return to.
  const before = useRef<HTMLElement | null>(null)
  const went = useRef(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        data-go-to-page
        aria-describedby={undefined}
        className="top-4 max-w-lg translate-y-0 gap-0 overflow-hidden p-0 sm:top-[12svh]"
        onOpenAutoFocus={() => {
          before.current = document.activeElement as HTMLElement | null
          went.current = false
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // A chosen page brings its own content: start there, not on the button that opened this.
          const target = went.current ? document.getElementById('main') : before.current
          target?.focus({ preventScroll: true })
        }}
      >
        <DialogTitle className="sr-only">{t('layout.goToPage.title')}</DialogTitle>
        {/* Mounted with the dialog, so it always opens empty. */}
        <PageList
          onChosen={(isOtherPage) => {
            went.current = isOtherPage
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function PageList({ onChosen }: { onChosen: (isOtherPage: boolean) => void }) {
  const { t } = useTranslation()
  const pathname = usePathname() || '/'
  const [text, setText] = useState('')

  const groupsFor = (typed: string) =>
    NAV_GROUPS.map((group) => ({
      label: group.label,
      items: group.items.filter((item) => {
        const name = foldText(t(item.title))
        // Also with the other keyboard on: "σοσ" is SOS, "xre" is Χρεώσεις.
        return name.includes(foldText(typed)) || sameKeys(name).includes(sameKeys(foldText(typed)))
      }),
    })).filter((group) => group.items.length > 0)

  const groups = groupsFor(text)
  // The marked row, by its address. Typing marks the first row that is left.
  const [marked, setMarked] = useState(groups[0]?.items[0]?.href ?? '')

  const choose = (href: string) => {
    const isOtherPage = href !== pathname
    onChosen(isOtherPage)
    if (isOtherPage) void Router.push(href)
  }

  return (
    // `shouldFilter={false}`: the library's own filter knows no Greek accents, and it changes the order.
    // `vimBindings={false}`: it would take Ctrl K, J, N and P for moving up and down.
    <Command
      shouldFilter={false}
      vimBindings={false}
      value={marked}
      onValueChange={setMarked}
      label={t('layout.goToPage.title')}
    >
      <div className="flex items-center border-b pr-1 [&>[cmdk-input-wrapper]]:flex-1 [&>[cmdk-input-wrapper]]:border-0">
        <CommandInput
          value={text}
          onValueChange={(next) => {
            setText(next)
            setMarked(groupsFor(next)[0]?.items[0]?.href ?? '')
          }}
          placeholder={t('layout.goToPage.title')}
          className="h-14 text-base"
        />
        <DialogClose asChild>
          <Button variant="ghost" size="icon-xl" aria-label={t('common.close')}>
            <X className="size-5" />
          </Button>
        </DialogClose>
      </div>
      <CommandList className="max-h-[60svh] p-2">
        {groups.map((group) => (
          <CommandGroup key={group.label} heading={t(group.label)}>
            {group.items.map((item) => (
              <CommandItem
                key={item.href}
                value={item.href}
                onSelect={() => choose(item.href)}
                className="min-h-12 gap-3 rounded-md lg:min-h-10"
              >
                <item.icon className="size-4 shrink-0" />
                {t(item.title)}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      {/* Always here, so a screen reader hears the sentence when it comes. */}
      <div role="status" className="text-center text-sm text-muted-foreground">
        {groups.length === 0 ? <p className="px-4 pb-10 pt-6">{t('layout.goToPage.none')}</p> : null}
      </div>
    </Command>
  )
}
