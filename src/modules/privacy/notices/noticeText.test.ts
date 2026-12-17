// Spec 0078, slice 4 (AC-23): the preview fills markers the way the server does, and finds the markers approval refuses.
import { audienceOfPath, fillNoticeMarkers, markerProblems, NOTICE_PATHS } from './noticeText'

const markers = [
  { name: 'privacyEmail', el: 'ena@koop.gr', en: 'one@coop.gr' },
  { name: 'privacyPhone', el: '', en: '' },
]

describe('fillNoticeMarkers', () => {
  it('replaces a marker with its value in the asked language', () => {
    expect(fillNoticeMarkers('Mail {{privacyEmail}}.', markers, 'el')).toBe('Mail ena@koop.gr.')
    expect(fillNoticeMarkers('Mail {{privacyEmail}}.', markers, 'en')).toBe('Mail one@coop.gr.')
  })

  it('fills every occurrence', () => {
    expect(fillNoticeMarkers('{{privacyEmail}} {{privacyEmail}}', markers, 'en')).toBe('one@coop.gr one@coop.gr')
  })

  it('leaves an unknown marker and a marker with no value as written, so a gap never hides', () => {
    expect(fillNoticeMarkers('{{nope}} {{privacyPhone}}', markers, 'en')).toBe('{{nope}} {{privacyPhone}}')
  })

  it('does not treat single braces, or braces inside braces, as a marker', () => {
    expect(fillNoticeMarkers('{privacyEmail} {{a{b}}}', markers, 'en')).toBe('{privacyEmail} {{a{b}}}')
  })
})

describe('markerProblems', () => {
  it('names markers that do not exist and markers whose setting is empty, once each, across both texts', () => {
    expect(markerProblems(['{{privacyEmial}} {{privacyPhone}}', '{{privacyEmial}} {{privacyEmail}}'], markers)).toEqual({
      unknown: ['privacyEmial'],
      empty: ['privacyPhone'],
    })
  })

  it('finds no problem in text with no markers or only good ones', () => {
    expect(markerProblems(['plain', '{{privacyEmail}}'], markers)).toEqual({ unknown: [], empty: [] })
  })
})

describe('notice addresses', () => {
  it('maps each address name to its audience and back, and knows no other', () => {
    expect(audienceOfPath('riders')).toBe('RIDER')
    expect(audienceOfPath('restaurants')).toBe('RESTAURANT')
    expect(audienceOfPath('customers')).toBe('CUSTOMER')
    expect(audienceOfPath('nope')).toBeNull()
    expect(audienceOfPath('')).toBeNull()
    expect(Object.values(NOTICE_PATHS)).toEqual(['riders', 'restaurants', 'customers'])
  })
})
