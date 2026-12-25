// Spec 0054 (row 47), AC-8: the completeness guard. It fails when a key is in one language and not
// the other, when a text is empty, when an event code has no template, or when a template names a
// value its code does not carry.
// Row 146: ADD_ON_JOINED copy consistency check against backend.
// Row 163: checks every copied server sentence and event code against the backend word for word.
import fs from 'fs'
import {
  assertBackendFilesExist,
  getBackendPaths,
  loadBackendSharedFile,
  warnBackendAbsentOnce,
} from '@/test-utils/backendCopies'
import { EVENT_MESSAGE_CODES, EVENT_PART_CODES } from '@/shared-types/event-messages'
import { EnumDeliveryStatus } from '@/shared-types/delivery-events'
import { NotificationEventType } from '@/shared-types/notification'
import { en } from './resources/en'
import { el } from './resources/el'

// Every leaf of a translation object as `a.b.c` -> text.
function leaves(node: unknown, prefix = ''): Map<string, unknown> {
  const found = new Map<string, unknown>()
  if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      const name = prefix ? `${prefix}.${key}` : key
      if (typeof value === 'object' && value !== null) {
        leaves(value, name).forEach((text, leaf) => {
          found.set(leaf, text)
        })
      } else {
        found.set(name, value)
      }
    }
  }
  return found
}

const placeholders = (text: string | undefined): string[] => {
  if (!text) return []
  const matches: string[] = []
  const re = /\{\{\s*(\w+)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match[1]) matches.push(match[1])
  }
  return matches
}

const nestedKeys = (text: string): string[] => {
  if (!text) return []
  const matches: string[] = []
  const re = /\$t\(([^)]*)\)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text)) !== null) {
    if (match[1]) matches.push(match[1])
  }
  return matches
}

// The skip rules and the backend loader are shared by every copy check (row 181); the skip rules are
// tested once, in src/test-utils/backendCopies.test.ts. The loader runs the backend's plain data files and
// fails naming the file if one makes a value import.

describe('Translations completeness (spec 0054, AC-8)', () => {
  const english = leaves(en)
  const greek = leaves(el)

  it('ensures both languages have the exact same set of translation keys', () => {
    expect(Array.from(greek.keys()).sort()).toEqual(Array.from(english.keys()).sort())
  })

  it('ensures no translation text is empty in either language', () => {
    const empty: string[] = []
    english.forEach((text, key) => {
      if (typeof text !== 'string' || text.trim() === '') empty.push(`en: ${key}`)
    })
    greek.forEach((text, key) => {
      if (typeof text !== 'string' || text.trim() === '') empty.push(`el: ${key}`)
    })
    expect(empty).toEqual([])
  })

  it('every event code in EVENT_MESSAGE_CODES has a template in server.event, and every template has a code', () => {
    expect(Object.keys(en.server.event).sort()).toEqual(Object.keys(EVENT_MESSAGE_CODES).sort())
    expect(Object.keys(el.server.event).sort()).toEqual(Object.keys(EVENT_MESSAGE_CODES).sort())
  })

  it('every event part in EVENT_PART_CODES has a template in server.eventPart, and every template has a part', () => {
    expect(Object.keys(en.server.eventPart).sort()).toEqual(Object.keys(EVENT_PART_CODES).sort())
    expect(Object.keys(el.server.eventPart).sort()).toEqual(Object.keys(EVENT_PART_CODES).sort())
  })

  it('each event and eventPart template uses only values its code carries', () => {
    const wrong: string[] = []
    const groups = [
      ['event', EVENT_MESSAGE_CODES],
      ['eventPart', EVENT_PART_CODES],
    ] as const

    for (const [group, codes] of groups) {
      for (const [code, params] of Object.entries(codes)) {
        const allowed = new Set<string>(params)
        for (const [language, file] of [
          ['en', en],
          ['el', el],
        ] as const) {
          const template = (file.server[group] as Record<string, string>)[code]
          for (const name of placeholders(template)) {
            if (!allowed.has(name)) {
              wrong.push(`${language} ${group}.${code}: {{${name}}}`)
            }
          }
        }
      }
    }
    expect(wrong).toEqual([])
  })

  it('every nested key points at a group that exists in both languages', () => {
    const missing: string[] = []
    const checkFile = (language: string, file: Map<string, unknown>) => {
      const keys = Array.from(file.keys())
      file.forEach((text, key) => {
        for (const nested of nestedKeys(String(text))) {
          const group = nested.split('.{{')[0] ?? nested
          const hasGroup = keys.some((leaf) => leaf.startsWith(`${group}.`))
          if (!hasGroup) missing.push(`${language} ${key} -> ${nested}`)
        }
      })
    }
    checkFile('en', english)
    checkFile('el', greek)
    expect(missing).toEqual([])
  })

  it('every EnumDeliveryStatus value has a translation in enums.deliveryStatus for both languages', () => {
    for (const status of Object.values(EnumDeliveryStatus)) {
      expect(en.enums.deliveryStatus).toHaveProperty(status)
      expect(el.enums.deliveryStatus).toHaveProperty(status)
      const enStatus = (en.enums.deliveryStatus as Record<string, string>)[status] ?? ''
      const elStatus = (el.enums.deliveryStatus as Record<string, string>)[status] ?? ''
      expect(enStatus.trim().length).toBeGreaterThan(0)
      expect(elStatus.trim().length).toBeGreaterThan(0)
    }
  })

  it('defines offerSkipMinutes label, help (each rider counted on their own / για τον καθένα χωριστά, not at least / τουλάχιστον, and 1 to 60 / 1 έως 60), and success note in en and el (rows 144, 148)', () => {
    // English
    expect(en.settings.labels.offerSkipMinutes).toBe(
      'Skip time after a rider leaves an order, in minutes'
    )
    expect(en.settings.offers.offerSkipHelp).not.toContain('at least')
    expect(en.settings.offers.offerSkipHelp).not.toContain('starts the time again')
    expect(en.settings.offers.offerSkipHelp).toContain('counted for each rider on their own')
    expect(en.settings.offers.offerSkipHelp).toContain('1 to 60')
    expect(en.settings.offers.offerSkipHelp).not.toContain('240')
    expect(en.settings.success.offerSkip).toBe(
      'The new skip time applies from the next skip.'
    )

    // Greek
    expect(el.settings.labels.offerSkipMinutes).toBe(
      'Χρόνος παράλειψης αφού ένας διανομέας αφήσει μια παραγγελία, σε λεπτά'
    )
    expect(el.settings.offers.offerSkipHelp).not.toContain('τουλάχιστον')
    expect(el.settings.offers.offerSkipHelp).not.toContain('ξεκινά τον χρόνο από την αρχή')
    expect(el.settings.offers.offerSkipHelp).toContain('μετρημένο για τον καθένα χωριστά')
    expect(el.settings.offers.offerSkipHelp).toContain('1 έως 60')
    expect(el.settings.offers.offerSkipHelp).not.toContain('240')
    expect(el.settings.success.offerSkip).toBe(
      'Ο νέος χρόνος παράλειψης ισχύει από την επόμενη παράλειψη.'
    )
  })

  describe('Row 144 review rulings: offer skip wording', () => {
    it('Minor 1: Greek help says the order is not offered again with προτείνεται and never uses δέχεται (row 144)', () => {
      // The Greek help says the order is not offered again (προτείνεται) and avoids
      // δέχεται (which means rider accepting).
      expect(el.settings.offers.offerSkipHelp).toContain('προτείνεται')
      expect(el.settings.offers.offerSkipHelp).not.toContain('δέχεται')
    })

    it('Minor 2: English and Greek help name all six ways onto skip list, count each rider on their own (row 148, dropping at least / τουλάχιστον and starts the time again), and success note is general (row 144)', () => {
      // English help names all six ways: decline, missed offer, hand back, leaving late restaurant, removal, reassignment
      expect(en.settings.offers.offerSkipHelp).toContain('declines')
      expect(en.settings.offers.offerSkipHelp).toContain('misses')
      expect(en.settings.offers.offerSkipHelp).toContain('hands an order back')
      expect(en.settings.offers.offerSkipHelp).toContain('leaves a late restaurant')
      expect(en.settings.offers.offerSkipHelp).toContain('is removed')
      expect(en.settings.offers.offerSkipHelp).toContain('is reassigned')
      expect(en.settings.offers.offerSkipHelp).not.toContain('at least')
      expect(en.settings.offers.offerSkipHelp).not.toContain('starts the time again')
      expect(en.settings.offers.offerSkipHelp).toContain('counted for each rider on their own')
      // English success note applies generally to any skip
      expect(en.settings.success.offerSkip).toContain('applies from the next skip')
      expect(en.settings.success.offerSkip).not.toContain('decline')

      // Greek help names all six ways: απορρίπτει, χάνει, επιστρέφει, φεύγει από κατάστημα που καθυστερεί, απομακρύνεται, αντικαθίσταται
      expect(el.settings.offers.offerSkipHelp).toContain('απορρίπτει')
      expect(el.settings.offers.offerSkipHelp).toContain('χάνει')
      expect(el.settings.offers.offerSkipHelp).toContain('επιστρέφει')
      expect(el.settings.offers.offerSkipHelp).toContain('φεύγει από κατάστημα που καθυστερεί')
      expect(el.settings.offers.offerSkipHelp).toContain('απομακρύνεται')
      expect(el.settings.offers.offerSkipHelp).toContain('αντικαθίσταται')
      expect(el.settings.offers.offerSkipHelp).not.toContain('τουλάχιστον')
      expect(el.settings.offers.offerSkipHelp).not.toContain('ξεκινά τον χρόνο από την αρχή')
      expect(el.settings.offers.offerSkipHelp).toContain('μετρημένο για τον καθένα χωριστά')
      // Greek success note applies generally to any skip
      expect(el.settings.success.offerSkip).toContain('από την επόμενη παράλειψη')
      expect(el.settings.success.offerSkip).not.toContain('απόρριψη')
    })

    it('Minor 3: unified name skip time / χρόνος παράλειψης across label, note, and card description in both languages (row 144)', () => {
      // English: label and success note use "skip time"; description mentions "skipped"
      expect(en.settings.labels.offerSkipMinutes.toLowerCase()).toContain('skip time')
      expect(en.settings.success.offerSkip.toLowerCase()).toContain('skip time')
      expect(en.settings.offers.description.toLowerCase()).toContain('skipped')

      // Greek: label and success note use "χρόνος παράλειψης"; description mentions "παραλείπεται"
      expect(el.settings.labels.offerSkipMinutes.toLowerCase()).toContain('χρόνος παράλειψης')
      expect(el.settings.success.offerSkip.toLowerCase()).toContain('χρόνος παράλειψης')
      expect(el.settings.offers.description).toContain('παραλείπεται')
    })

    it('states the range 1 to 60 in English and 1 έως 60 in Greek offerSkipHelp, not 240 (decision 144.3)', () => {
      // English help states range 1 to 60 minutes
      expect(en.settings.offers.offerSkipHelp).toContain('1 to 60')
      expect(en.settings.offers.offerSkipHelp).not.toContain('240')

      // Greek help states range 1 έως 60 minutes
      expect(el.settings.offers.offerSkipHelp).toContain('1 έως 60')
      expect(el.settings.offers.offerSkipHelp).not.toContain('240')
    })
  })

  describe('Row 146: ADD_ON_JOINED translations and backend copy consistency', () => {
    it('defines eventType.ADD_ON_JOINED in English and Greek (row 146)', () => {
      expect(en.deliveries.eventType.ADD_ON_JOINED).toBe('One more order added')
      expect(el.deliveries.eventType.ADD_ON_JOINED).toBe('Προστέθηκε μία ακόμα παραγγελία')
    })

    it('defines server.event.ADD_ON_JOINED sentence in English and Greek naming {{addOnId}} and {{courierId}} (row 146)', () => {
      expect(en.server.event.ADD_ON_JOINED).toContain('{{addOnId}}')
      expect(en.server.event.ADD_ON_JOINED).toContain('{{courierId}}')
      expect(el.server.event.ADD_ON_JOINED).toContain('{{addOnId}}')
      expect(el.server.event.ADD_ON_JOINED).toContain('{{courierId}}')
    })

    it('ensures Greek no longer says "μεταφέρει" and English no longer says "carries both" (row 146)', () => {
      // Both untrue before pickup; replaced with "has taken both" / "έχει αναλάβει και τις δύο"
      expect(en.server.event.ADD_ON_JOINED).not.toContain('carries both')
      expect(el.server.event.ADD_ON_JOINED).not.toContain('μεταφέρει')
    })

    it('ensures server.event.ADD_ON_JOINED includes both {{addOnId}} and {{courierId}} placeholders in both languages (row 146)', () => {
      expect(placeholders(en.server.event.ADD_ON_JOINED)).toEqual(
        expect.arrayContaining(['addOnId', 'courierId'])
      )
      expect(placeholders(el.server.event.ADD_ON_JOINED)).toEqual(
        expect.arrayContaining(['addOnId', 'courierId'])
      )
    })

    const backendPaths = getBackendPaths()

    if (backendPaths.shouldSkip) {
      warnBackendAbsentOnce(backendPaths.backendDir, 'ADD_ON_JOINED backend copy consistency check')
    }

    const itBackendCopy = backendPaths.shouldSkip ? it.skip : it

    itBackendCopy('verifies copies stay identical to the backend when backend repo is present (row 146 copy check)', () => {
      assertBackendFilesExist(backendPaths, {
        'localization file en.ts': backendPaths.backendEnPath,
        'localization file el.ts': backendPaths.backendElPath,
        'event messages file': backendPaths.backendMessagesPath,
      })

      const backendEnContent = fs.readFileSync(backendPaths.backendEnPath, 'utf-8')
      const backendElContent = fs.readFileSync(backendPaths.backendElPath, 'utf-8')
      const backendMessagesContent = fs.readFileSync(backendPaths.backendMessagesPath, 'utf-8')

      // Extract backend message code params: ADD_ON_JOINED: ['courierId', 'addOnId'],
      const backendCodeMatch = backendMessagesContent.match(/ADD_ON_JOINED:\s*\[([^\]]+)\]/)
      expect(backendCodeMatch).not.toBeNull()
      const backendParams = (backendCodeMatch?.[1] ?? '')
        .split(',')
        .map((s) => s.trim().replace(/['"]/g, ''))
      expect(EVENT_MESSAGE_CODES.ADD_ON_JOINED).toEqual(backendParams)

      // Extract backend sentences
      const backendEnSentenceMatch = backendEnContent.match(/ADD_ON_JOINED:\s*'([^']+)'/)
      expect(backendEnSentenceMatch).not.toBeNull()
      expect(en.server.event.ADD_ON_JOINED).toBe((backendEnSentenceMatch?.[1] ?? ''))

      const backendElSentenceMatch = backendElContent.match(/ADD_ON_JOINED:\s*\n?\s*'([^']+)'/)
      expect(backendElSentenceMatch).not.toBeNull()
      expect(el.server.event.ADD_ON_JOINED).toBe((backendElSentenceMatch?.[1] ?? ''))
    })
  })

  describe('Row 147: stackPairBlockMinutes translations and auto-accept stacking help', () => {
    it('defines stackPairBlockMinutes label and pairBlockHelp in en and el (row 147)', () => {
      // English label and help
      expect(en.settings.labels.stackPairBlockMinutes).toBe(
        'Minutes before a turned down pair can be offered together again'
      )
      expect(en.settings.twoOrders.pairBlockHelp).toContain('0 to 60')
      expect(en.settings.twoOrders.pairBlockHelp).toContain(
        '0: the same pair can go to another rider at once'
      )
      expect(en.settings.twoOrders.pairBlockHelp).toContain(
        'The rider who declined is kept away by the skip time either way'
      )
      expect(en.settings.twoOrders.pairBlockHelp.toLowerCase()).toContain('skip time')

      // Greek label and help
      expect(el.settings.labels.stackPairBlockMinutes).toBe(
        'Λεπτά πριν ένα ζευγάρι που απορρίφθηκε ξαναπροταθεί μαζί'
      )
      expect(el.settings.twoOrders.pairBlockHelp).toContain('0 έως 60')
      expect(el.settings.twoOrders.pairBlockHelp).toContain(
        '0: το ίδιο ζευγάρι μπορεί να πάει αμέσως σε άλλον διανομέα'
      )
      expect(el.settings.twoOrders.pairBlockHelp).toContain(
        'Τον διανομέα που το απέρριψε τον κρατά μακριά ο χρόνος παράλειψης σε κάθε περίπτωση'
      )
      expect(el.settings.twoOrders.pairBlockHelp).toContain('χρόνος παράλειψης')
    })

    it('ensures stacking help in en and el reflects auto-accept pairs and no longer says the phone never accepts a pair by itself (row 128 / row 147)', () => {
      // English: phone never accepts a pair by itself was removed in row 147 review fix;
      // auto accept rule from row 128 is explained instead.
      expect(en.settings.twoOrders.stackingHelp).not.toContain(
        'the phone never accepts a pair by itself'
      )
      expect(en.settings.twoOrders.stackingHelp).not.toContain(
        'phone never accepts a pair by itself'
      )
      expect(en.settings.twoOrders.stackingHelp).toContain(
        'a rider on auto accept takes it like a single order'
      )

      // Greek: removed "το κινητό δεν το δέχεται ποτέ μόνο του"; added auto accept explanation
      expect(el.settings.twoOrders.stackingHelp).not.toContain(
        'το κινητό δεν το δέχεται ποτέ μόνο του'
      )
      expect(el.settings.twoOrders.stackingHelp).toContain(
        'με αυτόματη αποδοχή το κινητό το δέχεται όπως μία μόνο παραγγελία'
      )
    })

    it('ensures Two orders card description exists in en and el', () => {
      expect(en.settings.twoOrders.description).toBe(
        'Whether one rider may be offered two orders at once, and within which limits.'
      )
      expect(el.settings.twoOrders.description).toBe(
        'Αν ένας διανομέας μπορεί να πάρει πρόταση για δύο παραγγελίες μαζί, και με ποια όρια.'
      )
    })
  })

  describe('Row 148: Each rider is skipped for exactly the co-op\'s time (offerSkipHelp wording)', () => {
    it('English offerSkipHelp drops "at least", no longer says each new skip starts the time again, and says time is counted for each rider on their own', () => {
      // Must drop 'at least'
      expect(en.settings.offers.offerSkipHelp).not.toContain('at least')

      // Must no longer say each new skip starts the time again
      expect(en.settings.offers.offerSkipHelp).not.toContain('starts the time again')
      expect(en.settings.offers.offerSkipHelp).not.toContain(
        'Each new skip on the order starts the time again'
      )

      // Must say the time is counted for each rider on their own
      expect(en.settings.offers.offerSkipHelp).toContain(
        'counted for each rider on their own'
      )

      // Pin exact complete text
      expect(en.settings.offers.offerSkipHelp).toBe(
        'Whole minutes, 1 to 60. A rider who declines or misses an offer, hands an order back, leaves a late restaurant, is removed or is reassigned is not offered that order again for this long, counted for each rider on their own. Other riders can still be offered it.'
      )
    })

    it('Greek offerSkipHelp drops "τουλάχιστον", no longer says each new skip starts the time again, and says time is counted for each rider on their own', () => {
      // Must drop 'τουλάχιστον'
      expect(el.settings.offers.offerSkipHelp).not.toContain('τουλάχιστον')

      // Must no longer say each new skip starts the time again
      expect(el.settings.offers.offerSkipHelp).not.toContain('ξεκινά τον χρόνο από την αρχή')
      expect(el.settings.offers.offerSkipHelp).not.toContain(
        'Κάθε νέα παράλειψη ξεκινά τον χρόνο από την αρχή'
      )

      // Must say the time is counted for each rider on their own
      expect(el.settings.offers.offerSkipHelp).toContain(
        'μετρημένο για τον καθένα χωριστά'
      )

      // Pin exact complete text
      expect(el.settings.offers.offerSkipHelp).toBe(
        'Ακέραια λεπτά, 1 έως 60. Σε διανομέα που απορρίπτει ή χάνει μια πρόταση, επιστρέφει μια παραγγελία, φεύγει από κατάστημα που καθυστερεί, απομακρύνεται ή αντικαθίσταται, η παραγγελία δεν του προτείνεται ξανά για τόσο, μετρημένο για τον καθένα χωριστά. Οι άλλοι διανομείς μπορούν να την πάρουν.'
      )
    })
  })

  describe('Row 179: One true label for the STATIC matcher', () => {
    it('defines honest matcher copy and enum label in English (row 179)', () => {
      expect(en.enums.courierMatcherType.STATIC).toBe('Fixed test courier')
      expect(en.settings.matcher.STATIC.title).toBe('Fixed test courier')
      expect(en.settings.matcher.STATIC.description).toBe(
        'Every delivery is offered to one test rider set in the code, free or not. Testing only.'
      )
      // One true label: enum label and card title match
      expect(en.enums.courierMatcherType.STATIC).toBe(en.settings.matcher.STATIC.title)
      // Must not claim assignment by hand or the override
      expect(en.settings.matcher.STATIC.description.toLowerCase()).not.toContain('by hand')
      expect(en.settings.matcher.STATIC.description.toLowerCase()).not.toContain('override')
      // Must state what it does (test rider, testing)
      expect(en.settings.matcher.STATIC.description.toLowerCase()).toContain('test rider')
      expect(en.settings.matcher.STATIC.description.toLowerCase()).toContain('testing')
    })

    it('defines honest matcher copy and enum label in Greek (row 179)', () => {
      expect(el.enums.courierMatcherType.STATIC).toBe('Διανομέας δοκιμών')
      expect(el.settings.matcher.STATIC.title).toBe('Διανομέας δοκιμών')
      expect(el.settings.matcher.STATIC.description).toBe(
        'Κάθε παραγγελία προτείνεται σε έναν διανομέα δοκιμών ορισμένο στον κώδικα, ελεύθερο ή όχι. Μόνο για δοκιμές.'
      )
      // One true label: enum label and card title match
      expect(el.enums.courierMatcherType.STATIC).toBe(el.settings.matcher.STATIC.title)
      // Must not claim assignment by hand or the override
      expect(el.settings.matcher.STATIC.description).not.toContain('με το χέρι')
      expect(el.settings.matcher.STATIC.description).not.toContain('παράκαμψη')
      // Must state what it does (διανομέα δοκιμών, δοκιμές)
      expect(el.settings.matcher.STATIC.description).toContain('διανομέα δοκιμών')
      expect(el.settings.matcher.STATIC.description).toContain('δοκιμές')
    })

    it('uses the one true label in add-on offers help and offer reasons strategy in both languages', () => {
      expect(en.settings.twoOrders.addOnHelp).toContain('Never while the matcher is "Fixed test courier".')
      expect(en.settings.twoOrders.addOnHelp).not.toContain('Fixed courier (the override)')
      expect(el.settings.twoOrders.addOnHelp).toContain('Ποτέ όσο η ανάθεση είναι «Διανομέας δοκιμών».')
      expect(el.settings.twoOrders.addOnHelp).not.toContain('Σταθερός διανομέας (η παράκαμψη)')

      expect(en.deliveries.offerReasons.strategy.STATIC).toBe('Fixed test courier')
      expect(el.deliveries.offerReasons.strategy.STATIC).toBe('Διανομέας δοκιμών')
    })
  })

  describe('Row 163: Every copied server sentence is checked against the backend', () => {
    const backendPaths = getBackendPaths()

    if (backendPaths.shouldSkip) {
      warnBackendAbsentOnce(backendPaths.backendDir, 'server sentence copy consistency checks')
    }

    const itRow163 = backendPaths.shouldSkip ? it.skip : it

    itRow163('ensures backend directory and localization files exist', () => {
      assertBackendFilesExist(backendPaths, {
        'localization file en.ts': backendPaths.backendEnPath,
        'localization file el.ts': backendPaths.backendElPath,
        'event messages file': backendPaths.backendMessagesPath,
      })
    })

    itRow163('ensures backend and app define the exact same set of server groups', () => {
      const { backendEnPath, backendElPath } = getBackendPaths()
      const backendEnModule = loadBackendSharedFile<{ en: { server: Record<string, unknown> } }>(backendEnPath)
      const backendElModule = loadBackendSharedFile<{ el: { server: Record<string, unknown> } }>(backendElPath)

      const expectedEnGroups = Object.keys(backendEnModule.en.server).sort()
      const expectedElGroups = Object.keys(backendElModule.el.server).sort()

      expect(Object.keys(en.server).sort()).toEqual(expectedEnGroups)
      expect(Object.keys(el.server).sort()).toEqual(expectedElGroups)
    })

    itRow163('compares every copied English server sentence with the backend word for word', () => {
      const { backendEnPath } = getBackendPaths()
      const backendEnModule = loadBackendSharedFile<{ en: { server: Record<string, unknown> } }>(backendEnPath)
      const backendServer = backendEnModule.en.server

      const backendLeaves = leaves(backendServer)
      const appLeaves = leaves(en.server)

      const backendKeys = Array.from(backendLeaves.keys()).sort()
      const appKeys = Array.from(appLeaves.keys()).sort()

      const missingInApp = backendKeys.filter((k) => !appLeaves.has(k))
      const extraInApp = appKeys.filter((k) => !backendLeaves.has(k))
      const mismatches: { code: string; backend: unknown; app: unknown }[] = []

      for (const key of backendKeys) {
        if (appLeaves.has(key)) {
          const bVal = backendLeaves.get(key)
          const aVal = appLeaves.get(key)
          if (bVal !== aVal) {
            mismatches.push({ code: key, backend: bVal, app: aVal })
          }
        }
      }

      expect(missingInApp).toEqual([])
      expect(extraInApp).toEqual([])
      expect(mismatches).toEqual([])
    })

    itRow163('compares every copied Greek server sentence with the backend word for word', () => {
      const { backendElPath } = getBackendPaths()
      const backendElModule = loadBackendSharedFile<{ el: { server: Record<string, unknown> } }>(backendElPath)
      const backendServer = backendElModule.el.server

      const backendLeaves = leaves(backendServer)
      const appLeaves = leaves(el.server)

      const backendKeys = Array.from(backendLeaves.keys()).sort()
      const appKeys = Array.from(appLeaves.keys()).sort()

      const missingInApp = backendKeys.filter((k) => !appLeaves.has(k))
      const extraInApp = appKeys.filter((k) => !backendLeaves.has(k))
      const mismatches: { code: string; backend: unknown; app: unknown }[] = []

      for (const key of backendKeys) {
        if (appLeaves.has(key)) {
          const bVal = backendLeaves.get(key)
          const aVal = appLeaves.get(key)
          if (bVal !== aVal) {
            mismatches.push({ code: key, backend: bVal, app: aVal })
          }
        }
      }

      expect(missingInApp).toEqual([])
      expect(extraInApp).toEqual([])
      expect(mismatches).toEqual([])
    })

    const copiedGroups = ['event', 'eventPart', 'enum', 'error', 'notice', 'board', 'mail'] as const

    for (const group of copiedGroups) {
      itRow163(`matches English server.${group} sentences word for word with backend`, () => {
        const { backendEnPath } = getBackendPaths()
        const backendEnModule = loadBackendSharedFile<{ en: { server: Record<string, unknown> } }>(backendEnPath)
        const backendGroup = backendEnModule.en.server[group]
        const appGroup = (en.server as Record<string, unknown>)[group]

        const backendLeaves = leaves(backendGroup)
        const appLeaves = leaves(appGroup || {})

        const missingInApp = Array.from(backendLeaves.keys()).filter((k) => !appLeaves.has(k))
        const extraInApp = Array.from(appLeaves.keys()).filter((k) => !backendLeaves.has(k))
        const mismatches: { code: string; backend: unknown; app: unknown }[] = []

        for (const [key, bVal] of Array.from(backendLeaves)) {
          if (appLeaves.has(key)) {
            const aVal = appLeaves.get(key)
            if (bVal !== aVal) {
              mismatches.push({ code: key, backend: bVal, app: aVal })
            }
          }
        }

        expect(missingInApp).toEqual([])
        expect(extraInApp).toEqual([])
        expect(mismatches).toEqual([])
        expect(appGroup).toEqual(backendGroup)
      })

      itRow163(`matches Greek server.${group} sentences word for word with backend`, () => {
        const { backendElPath } = getBackendPaths()
        const backendElModule = loadBackendSharedFile<{ el: { server: Record<string, unknown> } }>(backendElPath)
        const backendGroup = backendElModule.el.server[group]
        const appGroup = (el.server as Record<string, unknown>)[group]

        const backendLeaves = leaves(backendGroup)
        const appLeaves = leaves(appGroup || {})

        const missingInApp = Array.from(backendLeaves.keys()).filter((k) => !appLeaves.has(k))
        const extraInApp = Array.from(appLeaves.keys()).filter((k) => !backendLeaves.has(k))
        const mismatches: { code: string; backend: unknown; app: unknown }[] = []

        for (const [key, bVal] of Array.from(backendLeaves)) {
          if (appLeaves.has(key)) {
            const aVal = appLeaves.get(key)
            if (bVal !== aVal) {
              mismatches.push({ code: key, backend: bVal, app: aVal })
            }
          }
        }

        expect(missingInApp).toEqual([])
        expect(extraInApp).toEqual([])
        expect(mismatches).toEqual([])
        expect(appGroup).toEqual(backendGroup)
      })
    }

    itRow163('ensures EVENT_MESSAGE_CODES and EVENT_PART_CODES match the backend exactly', () => {
      const { backendMessagesPath } = getBackendPaths()
      const backendMsgModule = loadBackendSharedFile<{
        EVENT_MESSAGE_CODES: Record<string, readonly string[]>
        EVENT_PART_CODES: Record<string, readonly string[]>
      }>(backendMessagesPath)

      // EVENT_MESSAGE_CODES
      const backendMsgCodes = Object.keys(backendMsgModule.EVENT_MESSAGE_CODES).sort()
      const appMsgCodes = Object.keys(EVENT_MESSAGE_CODES).sort()

      const missingMsgCodes = backendMsgCodes.filter((c) => !(c in EVENT_MESSAGE_CODES))
      const extraMsgCodes = appMsgCodes.filter((c) => !(c in backendMsgModule.EVENT_MESSAGE_CODES))
      const msgParamMismatches: { code: string; backend: readonly string[] | undefined; app: readonly string[] | undefined }[] = []

      for (const code of backendMsgCodes) {
        if (code in EVENT_MESSAGE_CODES) {
          const bParams = backendMsgModule.EVENT_MESSAGE_CODES[code]
          const aParams = EVENT_MESSAGE_CODES[code as keyof typeof EVENT_MESSAGE_CODES]
          if (JSON.stringify(bParams) !== JSON.stringify(aParams)) {
            msgParamMismatches.push({ code, backend: bParams, app: aParams })
          }
        }
      }

      expect(missingMsgCodes).toEqual([])
      expect(extraMsgCodes).toEqual([])
      expect(msgParamMismatches).toEqual([])
      expect(EVENT_MESSAGE_CODES).toEqual(backendMsgModule.EVENT_MESSAGE_CODES)

      // EVENT_PART_CODES
      const backendPartCodes = Object.keys(backendMsgModule.EVENT_PART_CODES).sort()
      const appPartCodes = Object.keys(EVENT_PART_CODES).sort()

      const missingPartCodes = backendPartCodes.filter((c) => !(c in EVENT_PART_CODES))
      const extraPartCodes = appPartCodes.filter((c) => !(c in backendMsgModule.EVENT_PART_CODES))
      const partParamMismatches: { code: string; backend: readonly string[] | undefined; app: readonly string[] | undefined }[] = []

      for (const code of backendPartCodes) {
        if (code in EVENT_PART_CODES) {
          const bParams = backendMsgModule.EVENT_PART_CODES[code]
          const aParams = EVENT_PART_CODES[code as keyof typeof EVENT_PART_CODES]
          if (JSON.stringify(bParams) !== JSON.stringify(aParams)) {
            partParamMismatches.push({ code, backend: bParams, app: aParams })
          }
        }
      }

      expect(missingPartCodes).toEqual([])
      expect(extraPartCodes).toEqual([])
      expect(partParamMismatches).toEqual([])
      expect(EVENT_PART_CODES).toEqual(backendMsgModule.EVENT_PART_CODES)
    })

    it('defines Spec 0069 (AC-7) RIDER_HAS_JOB and STUCK_OFFER* templates in both languages', () => {
      expect(en.server.error.RIDER_HAS_JOB).toBe(
        'This rider has a job in progress, so they are not set Offline.'
      )
      expect(el.server.error.RIDER_HAS_JOB).toBe(
        'Ο διανομέας έχει διανομή σε εξέλιξη, οπότε δεν ορίζεται εκτός σύνδεσης.'
      )
      expect(en.server.board.STUCK_OFFER).toBe('Stuck offer: {{rider}} has not answered')
      expect(el.server.board.STUCK_OFFER).toBe('Κολλημένη πρόταση: {{rider}}, χωρίς απάντηση')
      expect(en.server.board.STUCK_OFFER_PAIR).toBe(
        'Stuck offer: {{rider}} has not answered, together with {{otherOrder}}'
      )
      expect(el.server.board.STUCK_OFFER_PAIR).toBe(
        'Κολλημένη πρόταση: {{rider}}, μαζί με την παραγγελία {{otherOrder}}, χωρίς απάντηση'
      )
      expect(en.server.board.STUCK_OFFER_ADD_ON).toBe(
        'Stuck offer: {{rider}} has not answered, one more order with {{job}}'
      )
      expect(el.server.board.STUCK_OFFER_ADD_ON).toBe(
        'Κολλημένη πρόταση: {{rider}}, μία ακόμα παραγγελία με την παραγγελία {{job}}, χωρίς απάντηση'
      )
    })
  })

  // Row 262: the no rider record while riders are skipped for the order. Its code and part are copied from the
  // backend word for word; this pins the copies and compares these four entries with the backend's own files.
  describe('Row 262: NO_COURIER_AVAILABLE_SKIPPING and SKIPPED_UNTIL copied word for word', () => {
    it('pins the code and part params, and the English and Greek templates', () => {
      expect(EVENT_MESSAGE_CODES.NO_COURIER_AVAILABLE_SKIPPING).toEqual(['skipped'])
      expect(EVENT_PART_CODES.SKIPPED_UNTIL).toEqual(['courierId', 'until'])
      // The plain code keeps no params, so an older record still renders as before.
      expect(EVENT_MESSAGE_CODES.NO_COURIER_AVAILABLE).toEqual([])

      expect(en.server.event.NO_COURIER_AVAILABLE_SKIPPING).toBe(
        'No other rider free; not offered again to {{skipped, list}}. It is matched again when a rider is free or that time passes'
      )
      expect(el.server.event.NO_COURIER_AVAILABLE_SKIPPING).toBe(
        'Κανένας άλλος διανομέας διαθέσιμος· δεν προτείνεται ξανά {{skipped, list}}. Θα προταθεί ξανά μόλις βρεθεί διανομέας ή περάσει αυτή η ώρα'
      )
      expect(en.server.eventPart.SKIPPED_UNTIL).toBe('courier {{courierId}} until {{until, clock}}')
      expect(el.server.eventPart.SKIPPED_UNTIL).toBe('στον διανομέα {{courierId}} έως τις {{until, clock}}')
    })

    const backendPaths = getBackendPaths()
    if (backendPaths.shouldSkip) {
      warnBackendAbsentOnce(backendPaths.backendDir, 'row 262 copy check')
    }
    const itRow262 = backendPaths.shouldSkip ? it.skip : it

    itRow262('the code, the part and both languages\' templates equal the backend\'s, word for word', () => {
      assertBackendFilesExist(backendPaths, {
        'localization file en.ts': backendPaths.backendEnPath,
        'localization file el.ts': backendPaths.backendElPath,
        'event messages file': backendPaths.backendMessagesPath,
      })
      type ServerFile = { server: { event: Record<string, string>; eventPart: Record<string, string> } }
      const backendEn = loadBackendSharedFile<{ en: ServerFile }>(backendPaths.backendEnPath).en.server
      const backendEl = loadBackendSharedFile<{ el: ServerFile }>(backendPaths.backendElPath).el.server
      const backendCodes = loadBackendSharedFile<{
        EVENT_MESSAGE_CODES: Record<string, readonly string[]>
        EVENT_PART_CODES: Record<string, readonly string[]>
      }>(backendPaths.backendMessagesPath)

      // The backend must have them at all (a missing key would compare undefined with undefined elsewhere).
      expect(backendCodes.EVENT_MESSAGE_CODES.NO_COURIER_AVAILABLE_SKIPPING).toBeDefined()
      expect(backendCodes.EVENT_PART_CODES.SKIPPED_UNTIL).toBeDefined()

      expect([...EVENT_MESSAGE_CODES.NO_COURIER_AVAILABLE_SKIPPING]).toEqual([
        ...(backendCodes.EVENT_MESSAGE_CODES.NO_COURIER_AVAILABLE_SKIPPING ?? []),
      ])
      expect([...EVENT_PART_CODES.SKIPPED_UNTIL]).toEqual([...(backendCodes.EVENT_PART_CODES.SKIPPED_UNTIL ?? [])])
      expect(en.server.event.NO_COURIER_AVAILABLE_SKIPPING).toBe(backendEn.event.NO_COURIER_AVAILABLE_SKIPPING)
      expect(el.server.event.NO_COURIER_AVAILABLE_SKIPPING).toBe(backendEl.event.NO_COURIER_AVAILABLE_SKIPPING)
      expect(en.server.eventPart.SKIPPED_UNTIL).toBe(backendEn.eventPart.SKIPPED_UNTIL)
      expect(el.server.eventPart.SKIPPED_UNTIL).toBe(backendEl.eventPart.SKIPPED_UNTIL)
    })
  })
})

// Row 267 (spec 0075, AC-2): deciding a complaint is refused with one of three coded sentences, shown from
// adminweb's own copy, so each copy must be the backend's word for word in both languages, and the old
// COMPLAINT_OUTCOME_LENGTH ("the outcome") must be gone. The generic Row 163 checks above go red for any
// other row's missing code, so this block names only this row's codes.
describe('Row 267: the complaint finding sentences are copied word for word', () => {
  const SENTENCES = [
    ['COMPLAINT_FINDING', 'COMPLAINT_FINDING_MESSAGE', 'Choose a finding.', 'Επιλέξτε εύρημα.'],
    [
      'COMPLAINT_UPHELD_NOTE',
      'COMPLAINT_UPHELD_NOTE_MESSAGE',
      'An upheld complaint needs a note saying why.',
      'Μια βάσιμη καταγγελία χρειάζεται σημείωμα με την αιτία.',
    ],
    [
      'COMPLAINT_NOTE_LENGTH',
      'COMPLAINT_NOTE_MESSAGE',
      'Write the note in 1 to 1000 characters.',
      'Γράψτε το σημείωμα σε 1 έως 1000 χαρακτήρες.',
    ],
  ] as const

  it.each(SENTENCES)('adminweb words %s as the spec gives it, in English and in Greek', (code, _constant, english, greek) => {
    expect((en.server.error as Record<string, string>)[code]).toBe(english)
    expect((el.server.error as Record<string, string>)[code]).toBe(greek)
  })

  it('the old COMPLAINT_OUTCOME_LENGTH is gone from both languages', () => {
    expect(Object.keys(en.server.error)).not.toContain('COMPLAINT_OUTCOME_LENGTH')
    expect(Object.keys(el.server.error)).not.toContain('COMPLAINT_OUTCOME_LENGTH')
  })

  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 267 complaint finding sentence check')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  itBackend.each(SENTENCES)("%s is the backend's own, word for word, in both languages", (code) => {
    const backendEn = loadBackendSharedFile<{ en: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendEnPath,
    )
    const backendEl = loadBackendSharedFile<{ el: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendElPath,
    )
    expect(backendEn.en.server.error[code]).toBeDefined()
    expect((en.server.error as Record<string, string>)[code]).toBe(backendEn.en.server.error[code])
    expect((el.server.error as Record<string, string>)[code]).toBe(backendEl.el.server.error[code])
  })

  itBackend.each(SENTENCES)('%s: the English is the very sentence the backend throws (%s)', (code, constant) => {
    const source = fs.readFileSync(`${backendPaths.backendDir}/src/domains/complaint/complaint-rules.ts`, 'utf8')
    const thrown = new RegExp(`${constant}\\s*=\\s*'([^']*)'`).exec(source)?.[1]
    expect(thrown).toBe((en.server.error as Record<string, string>)[code])
  })
})

// Row 269: an admin's change of a rider's emergency phone to a number without + and the country code is refused with
// the server's EMERGENCY_PHONE_NOT_INTERNATIONAL sentence. Adminweb shows it from its own copy, so the copy must be the
// backend's word for word, in both languages. The generic Row 163 checks above go red for any other row's missing code,
// so this one names only this code and stays meaningful while other rows are unmerged.
describe('Row 269: EMERGENCY_PHONE_NOT_INTERNATIONAL is copied word for word', () => {
  const ENGLISH = 'Write the number with + and the country code, for example +30 691 234 5678.'
  const GREEK = 'Γράψτε τον αριθμό με + και τον κωδικό χώρας, για παράδειγμα +30 691 234 5678.'

  it('adminweb has the sentence in English and in Greek', () => {
    expect(en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(ENGLISH)
    expect(el.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(GREEK)
  })

  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 269 emergency phone sentence check')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  itBackend("the English and the Greek are the backend's own, word for word", () => {
    const backendEn = loadBackendSharedFile<{ en: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendEnPath,
    )
    const backendEl = loadBackendSharedFile<{ el: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendElPath,
    )

    expect(backendEn.en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(ENGLISH)
    expect(backendEl.el.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(GREEK)
    expect(en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(
      backendEn.en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL,
    )
    expect(el.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL).toBe(
      backendEl.el.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL,
    )
  })

  itBackend('the English is the very sentence the backend throws (its English fallback)', () => {
    // The refusal's message is the constant in emergency-contact-phone.ts; read as text, since that file is not data only.
    const source = fs.readFileSync(
      `${backendPaths.backendDir}/src/domains/courier/emergency-contact-phone.ts`,
      'utf8',
    )
    const thrown = /EMERGENCY_PHONE_NOT_INTERNATIONAL_MESSAGE\s*=\s*'([^']*)'/.exec(source)?.[1]
    expect(thrown).toBe(en.server.error.EMERGENCY_PHONE_NOT_INTERNATIONAL)
  })
})

// Spec 0079: the six refusals of the webhook routes are shown from adminweb's own copy, so each must be the backend's
// word for word in both languages. Like row 269's block, this one names only these codes, so it stays meaningful while
// another row's generic Row 163 difference is red. The card and dialog words must exist in both languages too.
describe('Spec 0079: the webhook refusals are copied word for word, and the new words exist in both languages', () => {
  const CODES = [
    'WEBHOOK_ADDRESS_INVALID',
    'WEBHOOK_ADDRESS_NOT_HTTPS',
    'WEBHOOK_ADDRESS_MISSING',
    'WEBHOOK_SIGNING_UNAVAILABLE',
    'WEBHOOK_MESSAGE_NOT_FOUND',
    'WEBHOOK_MESSAGE_NOT_GIVEN_UP',
    // Row 412.
    'WEBHOOK_ADDRESS_NOT_PUBLIC',
  ] as const
  const enErrors = en.server.error as Record<string, unknown>
  const elErrors = el.server.error as Record<string, unknown>

  it.each(CODES)('%s has a sentence in English and in Greek', (code) => {
    expect(typeof enErrors[code]).toBe('string')
    expect(typeof elErrors[code]).toBe('string')
    expect((enErrors[code] as string).trim()).not.toBe('')
    expect((elErrors[code] as string).trim()).not.toBe('')
    expect(elErrors[code]).not.toBe(enErrors[code])
  })

  it('every new partners.webhook, deliveries.webhook and privacy job key exists, non empty, in both languages', () => {
    const enLeaves = leaves(en)
    const elLeaves = leaves(el)
    const newKeys = Array.from(enLeaves.keys()).filter(
      (key) =>
        key.startsWith('partners.webhook.') ||
        key.startsWith('deliveries.webhook.') ||
        key === 'privacy.jobs.name.partner-webhook-message-retention'
    )
    // The card's and dialog's words, the order card's, and the Privacy job's name.
    expect(newKeys.length).toBeGreaterThanOrEqual(40)
    for (const key of newKeys) {
      expect([key, typeof elLeaves.get(key)]).toEqual([key, 'string'])
      expect([key, (elLeaves.get(key) as string).trim() === '']).toEqual([key, false])
    }
    expect(elLeaves.has('privacy.jobs.name.partner-webhook-message-retention')).toBe(true)
    for (const status of ['WAITING', 'DELIVERED', 'GIVEN_UP']) {
      expect(elLeaves.has(`deliveries.webhook.status.${status}`)).toBe(true)
    }
  })

  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'spec 0079 webhook refusal sentences check')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  itBackend("each English and Greek sentence is the backend's own, word for word", () => {
    const backendEn = loadBackendSharedFile<{ en: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendEnPath,
    )
    const backendEl = loadBackendSharedFile<{ el: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendElPath,
    )
    for (const code of CODES) {
      expect([code, enErrors[code]]).toEqual([code, backendEn.en.server.error[code]])
      expect([code, elErrors[code]]).toEqual([code, backendEl.el.server.error[code]])
    }
  })
})

// Row 296 (spec 0078, AC-19): a restaurant whose personal data was erased cannot be enabled, edited, or given a new
// password or API key (409 RESTAURANT_ERASED). Adminweb words it from its own copy, which must match the backend word
// for word in both languages.
describe('Row 296: RESTAURANT_ERASED is copied word for word', () => {
  const ENGLISH = "This restaurant's details were erased, so it can't be enabled or changed. Create a new one."
  const GREEK = 'Τα στοιχεία του καταστήματος διαγράφηκαν, οπότε δεν ενεργοποιείται ούτε αλλάζει. Φτιάξτε νέο.'

  it('adminweb has RESTAURANT_ERASED in English and in Greek', () => {
    expect(en.server.error.RESTAURANT_ERASED).toBe(ENGLISH)
    expect(el.server.error.RESTAURANT_ERASED).toBe(GREEK)
  })

  const backendPaths = getBackendPaths()
  if (backendPaths.shouldSkip) {
    warnBackendAbsentOnce(backendPaths.backendDir, 'row 296 RESTAURANT_ERASED sentence check')
  }
  const itBackend = backendPaths.shouldSkip ? it.skip : it

  itBackend("the English and the Greek are the backend's own, word for word", () => {
    const backendEn = loadBackendSharedFile<{ en: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendEnPath,
    )
    const backendEl = loadBackendSharedFile<{ el: { server: { error: Record<string, unknown> } } }>(
      backendPaths.backendElPath,
    )

    expect(backendEn.en.server.error.RESTAURANT_ERASED).toBe(ENGLISH)
    expect(backendEl.el.server.error.RESTAURANT_ERASED).toBe(GREEK)
    expect(en.server.error.RESTAURANT_ERASED).toBe(backendEn.en.server.error.RESTAURANT_ERASED)
    expect(el.server.error.RESTAURANT_ERASED).toBe(backendEl.el.server.error.RESTAURANT_ERASED)
  })
})

// Spec 0081 (row 324): every adminweb text from the spec's Words table, the two event codes, the five refusals,
// and FOOD_OUTCOME_BY_DISPATCH, in both English and Greek.
describe('Spec 0081 (row 324): cancelled food words, event codes, refusals, and notification copy', () => {
  it('pins the two event codes and their params, and FOOD_OUTCOME_BY_DISPATCH', () => {
    expect(EVENT_MESSAGE_CODES.FOOD_RETURNED_BY_ADMIN).toEqual(['admin', 'note'])
    expect(EVENT_MESSAGE_CODES.FOOD_NOT_RETURNED_BY_ADMIN).toEqual(['admin', 'note'])
    expect(NotificationEventType.FOOD_OUTCOME_BY_DISPATCH).toBe('FOOD_OUTCOME_BY_DISPATCH')
  })

  it('pins every event and refusal sentence from the spec Words table in English and Greek', () => {
    expect(en.server.event.FOOD_RETURNED_BY_ADMIN).toBe('{{admin}} marked the food returned: {{note}}')
    expect(el.server.event.FOOD_RETURNED_BY_ADMIN).toBe('{{admin}} σημείωσε ότι το φαγητό επιστράφηκε: {{note}}')
    expect(en.server.event.FOOD_NOT_RETURNED_BY_ADMIN).toBe('{{admin}} marked the food not returned: {{note}}')
    expect(el.server.event.FOOD_NOT_RETURNED_BY_ADMIN).toBe('{{admin}} σημείωσε ότι το φαγητό δεν επιστράφηκε: {{note}}')

    expect(en.server.error.FOOD_TIME_OUT_OF_RANGE).toBe(
      'The time must be from the cancellation to 24 hours after it, and not in the future.'
    )
    expect(el.server.error.FOOD_TIME_OUT_OF_RANGE).toBe(
      'Η ώρα πρέπει να είναι από την ακύρωση έως 24 ώρες μετά, και όχι στο μέλλον.'
    )
    expect(en.server.error.FOOD_NOT_AFTER_PICKUP).toBe('This delivery was not cancelled after pickup.')
    expect(el.server.error.FOOD_NOT_AFTER_PICKUP).toBe('Η παραγγελία δεν ακυρώθηκε μετά την παραλαβή.')
    expect(en.server.error.FOOD_NO_RIDER).toBe('This delivery has no rider.')
    expect(el.server.error.FOOD_NO_RIDER).toBe('Η παραγγελία δεν έχει διανομέα.')
    expect(en.server.error.FOOD_ALREADY_RECORDED).toBe('What happened to the food is already recorded.')
    expect(el.server.error.FOOD_ALREADY_RECORDED).toBe('Έχει ήδη καταγραφεί τι έγινε το φαγητό.')
    expect(en.server.error.FOOD_NOTHING_TO_CORRECT).toBe('Nothing is recorded yet to correct.')
    expect(el.server.error.FOOD_NOTHING_TO_CORRECT).toBe('Δεν υπάρχει ακόμη καταγραφή για διόρθωση.')
  })

  it('pins every card, timeline, and dialog text from the spec Words table in English and Greek', () => {
    // Card
    expect(en.deliveries.cancellation.food.notRecorded).toBe('Not recorded yet')
    expect(el.deliveries.cancellation.food.notRecorded).toBe('Δεν έχει καταγραφεί ακόμη')
    expect(en.deliveries.cancellation.food.notReturned).toBe('Not returned (see the note in the events)')
    expect(el.deliveries.cancellation.food.notReturned).toBe('Δεν επιστράφηκε (δείτε τη σημείωση στο ιστορικό)')
    expect(en.deliveries.cancellation.food.recordedByRider).toBe('Recorded by the rider, {{time}}')
    expect(el.deliveries.cancellation.food.recordedByRider).toBe('Κατέγραψε ο διανομέας, {{time}}')
    expect(en.deliveries.cancellation.food.recordedByDispatch).toBe('Recorded by dispatch, {{time}}')
    expect(el.deliveries.cancellation.food.recordedByDispatch).toBe('Κατέγραψε ο συντονισμός, {{time}}')
    expect(en.deliveries.cancellation.food.recordedAt).toBe('Recorded {{time}}')
    expect(el.deliveries.cancellation.food.recordedAt).toBe('Καταγράφηκε {{time}}')
    expect(en.deliveries.cancellation.food.noTripPay).toBe('No pay recorded for the trip back')
    expect(el.deliveries.cancellation.food.noTripPay).toBe('Δεν έχει καταγραφεί αμοιβή επιστροφής')

    // Timeline
    expect(en.deliveries.timeline.recorded).toBe('recorded {{time}}')
    expect(el.deliveries.timeline.recorded).toBe('καταγράφηκε {{time}}')

    // Dialog
    expect(en.deliveries.foodDialog).toEqual({
      button: 'Record what happened',
      correctButton: 'Correct to returned',
      title: 'What happened to the food?',
      correctTitle: 'Correct to returned?',
      forRider: 'You record it for {{rider}}.',
      riderCanAnswer: 'The rider can still answer on their phone.',
      returned: 'Returned to the restaurant',
      notReturned: 'Not returned',
      time: 'Returned at (Athens time)',
      cancelledAt: 'Cancelled: {{time}}',
      note: 'Note (required)',
      noteHint: 'No customer details.',
      outcomeRequired: 'Choose what happened.',
      noteRequired: 'Write what happened.',
      timeRequired: 'Enter when it was returned.',
      lateTime: 'More than 3 hours after the cancellation. Press again if it is right.',
      keep: 'Not now',
      confirm: 'Record',
      recording: 'Recording…',
      done: 'Recorded.',
      failed: 'It could not be recorded. Try again.',
    })

    expect(el.deliveries.foodDialog).toEqual({
      button: 'Καταγράψτε τι έγινε',
      correctButton: 'Διόρθωση: επιστράφηκε',
      title: 'Τι έγινε το φαγητό;',
      correctTitle: 'Διόρθωση σε «επιστράφηκε»;',
      forRider: 'Το καταγράφετε για: {{rider}}.',
      riderCanAnswer: 'Ο διανομέας μπορεί ακόμη να απαντήσει από το κινητό του.',
      returned: 'Επιστράφηκε στο κατάστημα',
      notReturned: 'Δεν επιστράφηκε',
      time: 'Ώρα επιστροφής (ώρα Ελλάδας)',
      cancelledAt: 'Ακυρώθηκε: {{time}}',
      note: 'Σημείωση (υποχρεωτική)',
      noteHint: 'Χωρίς στοιχεία πελάτη.',
      outcomeRequired: 'Επιλέξτε τι έγινε.',
      noteRequired: 'Γράψτε τι έγινε.',
      timeRequired: 'Συμπληρώστε πότε επιστράφηκε.',
      lateTime: 'Πάνω από 3 ώρες μετά την ακύρωση. Πατήστε ξανά αν είναι σωστό.',
      keep: 'Όχι τώρα',
      confirm: 'Καταγραφή',
      recording: 'Γίνεται καταγραφή…',
      done: 'Καταγράφηκε.',
      failed: 'Δεν καταγράφηκε. Δοκιμάστε ξανά.',
    })
  })
})

// Spec 0103 (row 342, AC-24): admin says "ώρα Ελλάδας" everywhere, in Greek never "ώρα Αθήνας".
describe('spec 0103 AC-24: Greek time is "ώρα Ελλάδας"', () => {
  const greek = Array.from(leaves(el)).map(([key, text]) => [key, String(text)] as const)

  it('no Greek text says "ώρα Αθήνας", in any case or form', () => {
    expect(greek.filter(([, text]) => /ώρ\p{L}*\s+(της\s+)?Αθήνας/iu.test(text))).toEqual([])
  })

  it.each([
    'deliveries.finishDialog.time',
    'deliveries.foodDialog.time',
    'shiftSlots.page.description',
    'shiftSlots.dialog.description',
    'timeWorked.form.hint',
    'charges.partnerMonth.description',
  ])('%s says "ώρα Ελλάδας"', (key) => {
    expect(new Map(greek).get(key)).toContain('ώρα Ελλάδας')
  })
})

// Spec 0110 (AC-9): the three new event types have human-readable labels in both English and Greek.
describe('spec 0110 AC-9: event type labels in English and Greek', () => {
  it.each([
    ['CANCELLATION_CORRECTED', 'Who cancelled corrected', 'Διορθώθηκε ποιος ακύρωσε'],
    ['PARTNER_CHARGE_WAIVED', 'Restaurant charge waived', 'Αναιρέθηκε χρέωση καταστήματος'],
    ['PARTNER_CHARGE_PUT_BACK', 'Restaurant charge put back', 'Επανήλθε χρέωση καταστήματος'],
  ] as const)('%s has its English and Greek eventType label', (eventType, expectedEn, expectedEl) => {
    expect(en.deliveries.eventType[eventType]).toBe(expectedEn)
    expect(el.deliveries.eventType[eventType]).toBe(expectedEl)
  })
})
