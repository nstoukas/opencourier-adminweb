// Row 442 review fix (scenario F): loadTexts gives up after 8 s when a language file never arrives,
// and cleans up its timeout when the file does arrive.
import { en } from './resources/en'
import { el } from './resources/el'

describe('loadTexts timeout and timer cleanup (row 442, scenario F)', () => {
  beforeEach(() => {
    jest.resetModules()
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.dontMock('./EnglishTexts')
    jest.dontMock('./GreekTexts')
  })

  it('rejects after 8 seconds when the language file never arrives', async () => {
    // Returning a never-settling thenable makes `import('./EnglishTexts')` hang as a stalled network chunk does.
    jest.doMock('./EnglishTexts', () => ({
      then() {
        // Intentionally never settles
      },
    }))

    const { loadTexts } = await import('./loadTexts')
    let settled: 'pending' | 'resolved' | 'rejected' = 'pending'
    let caught: unknown

    const request = loadTexts('en').then(
      () => {
        settled = 'resolved'
      },
      (err: unknown) => {
        settled = 'rejected'
        caught = err
      }
    )

    // Still pending right before the 8 s limit.
    await jest.advanceTimersByTimeAsync(7_999)
    expect(settled).toBe('pending')

    // Gives up at 8 s and leaves no timer behind.
    await jest.advanceTimersByTimeAsync(1)
    await request
    expect(settled).toBe('rejected')
    expect(caught).toBeInstanceOf(Error)
    expect(jest.getTimerCount()).toBe(0)
  })

  it('returns the loaded texts and leaves no timer behind when the file arrives', async () => {
    const { loadTexts } = await import('./loadTexts')

    const loadedEn = await loadTexts('en')
    expect(loadedEn).toEqual(en)
    expect(jest.getTimerCount()).toBe(0)

    const loadedEl = await loadTexts('el')
    expect(loadedEl).toEqual(el)
    expect(jest.getTimerCount()).toBe(0)
  })
})
