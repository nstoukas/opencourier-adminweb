import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MagnifyingGlass, MapPin } from '@phosphor-icons/react'
import { Button, Input, Label, Spinner } from '@/admin-web-components'
import type { AddressSearchResultAdminDto } from '@/backend-admin-sdk'
import { useSearchAddressMutation } from '@/api/addressSearchApi'
import { httpStatus } from '@/api/utils/errorCode'
import { distinctResults, pickedAddress, resultRows, type PickedAddress } from './addressSearch'

// `as const` keeps each value as that exact word, so TypeScript knows they are translation keys.
const WORDS = {
  none: 'partners.pickup.searchNone',
  tooMany: 'partners.pickup.searchTooMany',
  unavailable: 'partners.pickup.searchUnavailable',
  checkPin: 'partners.pickup.searchCheckPin',
} as const

type Props = {
  // While the form saves.
  locked: boolean
  onPick: (address: PickedAddress) => void
}

// Spec 0105 (AC-8, AC-9): a place looked up in the co-op's own address service. The form never needs it: when it fails,
// the boxes and the map are still there.
export function AddressSearch({ locked, onPick }: Props) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [results, setResults] = useState<AddressSearchResultAdminDto[]>([])
  // What the last search or choice has to say.
  const [says, setSays] = useState<keyof typeof WORDS | null>(null)
  const [searchAddress, { isLoading }] = useSearchAddressMutation()

  const search = async () => {
    const q = text.trim()
    if (!q || isLoading || locked) return
    setResults([])
    setSays(null)
    try {
      const found = distinctResults(await searchAddress({ q }).unwrap())
      setResults(found)
      if (found.length === 0) setSays('none')
    } catch (error) {
      setSays(httpStatus(error) === 429 ? 'tooMany' : 'unavailable')
    }
  }

  const choose = (result: AddressSearchResultAdminDto) => {
    const picked = pickedAddress(result, text)
    if (!picked || locked) return
    onPick(picked)
    setResults([])
    setText([picked.street || result.display_name, picked.houseNumber].filter(Boolean).join(' '))
    setSays(picked.numberFromTyping ? 'checkPin' : null)
    // The list with the pressed row is gone, so the keyboard's place goes back to the box.
    document.getElementById('restaurant-search')?.focus()
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="restaurant-search">{t('partners.pickup.searchLabel')}</Label>
      <div className="flex gap-2">
        <Input
          id="restaurant-search"
          value={text}
          maxLength={200}
          autoComplete="off"
          readOnly={locked}
          placeholder={t('partners.pickup.searchPlaceholder')}
          className="min-w-0 flex-1 max-md:min-h-12"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            // Enter would send the whole form.
            event.preventDefault()
            void search()
          }}
        />
        <Button type="button" variant="outline" className="max-md:min-h-12" onClick={() => void search()}>
          {isLoading ? <Spinner className="mr-2" /> : <MagnifyingGlass aria-hidden="true" className="mr-2 size-4" />}
          {t('partners.pickup.searchButton')}
        </Button>
      </div>
      {results.length > 0 ? (
        <ul aria-label={t('partners.pickup.searchResults')} className="divide-y rounded-md border">
          {results.map((result) => {
            const { street, place } = resultRows(result)
            return (
              <li key={result.place_id}>
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onClick={() => choose(result)}
                >
                  <MapPin aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 break-words">
                    <span className="block">{street}</span>
                    {place ? <span className="block text-muted-foreground">{place}</span> : null}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
      {/* Always on the page, so a screen reader hears its words change. */}
      <p role="status" className="text-sm empty:!mt-0">
        {results.length > 0
          ? t('partners.pickup.searchFound', { count: results.length })
          : says
          ? t(WORDS[says])
          : null}
      </p>
    </div>
  )
}
