import type { ReactElement } from 'react'
import { useRouter } from 'next/router'
import { DefaultLayout } from '@/components/layouts/DefaultLayout'
import { ChatPage } from '@/modules/chat/ChatPage'
import type { NextPageWithLayout } from '@/pages/_app'

// Dispatch's chat inbox, and one conversation beside it (spec 0034, chat).
// `[[...threadId]]` is Next.js's optional catch all route: this one file answers both `/chat` (no
// threadId) and `/chat/<id>`. Because both addresses are the same page, opening a thread does not
// remount the inbox, so its tab, search and page stay as the admin left them.
const ChatRoutePage: NextPageWithLayout = () => {
  const router = useRouter()
  // A catch all hands its segments over as an array: missing for /chat, ['<id>'] for /chat/<id>.
  const segments = router.query.threadId
  const threadId = Array.isArray(segments) && segments.length === 1 ? segments[0] ?? null : null
  return <ChatPage threadId={threadId} />
}

ChatRoutePage.getLayout = (page: ReactElement) => (
  <DefaultLayout className="p-0 lg:p-0" fillViewport>
    {page}
  </DefaultLayout>
)

export default ChatRoutePage
