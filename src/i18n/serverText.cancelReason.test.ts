// Row 253 (adminweb half): an admin's written cancel reason reaches the delivery's timeline. The backend
// records the cancel with code CANCELED_BY_ADMIN_WITH_NOTE and params { cancelledBy, note }; this app
// renders that line in the reader's language with the note as typed, and its copies of the new event
// code and the new refusal code ADMIN_REASON_ONLY_ON_CANCEL match the backend's word for word.
// The copy checks read the backend from OPENCOURIER_BACKEND_DIR (REQUIRE_BACKEND=1 makes absence a failure).
import { createI18n } from './createI18n'
import { en } from './resources/en'
import { el } from './resources/el'
import { eventMessageText, serverErrorText, type StoredEventText } from './serverText'
import { EVENT_MESSAGE_CODES } from '@/shared-types/event-messages'
import {
  assertBackendFilesExist,
  getBackendPaths,
  loadBackendSharedFile,
  warnBackendAbsentOnce,
} from '@/test-utils/backendCopies'

const i18nEn = createI18n('en')
const i18nEl = createI18n('el')

// A cancel's record line as the backend stores it, with the English it also keeps in `message`.
function cancelEvent(note: string, cancelledBy = 'RESTAURANT'): StoredEventText {
  return {
    message: `order canceled by admin (cancelled by: ${cancelledBy}): ${note}`,
    messageCode: 'CANCELED_BY_ADMIN_WITH_NOTE',
    messageParams: { cancelledBy, note },
    eventSource: 'OPENCOURIER',
  }
}

describe('the cancel reason on the timeline (row 253)', () => {
  it('renders CANCELED_BY_ADMIN_WITH_NOTE in English with who asked and the note', () => {
    expect(eventMessageText(i18nEn, cancelEvent('Restaurant closed early'))).toEqual({
      text: 'order canceled by admin (cancelled by: the restaurant): Restaurant closed early',
      recordedInEnglish: false,
    })
  })

  it('renders it in Greek, with who asked worded and the note left as typed', () => {
    expect(eventMessageText(i18nEl, cancelEvent('Restaurant closed early'))).toEqual({
      text: 'Ο διαχειριστής ακύρωσε την παραγγελία (ακύρωση από: το κατάστημα): Restaurant closed early',
      recordedInEnglish: false,
    })
    expect(eventMessageText(i18nEl, cancelEvent('Ο πελάτης δεν απαντά', 'CUSTOMER')).text).toBe(
      'Ο διαχειριστής ακύρωσε την παραγγελία (ακύρωση από: τον πελάτη): Ο πελάτης δεν απαντά'
    )
  })

  it('prints a note holding template syntax exactly as typed, never read as a placeholder or a key', () => {
    const note = 'see {{cancelledBy}} and $t(server.enum.cancelledBy.COOP) {{note}}'
    expect(eventMessageText(i18nEn, cancelEvent(note, 'COOP')).text).toBe(
      `order canceled by admin (cancelled by: the co-op): ${note}`
    )
    expect(eventMessageText(i18nEl, cancelEvent(note, 'COOP')).text).toBe(
      `Ο διαχειριστής ακύρωσε την παραγγελία (ακύρωση από: τον συνεταιρισμό): ${note}`
    )
  })

  it('the old code without a reason still renders without a note (a cancel with no reason)', () => {
    const event: StoredEventText = {
      message: 'order canceled by admin (cancelled by: the co-op)',
      messageCode: 'CANCELED_BY_ADMIN',
      messageParams: { cancelledBy: 'COOP' },
      eventSource: 'OPENCOURIER',
    }
    expect(eventMessageText(i18nEn, event).text).toBe('order canceled by admin (cancelled by: the co-op)')
  })

  it('declares the new code with exactly the params cancelledBy and note', () => {
    expect(EVENT_MESSAGE_CODES.CANCELED_BY_ADMIN_WITH_NOTE).toEqual(['cancelledBy', 'note'])
  })
})

describe('the refusal ADMIN_REASON_ONLY_ON_CANCEL (row 253)', () => {
  it('is worded from its code in English and Greek', () => {
    const refusal = { statusCode: 400, code: 'ADMIN_REASON_ONLY_ON_CANCEL', message: 'raw server text' }
    expect(serverErrorText(i18nEn, refusal)).toBe('A written reason can only be sent with a cancel.')
    expect(serverErrorText(i18nEl, refusal)).toBe('Γραπτός λόγος στέλνεται μόνο με ακύρωση.')
  })
})

describe('row 253 copies match the backend word for word', () => {
  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 253 copy checks')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  type ServerFile = { server: { event: Record<string, string>; error: Record<string, string> } }

  itBackend('CANCELED_BY_ADMIN_WITH_NOTE and ADMIN_REASON_ONLY_ON_CANCEL, English and Greek', () => {
    assertBackendFilesExist(backendPaths, {
      'localization file en.ts': backendPaths.backendEnPath,
      'localization file el.ts': backendPaths.backendElPath,
    })
    const backendEn = loadBackendSharedFile<{ en: ServerFile }>(backendPaths.backendEnPath).en
    const backendEl = loadBackendSharedFile<{ el: ServerFile }>(backendPaths.backendElPath).el

    for (const [app, backend] of [
      [en, backendEn],
      [el, backendEl],
    ] as const) {
      expect(backend.server.event.CANCELED_BY_ADMIN_WITH_NOTE).toBeDefined()
      expect(app.server.event.CANCELED_BY_ADMIN_WITH_NOTE).toBe(backend.server.event.CANCELED_BY_ADMIN_WITH_NOTE)
      expect(backend.server.error.ADMIN_REASON_ONLY_ON_CANCEL).toBeDefined()
      expect(app.server.error.ADMIN_REASON_ONLY_ON_CANCEL).toBe(backend.server.error.ADMIN_REASON_ONLY_ON_CANCEL)
    }
  })

  itBackend('CANCELED_BY_ADMIN_WITH_NOTE carries the same params as the backend’s event-messages', () => {
    assertBackendFilesExist(backendPaths, { 'event messages file': backendPaths.backendMessagesPath })
    const backend = loadBackendSharedFile<{ EVENT_MESSAGE_CODES: Record<string, string[]> }>(
      backendPaths.backendMessagesPath
    )
    expect(backend.EVENT_MESSAGE_CODES.CANCELED_BY_ADMIN_WITH_NOTE).toBeDefined()
    expect(EVENT_MESSAGE_CODES.CANCELED_BY_ADMIN_WITH_NOTE).toEqual(
      backend.EVENT_MESSAGE_CODES.CANCELED_BY_ADMIN_WITH_NOTE
    )
  })
})
