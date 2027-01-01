// Row 442: a Greek page loads Greek texts only (never English). serverText must still resolve
// coded delivery record lines, coded sentences, and coded refusals in Greek when English is absent.
import { startI18n } from './startI18n'
import { el } from './resources/el'
import { en } from './resources/en'
import {
  codedSentenceText,
  eventMessageText,
  hasServerText,
  serverErrorText,
  type StoredEventText,
} from './serverText'

describe('serverText with only one language loaded (row 442)', () => {
  const greekOnly = () => {
    const i18n = startI18n('el', { el: { translation: el } })
    expect(i18n.hasResourceBundle('el', 'translation')).toBe(true)
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(false)
    return i18n
  }

  const englishOnly = () => {
    const i18n = startI18n('en', { en: { translation: en } })
    expect(i18n.hasResourceBundle('en', 'translation')).toBe(true)
    expect(i18n.hasResourceBundle('el', 'translation')).toBe(false)
    return i18n
  }

  it('hasServerText finds keys in Greek when English is not loaded, and returns false for unknown keys', () => {
    const i18n = greekOnly()

    expect(hasServerText(i18n, 'server.event.CREATED')).toBe(true)
    expect(hasServerText(i18n, 'server.error.FOOD_NO_RIDER')).toBe(true)
    expect(hasServerText(i18n, 'server.event.NO_SUCH_CODE')).toBe(false)
    expect(hasServerText(i18n, 'server.error.NO_SUCH_CODE')).toBe(false)
  })

  it('words a coded delivery record line in Greek when only Greek is loaded', () => {
    const i18n = greekOnly()
    const event: StoredEventText = {
      message: 'Admin admin-1 confirmed the size Medium (60 units) with the split',
      messageCode: 'BOX_SIZE_CONFIRMED_BY_SPLIT',
      messageParams: { adminId: 'admin-1', size: 'MEDIUM', units: 60 },
      eventSource: 'OPENCOURIER',
    }

    const result = eventMessageText(i18n, event)

    expect(result.recordedInEnglish).toBe(false)
    expect(result.text).toBe(
      el.server.event.BOX_SIZE_CONFIRMED_BY_SPLIT
        .replace('{{adminId}}', 'admin-1')
        .replace('$t(server.enum.boxSize.{{size}})', el.server.enum.boxSize.MEDIUM)
        .replace('{{units}}', '60')
    )
    expect(result.text).not.toBe(event.message)
  })

  it('words a coded refusal in Greek when only Greek is loaded', () => {
    const i18n = greekOnly()

    const text = serverErrorText(i18n, {
      statusCode: 400,
      code: 'FOOD_NO_RIDER',
      message: 'This delivery has no rider.',
    })

    expect(text).toBe(el.server.error.FOOD_NO_RIDER)
  })

  it('words a coded sentence in Greek when only Greek is loaded', () => {
    const i18n = greekOnly()

    const text = codedSentenceText(i18n, 'error', 'FOOD_NO_RIDER', null, 'This delivery has no rider.')

    expect(text).toBe(el.server.error.FOOD_NO_RIDER)
  })

  it('falls back to stored English for unknown codes and returns undefined without a statusCode', () => {
    const i18n = greekOnly()

    const unknownEvent = eventMessageText(i18n, {
      message: 'Future backend sentence',
      messageCode: 'FUTURE_UNKNOWN_EVENT',
      messageParams: {},
      eventSource: 'OPENCOURIER',
    })
    expect(unknownEvent).toEqual({ text: 'Future backend sentence', recordedInEnglish: true })

    expect(
      serverErrorText(i18n, {
        statusCode: 400,
        code: 'FUTURE_UNKNOWN_ERROR',
        message: 'Future backend refusal',
      })
    ).toBe('Future backend refusal')

    expect(serverErrorText(i18n, { code: 'FOOD_NO_RIDER', message: 'Network dropped' })).toBeUndefined()

    expect(codedSentenceText(i18n, 'error', 'FUTURE_UNKNOWN_ERROR', null, 'Fallback English')).toBe('Fallback English')
  })

  it('words a coded record line and refusal in English when only English is loaded', () => {
    const i18n = englishOnly()

    const event = eventMessageText(i18n, {
      message: 'Old text',
      messageCode: 'FOOD_RETURNED_BY_ADMIN',
      messageParams: { admin: 'Maria', note: 'Brought back' },
      eventSource: 'OPENCOURIER',
    })
    expect(event).toEqual({
      text: en.server.event.FOOD_RETURNED_BY_ADMIN.replace('{{admin}}', 'Maria').replace('{{note}}', 'Brought back'),
      recordedInEnglish: false,
    })

    expect(
      serverErrorText(i18n, {
        statusCode: 400,
        code: 'FOOD_NO_RIDER',
        message: 'Fallback',
      })
    ).toBe(en.server.error.FOOD_NO_RIDER)
  })
})
