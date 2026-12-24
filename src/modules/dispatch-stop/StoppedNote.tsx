import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useGetDispatchStopsQuery } from '@/api/dispatchStopApi'

// Row 369: the server refuses Assign and Reassign during a dispatch stop, so their dialogs say so before anyone tries.
// A custom hook: plain shared logic that uses other hooks, called at the top of the component. Asked again each time the
// dialog opens and every 30 s while it is open; if it cannot be read, the server's own refusal still answers.
export function useStoppedWhileOpen(open: boolean): { stopped: boolean; noteId: string } {
  // useId makes an id no other element on the page has, to tie the button to the note that explains it.
  const noteId = useId()
  const { data, isError } = useGetDispatchStopsQuery(undefined, {
    skip: !open,
    refetchOnMountOrArgChange: true,
    pollingInterval: 30_000,
  })
  return { stopped: !isError && Boolean(data?.current), noteId }
}

export function StoppedNote({ stopped, id }: { stopped: boolean; id: string }) {
  const { t } = useTranslation()
  // `role="status"` reads the line out when it appears after the dialog opened, so the box itself is always there.
  return (
    <div role="status">
      {stopped ? (
        <p id={id} className="text-sm font-medium text-destructive">
          {t('dispatchStop.unavailable')}
        </p>
      ) : null}
    </div>
  )
}
