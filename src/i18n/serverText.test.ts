import { createI18n } from './createI18n'
import { en } from './resources/en'
import { el } from './resources/el'
import {
  eventMessageText,
  codedSentenceText,
  serverErrorText,
  renderServerText,
  hasServerText,
  type StoredEventText,
  type ServerError,
} from './serverText'
import type { EventPart } from '@/shared-types/event-messages'

describe('serverText helpers (spec 0054, AC-4, AC-6)', () => {
  const i18nEn = createI18n('en')
  const i18nEl = createI18n('el')

  describe('eventMessageText (AC-4)', () => {
    it('renders known messageCode in reader language with recordedInEnglish: false', () => {
      const event: StoredEventText = {
        message: 'Delivery was created delivery del-1 from partner p-1, ready at 12:00',
        messageCode: 'CREATED',
        messageParams: { deliveryId: 'del-1', partnerId: 'p-1', readyAt: '2026-11-20T10:00:00Z' },
        eventSource: 'OPENCOURIER',
      }

      // English
      const resultEn = eventMessageText(i18nEn, event)
      expect(resultEn.text).toContain('Delivery was created')
      expect(resultEn.recordedInEnglish).toBe(false)

      // Greek
      const resultEl = eventMessageText(i18nEl, event)
      expect(resultEl.text).toContain('δημιουργήθηκε')
      expect(resultEl.recordedInEnglish).toBe(false)
    })

    it('renders ADD_ON_JOINED messageCode in reader language naming the add on and courier (row 146)', () => {
      const storedEnglish = 'Stored English message from backend that must be ignored'
      const event: StoredEventText = {
        message: storedEnglish,
        messageCode: 'ADD_ON_JOINED',
        messageParams: { addOnId: 'del-99', courierId: 'c-12' },
        eventSource: 'OPENCOURIER',
      }

      // English reader: both IDs present, English characters, stored English ignored, not recordedInEnglish
      const resultEn = eventMessageText(i18nEn, event)
      expect(resultEn.text).toContain('del-99')
      expect(resultEn.text).toContain('c-12')
      expect(resultEn.text).not.toContain(storedEnglish)
      expect(resultEn.text).not.toMatch(/[\u0370-\u03ff]/)
      expect(resultEn.recordedInEnglish).toBe(false)

      // Greek reader: both IDs present, Greek words used, stored English ignored, not recordedInEnglish
      const resultEl = eventMessageText(i18nEl, event)
      expect(resultEl.text).toContain('del-99')
      expect(resultEl.text).toContain('c-12')
      expect(resultEl.text).not.toContain(storedEnglish)
      expect(resultEl.text).toMatch(/[\u0370-\u03ff]/)
      expect(resultEl.recordedInEnglish).toBe(false)
    })

    it('renders BOX_SIZE_CONFIRMED_BY_SPLIT in English and Greek with resolved boxSize enum text (spec 0059, AC-2, AC-7)', () => {
      const storedEnglish = 'Stored English fallback that must be ignored when the code is known'
      const event: StoredEventText = {
        message: storedEnglish,
        messageCode: 'BOX_SIZE_CONFIRMED_BY_SPLIT',
        messageParams: { adminId: 'admin-1', size: 'MEDIUM', units: 60 },
        eventSource: 'OPENCOURIER',
      }

      // The size word comes from this app's own boxSize enum table, proving $t(...) nesting resolves.
      expect(en.server.enum.boxSize.MEDIUM).toBe('Medium')
      expect(el.server.enum.boxSize.MEDIUM).toBe('Μεσαίο')

      // English
      const resultEn = eventMessageText(i18nEn, event)
      expect(resultEn.text).toBe(
        `Admin admin-1 confirmed the size ${en.server.enum.boxSize.MEDIUM} (60 units) with the split`
      )
      expect(resultEn.text).not.toContain('$t(')
      expect(resultEn.text).not.toContain('MEDIUM')
      expect(resultEn.recordedInEnglish).toBe(false)

      // Greek
      const resultEl = eventMessageText(i18nEl, event)
      expect(resultEl.text).toBe(
        `Ο διαχειριστής admin-1 επιβεβαίωσε το μέγεθος ${el.server.enum.boxSize.MEDIUM} (60 μονάδες) με τον διαχωρισμό`
      )
      expect(resultEl.text).not.toContain('$t(')
      expect(resultEl.text).not.toContain('MEDIUM')
      expect(resultEl.recordedInEnglish).toBe(false)
    })

    it('falls back to stored English message with recordedInEnglish: true for legacy rows (source OPENCOURIER)', () => {
      const legacyEvent: StoredEventText = {
        message: 'Courier accepted delivery del-44',
        messageCode: null,
        messageParams: null,
        eventSource: 'OPENCOURIER',
      }

      const result = eventMessageText(i18nEl, legacyEvent)
      expect(result.text).toBe('Courier accepted delivery del-44')
      expect(result.recordedInEnglish).toBe(true)
    })

    it('falls back to stored English with recordedInEnglish: true when messageCode is unknown to this client', () => {
      const unknownCodeEvent: StoredEventText = {
        message: 'A future event sentence from newer backend',
        messageCode: 'SOME_NEW_FUTURE_CODE',
        messageParams: {},
        eventSource: 'OPENCOURIER',
      }

      const result = eventMessageText(i18nEl, unknownCodeEvent)
      expect(result.text).toBe('A future event sentence from newer backend')
      expect(result.recordedInEnglish).toBe(true)
    })

    it('omits recordedInEnglish (sets false) for partner integrations (eventSource != OPENCOURIER, cross check 5)', () => {
      const partnerEvent: StoredEventText = {
        message: 'Custom restaurant note from POS',
        messageCode: null,
        messageParams: null,
        eventSource: 'PARTNER_APP',
      }

      const result = eventMessageText(i18nEl, partnerEvent)
      expect(result.text).toBe('Custom restaurant note from POS')
      expect(result.recordedInEnglish).toBe(false)
    })

    it('returns text: null and recordedInEnglish: false when event has no message and no code', () => {
      const emptyEvent: StoredEventText = {
        message: null,
        messageCode: null,
        messageParams: null,
      }

      const result = eventMessageText(i18nEl, emptyEvent)
      expect(result.text).toBeNull()
      expect(result.recordedInEnglish).toBe(false)
    })
  })

  describe('codedSentenceText (decision 47.50)', () => {
    it('renders coded sentence from server.<group>.<code> in reader language', () => {
      // Board detail code NO_COURIER_ACCEPTED
      const textEn = codedSentenceText(i18nEn, 'board', 'NO_COURIER_ACCEPTED', {}, 'No courier accepted')
      // Row 369: the code's words are no longer the stored English fallback.
      expect(textEn).toBe('No rider yet')

      const textEl = codedSentenceText(i18nEl, 'board', 'NO_COURIER_ACCEPTED', {}, 'No courier accepted')
      expect(textEl).toBe('Χωρίς διανομέα ακόμα')
    })

    it('falls back to English sentence when code is null, undefined, or unknown', () => {
      expect(codedSentenceText(i18nEl, 'board', null, null, 'Original English detail')).toBe('Original English detail')
      expect(codedSentenceText(i18nEl, 'board', 'UNKNOWN_BOARD_CODE', {}, 'Original English detail')).toBe(
        'Original English detail'
      )
    })
  })

  describe('serverErrorText (AC-6)', () => {
    it('renders translated text with params for known server error code in Greek and English', () => {
      const err: ServerError = {
        statusCode: 409,
        code: 'BOX_OVER_CAPACITY',
        params: { heldUnits: 80, deliveryUnits: 30 },
      }

      const textEl = serverErrorText(i18nEl, err)
      expect(textEl).toBeDefined()
      expect(textEl).toContain('κουτί')
      expect(textEl).toContain('80')
      expect(textEl).toContain('30')

      const textEn = serverErrorText(i18nEn, err)
      expect(textEn).toBeDefined()
      expect(textEn).toContain('box')
      expect(textEn).toContain('80')
      expect(textEn).toContain('30')
    })

    it('returns undefined when error has no statusCode so caller own sentence shows', () => {
      const callerSentence = 'The operation failed. Try again in a moment.'
      // Missing statusCode indicates server never answered (dropped connection), so caller fallback should show
      expect(serverErrorText(i18nEl, { message: 'Network Error' })).toBeUndefined()
      expect(serverErrorText(i18nEl, { message: 'Network Error' }) ?? callerSentence).toBe(callerSentence)
      expect(serverErrorText(i18nEl, new Error('Network Error'))).toBeUndefined()
      expect(serverErrorText(i18nEl, null)).toBeUndefined()
      expect(serverErrorText(i18nEl, 'raw string')).toBeUndefined()
    })

    it('falls back to error.message when code has no translation in language files', () => {
      const err: ServerError = {
        statusCode: 400,
        code: 'SOME_UNTRANSLATED_CODE',
        message: 'The server refused with this custom message.',
      }

      expect(serverErrorText(i18nEl, err)).toBe('The server refused with this custom message.')
    })

    it('renders translated ADMIN_REJECTED_REFUSED in English and Greek instead of raw message (spec 0056, AC-4)', () => {
      // Backend responds 400 with code ADMIN_REJECTED_REFUSED when an admin submits REJECTED.
      const refusal: ServerError = {
        statusCode: 400,
        code: 'ADMIN_REJECTED_REFUSED',
        message: 'Raw server fallback that must be ignored when the code is translated',
      }

      expect(serverErrorText(i18nEn, refusal)).toBe(
        "Declining is the rider's answer to an offer. To move it, hand it to another rider."
      )
      expect(serverErrorText(i18nEl, refusal)).toBe(
        'Η απόρριψη είναι απάντηση του διανομέα. Για να μετακινήσετε την πρόταση, δώστε τη σε άλλον διανομέα.'
      )

      // Also works when the error carries only statusCode + code with no message field.
      const codeOnlyRefusal: ServerError = {
        statusCode: 400,
        code: 'ADMIN_REJECTED_REFUSED',
      }
      expect(serverErrorText(i18nEn, codeOnlyRefusal)).toBe(
        "Declining is the rider's answer to an offer. To move it, hand it to another rider."
      )
      expect(serverErrorText(i18nEl, codeOnlyRefusal)).toBe(
        'Η απόρριψη είναι απάντηση του διανομέα. Για να μετακινήσετε την πρόταση, δώστε τη σε άλλον διανομέα.'
      )
    })

    describe('Row 251: quote and setting refusal codes in English and Greek', () => {
      // Raw fallback text that differs from every template, proving the code lookup runs instead of echoing message.
      const rawMessage = 'Raw backend refusal that must not be shown when a code is known'

      const cases: Array<{
        code: string
        statusCode: number
        params?: Record<string, string | number>
        expectedEn: string
        expectedEl: string
      }> = [
        {
          code: 'QUOTE_OUTSIDE_AREA',
          statusCode: 503,
          expectedEn: 'Pickup or dropoff location is beyond the geo area this instance serves.',
          expectedEl: 'Η παραλαβή ή η παράδοση είναι εκτός της περιοχής που εξυπηρετεί ο συνεταιρισμός.',
        },
        {
          code: 'QUOTE_NO_COURIER',
          statusCode: 503,
          expectedEn: 'No couriers are currently available to fulfill this delivery quote.',
          expectedEl: 'Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.',
        },
        {
          code: 'SETTING_NOT_NUMBER',
          statusCode: 400,
          params: { setting: 'reviewAnswerDays' },
          expectedEn: 'reviewAnswerDays must be a number',
          expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι αριθμός.',
        },
        {
          code: 'SETTING_NEGATIVE',
          statusCode: 400,
          params: { setting: 'quoteBaseFee' },
          expectedEn: 'quoteBaseFee cannot be negative',
          expectedEl: 'Η ρύθμιση quoteBaseFee δεν μπορεί να είναι αρνητική.',
        },
        {
          code: 'SETTING_WHOLE_CENTS',
          statusCode: 400,
          params: { setting: 'quoteBaseFee' },
          expectedEn: 'quoteBaseFee must be a whole number of cents',
          expectedEl: 'Η ρύθμιση quoteBaseFee πρέπει να είναι ακέραιος αριθμός λεπτών.',
        },
        {
          code: 'SETTING_WHOLE_NUMBER',
          statusCode: 400,
          params: { setting: 'reviewAnswerDays' },
          expectedEn: 'reviewAnswerDays must be a whole number',
          expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι ακέραιος αριθμός.',
        },
        {
          code: 'SETTING_ZERO_REFUSED',
          statusCode: 400,
          params: { setting: 'quoteExpirationMinutes' },
          expectedEn: 'quoteExpirationMinutes cannot be 0',
          expectedEl: 'Η ρύθμιση quoteExpirationMinutes δεν μπορεί να είναι 0.',
        },
        {
          code: 'SETTING_MIN',
          statusCode: 400,
          params: { setting: 'reviewAnswerDays', min: 1 },
          expectedEn: 'reviewAnswerDays must be 1 or more',
          expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι τουλάχιστον 1.',
        },
        {
          code: 'SETTING_MIN_OR_OFF',
          statusCode: 400,
          params: { setting: 'positionMaxAgeMinutes', min: 5 },
          expectedEn: 'positionMaxAgeMinutes must be 5 or more, or 0 to switch it off',
          expectedEl: 'Η ρύθμιση positionMaxAgeMinutes πρέπει να είναι τουλάχιστον 5, ή 0 για απενεργοποίηση.',
        },
        {
          code: 'SETTING_MAX',
          statusCode: 400,
          params: { setting: 'reviewAnswerDays', max: 14 },
          expectedEn: 'reviewAnswerDays must be 14 or less',
          expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι το πολύ 14.',
        },
      ]

      it.each(cases)(
        'words $code in both English and Greek and fills its params instead of returning raw message',
        ({ code, statusCode, params, expectedEn, expectedEl }) => {
          const err: ServerError = {
            statusCode,
            code,
            ...(params ? { params } : {}),
            message: rawMessage,
          }

          const textEn = serverErrorText(i18nEn, err)
          expect(textEn).toBe(expectedEn)
          expect(textEn).not.toBe(rawMessage)
          expect(textEn).not.toContain('{{')

          const textEl = serverErrorText(i18nEl, err)
          expect(textEl).toBe(expectedEl)
          expect(textEl).not.toBe(rawMessage)
          expect(textEl).not.toContain('{{')
        }
      )

      it('fills a numeric 0 param without dropping it as falsy', () => {
        const err: ServerError = {
          statusCode: 400,
          code: 'SETTING_MIN',
          params: { setting: 'feePercentageAmount', min: 0 },
          message: rawMessage,
        }

        expect(serverErrorText(i18nEn, err)).toBe('feePercentageAmount must be 0 or more')
        expect(serverErrorText(i18nEl, err)).toBe('Η ρύθμιση feePercentageAmount πρέπει να είναι τουλάχιστον 0.')
      })

      it('words SETTING_MAX and QUOTE_NO_COURIER even when the error carries no message field', () => {
        expect(
          serverErrorText(i18nEl, {
            statusCode: 400,
            code: 'SETTING_MAX',
            params: { setting: 'reviewAnswerDays', max: 14 },
          })
        ).toBe('Η ρύθμιση reviewAnswerDays πρέπει να είναι το πολύ 14.')

        expect(
          serverErrorText(i18nEl, {
            statusCode: 503,
            code: 'QUOTE_NO_COURIER',
          })
        ).toBe('Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.')
      })

      it('returns undefined when a SETTING_MAX refusal has no statusCode (dropped connection)', () => {
        expect(
          serverErrorText(i18nEl, {
            code: 'SETTING_MAX',
            params: { setting: 'reviewAnswerDays', max: 14 },
            message: 'reviewAnswerDays must be 14 or less',
          })
        ).toBeUndefined()
      })
    })
  })

  describe('renderServerText and interpolation formatting', () => {
    it('renders server.chat.REPORT_LINE in English and Greek with the translated issue reason (row 251)', () => {
      expect(hasServerText(i18nEn, 'server.chat.REPORT_LINE')).toBe(true)

      expect(renderServerText(i18nEn, 'server.chat.REPORT_LINE', { reason: 'OTHER' })).toBe('Reported: Other')
      expect(renderServerText(i18nEl, 'server.chat.REPORT_LINE', { reason: 'OTHER' })).toBe('Αναφορά: Άλλο')

      expect(renderServerText(i18nEn, 'server.chat.REPORT_LINE', { reason: 'WRONG_ADDRESS' })).toBe(
        'Reported: Wrong address'
      )
      expect(renderServerText(i18nEl, 'server.chat.REPORT_LINE', { reason: 'WRONG_ADDRESS' })).toBe(
        'Αναφορά: Λάθος διεύθυνση'
      )
    })
    it('formats ISO time with clock format into Athens time HH:mm', () => {
      // 2026-11-20 10:00 UTC = 12:00 in Athens
      const text = renderServerText(i18nEn, 'server.event.FOOD_READY', { at: '2026-11-20T10:00:00Z' })
      expect(text).toBe('Food ready at 12:00')
    })

    it('formats money format with currency symbol/code', () => {
      // Greek uses "3,50 €" (with non-breaking space), English uses "350 EUR (cents)" in the server template
      const textEl = renderServerText(i18nEl, 'server.event.COURIER_PAID_FOR_RETURN_TRIP', {
        courierId: 'c1',
        amount: 350,
        currency: 'EUR',
      })
      expect(textEl).toMatch(/3,50\s*€/)
    })

    it('formats list format with language-specific conjunction', () => {
      const textEn = renderServerText(i18nEn, 'server.event.SPLIT_REQUESTED', {
        count: 2,
        sizes: [
          { part: 'BOX', params: { size: 'MEDIUM' } },
          { part: 'BOX', params: { size: 'SMALL' } },
        ],
        splitId: 'split-1',
      })
      expect(textEn).toContain('Medium and Small')

      const textEl = renderServerText(i18nEl, 'server.event.SPLIT_REQUESTED', {
        count: 2,
        sizes: [
          { part: 'BOX', params: { size: 'MEDIUM' } },
          { part: 'BOX', params: { size: 'SMALL' } },
        ],
        splitId: 'split-1',
      })
      expect(textEl).toContain('Μεσαίο και Μικρό')
    })
  })

  describe('hasServerText', () => {
    it('returns true for existing server keys and false for missing ones', () => {
      expect(hasServerText(i18nEn, 'server.event.CREATED')).toBe(true)
      expect(hasServerText(i18nEn, 'server.event.NONEXISTENT')).toBe(false)
    })
  })

  // Row 262: while riders are skipped for an order, the no rider record says who is skipped and until when.
  // The expected sentences are the backend's own renderer's output for the same params
  // (opencourier-backend src/localization/translate.active.spec.ts, row 262), so this pins that the admin
  // renders the record exactly as the server words it.
  describe('Row 262: NO_COURIER_AVAILABLE_SKIPPING names each skipped rider and until when', () => {
    // 12:20 UTC on 13 Dec is 14:20 in Athens (winter, +2).
    const oneSkipped: EventPart[] = [{ part: 'SKIPPED_UNTIL', params: { courierId: 'c-1', until: '2026-12-13T12:20:00.000Z' } }]
    const threeSkipped: EventPart[] = [
      { part: 'SKIPPED_UNTIL', params: { courierId: 'c-1', until: '2026-12-13T12:20:00.000Z' } },
      { part: 'SKIPPED_UNTIL', params: { courierId: 'c-2', until: '2026-12-13T12:30:00.000Z' } },
      { part: 'SKIPPED_UNTIL', params: { courierId: 'c-3', until: '2026-12-13T12:40:00.000Z' } },
    ]
    const storedEnglish = 'Stored English of the record, ignored when the code is known'
    const skippingEvent = (skipped: EventPart[]): StoredEventText => ({
      message: storedEnglish,
      messageCode: 'NO_COURIER_AVAILABLE_SKIPPING',
      messageParams: { skipped },
      eventSource: 'OPENCOURIER',
    })

    it('one skipped rider: English and Greek name the rider and the end of the skip on Athens time', () => {
      const resultEn = eventMessageText(i18nEn, skippingEvent(oneSkipped))
      expect(resultEn.text).toBe(
        'No other rider free; not offered again to courier c-1 until 14:20. It is matched again when a rider is free or that time passes'
      )
      expect(resultEn.recordedInEnglish).toBe(false)

      const resultEl = eventMessageText(i18nEl, skippingEvent(oneSkipped))
      expect(resultEl.text).toBe(
        'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά στον διανομέα c-1 έως τις 14:20. Θα προταθεί ξανά μόλις βρεθεί διανομέας ή περάσει αυτή η ώρα'
      )
      expect(resultEl.recordedInEnglish).toBe(false)
    })

    it('three skipped riders are joined by the list word ("and" / "και"), each with their own time', () => {
      expect(eventMessageText(i18nEn, skippingEvent(threeSkipped)).text).toBe(
        'No other rider free; not offered again to courier c-1 until 14:20, courier c-2 until 14:30 and courier c-3 until 14:40. It is matched again when a rider is free or that time passes'
      )
      expect(eventMessageText(i18nEl, skippingEvent(threeSkipped)).text).toBe(
        'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά στον διανομέα c-1 έως τις 14:20, στον διανομέα c-2 έως τις 14:30 και στον διανομέα c-3 έως τις 14:40. Θα προταθεί ξανά μόλις βρεθεί διανομέας ή περάσει αυτή η ώρα'
      )
    })

    it('the end of the skip is read on Athens time in summer too (+3), never UTC or the raw ISO', () => {
      // 11:05 UTC on 13 Jul is 14:05 in Athens.
      const summer: EventPart[] = [{ part: 'SKIPPED_UNTIL', params: { courierId: 'c-9', until: '2026-07-13T11:05:00.000Z' } }]
      const textEn = eventMessageText(i18nEn, skippingEvent(summer)).text
      const textEl = eventMessageText(i18nEl, skippingEvent(summer)).text
      expect(textEn).toContain('courier c-9 until 14:05.')
      expect(textEl).toContain('στον διανομέα c-9 έως τις 14:05.')
      for (const text of [textEn, textEl]) {
        expect(text).not.toContain('11:05')
        expect(text).not.toContain('2026-07-13')
      }
    })

    it('the plain NO_COURIER_AVAILABLE sentence (nobody skipped) is unchanged in both languages', () => {
      const plain: StoredEventText = {
        message: storedEnglish,
        messageCode: 'NO_COURIER_AVAILABLE',
        messageParams: {},
        eventSource: 'OPENCOURIER',
      }
      expect(eventMessageText(i18nEn, plain).text).toBe(
        'No rider free; the delivery waits and is matched again when one is'
      )
      expect(eventMessageText(i18nEl, plain).text).toBe(
        'Κανένας διανομέας διαθέσιμος· η παραγγελία περιμένει και θα προταθεί ξανά μόλις βρεθεί κάποιος'
      )
    })
  })

  // Spec 0112 (AC-14, AC-21): WEATHER_SUPPLEMENT_ADDED event words and the refusal codes in both languages.
  describe('harsh weather supplement event and refusals (spec 0112, AC-14, AC-21)', () => {
    it.each([
      ['RAIN', 'rain', 'βροχή'],
      ['WIND', 'wind', 'άνεμος'],
      ['COLD_SNOW', 'cold or snow', 'κρύο ή χιόνι'],
      ['HEAT', 'heat', 'ζέστη'],
    ] as const)('renders WEATHER_SUPPLEMENT_ADDED for %s in English and Greek', (weather, enWord, elWord) => {
      const event: StoredEventText = {
        message: 'Stored English fallback that must be ignored',
        messageCode: 'WEATHER_SUPPLEMENT_ADDED',
        messageParams: { percent: 20, amount: 100, currency: 'EUR', weather },
        eventSource: 'OPENCOURIER',
      }

      const resEn = eventMessageText(i18nEn, event)
      expect(resEn.text).toBe(`Harsh weather supplement: 20%, €1.00 (${enWord})`)
      expect(resEn.recordedInEnglish).toBe(false)

      const resEl = eventMessageText(i18nEl, event)
      // Greek money uses Intl el-GR ("1,00 €" with non-breaking space).
      expect(resEl.text).toMatch(new RegExp(`^Προσαύξηση κακοκαιρίας: 20%, 1,00\\s*€ \\(${elWord}\\)$`))
      expect(resEl.recordedInEnglish).toBe(false)
    })

    it('renders WEATHER_SUPPLEMENT_ADDED_OTHER without brackets in both languages', () => {
      const event: StoredEventText = {
        message: 'Stored English fallback',
        messageCode: 'WEATHER_SUPPLEMENT_ADDED_OTHER',
        messageParams: { percent: 20, amount: 100, currency: 'EUR' },
        eventSource: 'OPENCOURIER',
      }

      expect(eventMessageText(i18nEn, event).text).toBe('Harsh weather supplement: 20%, €1.00')
      expect(eventMessageText(i18nEl, event).text).toMatch(/^Προσαύξηση κακοκαιρίας: 20%, 1,00\s*€$/)
    })

    it.each([
      [
        'WEATHER_SUPPLEMENT_PERCENT_NOT_SET',
        'Set the harsh weather percentage first.',
        'Ορίστε πρώτα το ποσοστό κακοκαιρίας.',
      ],
      [
        'WEATHER_SUPPLEMENT_ALREADY_ON',
        'The harsh weather supplement is already on.',
        'Η προσαύξηση κακοκαιρίας ισχύει ήδη.',
      ],
      [
        'WEATHER_SUPPLEMENT_ALREADY_OFF',
        'The harsh weather supplement is already off.',
        'Η προσαύξηση κακοκαιρίας έχει ήδη σταματήσει.',
      ],
      ['WEATHER_SUPPLEMENT_END_PAST', 'Pick an end time in the future.', 'Διαλέξτε ώρα λήξης στο μέλλον.'],
      [
        'WEATHER_SUPPLEMENT_NO_SUCH_TIME',
        "This time doesn't exist. Pick another.",
        'Αυτή η ώρα δεν υπάρχει. Διαλέξτε άλλη.',
      ],
    ])('renders refusal %s word for word from the spec table in both languages', (code, enText, elText) => {
      // serverErrorText requires a numeric statusCode (a dropped connection with no statusCode returns undefined).
      expect(serverErrorText(i18nEn, { code, statusCode: 400 })).toBe(enText)
      expect(serverErrorText(i18nEl, { code, statusCode: 400 })).toBe(elText)
    })
  })
})
