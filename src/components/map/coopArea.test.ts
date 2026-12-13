// Spec 0077 (row 271, adminweb half), AC-4 and AC-5: area.json is read once per page, only a 200 with the
// expected shape counts as an area, and a development build says once how to prepare the file.
import {
  AREA_JSON_URL,
  AREA_TILES_URL,
  TILES_NOT_PREPARED_LOG,
  loadCoopArea,
  parseCoopArea,
  resetCoopAreaForTests,
} from './coopArea'

const AREA = { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: 15 }

function answer(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: jest.fn().mockResolvedValue(body) } as unknown as Response
}

function setNodeEnv(value: string | undefined) {
  Object.defineProperty(process.env, 'NODE_ENV', { value, writable: true, configurable: true })
}

describe('coopArea (spec 0077, AC-4, AC-5)', () => {
  const originalFetch = global.fetch
  const originalEnv = process.env.NODE_ENV

  beforeEach(() => {
    resetCoopAreaForTests()
  })

  afterEach(() => {
    global.fetch = originalFetch
    setNodeEnv(originalEnv)
    jest.restoreAllMocks()
  })

  it('both files are on the app own origin, under /tiles/', () => {
    expect(AREA_JSON_URL).toBe('/tiles/area.json')
    expect(AREA_TILES_URL).toBe('/tiles/area.pmtiles')
  })

  describe('parseCoopArea', () => {
    it('accepts the file tiles/refresh.sh writes, keeping only bounds and maxZoom', () => {
      expect(
        parseCoopArea({ ...AREA, builtAt: '2026-12-13T02:00:00Z', build: '20261212' }),
      ).toEqual(AREA)
    })

    it.each([
      ['null', null],
      ['a string', 'area'],
      ['an array', [22.78, 39.23, 23.12, 39.51]],
      ['no bounds', { maxZoom: 15 }],
      ['bounds not an array', { bounds: '22.78,39.23,23.12,39.51', maxZoom: 15 }],
      ['three numbers', { bounds: [22.78, 39.23, 23.12], maxZoom: 15 }],
      ['five numbers', { bounds: [22.78, 39.23, 23.12, 39.51, 1], maxZoom: 15 }],
      ['a string inside bounds', { bounds: [22.78, '39.23', 23.12, 39.51], maxZoom: 15 }],
      ['NaN inside bounds', { bounds: [22.78, NaN, 23.12, 39.51], maxZoom: 15 }],
      ['west equal to east', { bounds: [23, 39.23, 23, 39.51], maxZoom: 15 }],
      ['west greater than east', { bounds: [23.12, 39.23, 22.78, 39.51], maxZoom: 15 }],
      ['south greater than north', { bounds: [22.78, 39.51, 23.12, 39.23], maxZoom: 15 }],
      ['no maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51] }],
      ['a non integer maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: 15.5 }],
      ['a string maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: '15' }],
      ['a negative maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: -1 }],
    ])('rejects %s', (_label, json) => {
      expect(parseCoopArea(json)).toBeNull()
    })
  })

  describe('loadCoopArea', () => {
    it('reads /tiles/area.json once per page: every caller shares one promise', async () => {
      const fetchMock = jest.fn().mockResolvedValue(answer(200, AREA))
      global.fetch = fetchMock

      const first = loadCoopArea()
      const second = loadCoopArea()

      expect(second).toBe(first)
      await expect(first).resolves.toEqual(AREA)
      await expect(loadCoopArea()).resolves.toEqual(AREA)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith('/tiles/area.json')
    })

    it.each([
      ['a 404', () => Promise.resolve(answer(404, null))],
      ['a 500 whose body is valid area JSON', () => Promise.resolve(answer(500, AREA))],
      ['a 304 whose body is valid area JSON', () => Promise.resolve(answer(304, AREA))],
      ['a 206 whose body is valid area JSON', () => Promise.resolve(answer(206, AREA))],
      ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
      [
        'a 200 that is not JSON',
        () =>
          Promise.resolve({
            status: 200,
            ok: true,
            json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token <')),
          } as unknown as Response),
      ],
      ['a 200 with the wrong shape', () => Promise.resolve(answer(200, { bounds: [1, 2, 3], maxZoom: 15 }))],
    ])('answers no area for %s, and never retries', async (_label, fetchImpl) => {
      const fetchMock = jest.fn(fetchImpl)
      global.fetch = fetchMock as unknown as typeof fetch

      await expect(loadCoopArea()).resolves.toBeNull()
      await expect(loadCoopArea()).resolves.toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('in development, logs "Map tiles not prepared: ./devup.sh tiles-data" once when there is no area', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      global.fetch = jest.fn().mockResolvedValue(answer(404, null))
      setNodeEnv('development')

      await loadCoopArea()
      await loadCoopArea()

      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith('Map tiles not prepared: ./devup.sh tiles-data')
      expect(TILES_NOT_PREPARED_LOG).toBe('Map tiles not prepared: ./devup.sh tiles-data')
    })

    it('logs nothing in production, and nothing in development when the area loads', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)

      setNodeEnv('production')
      global.fetch = jest.fn().mockResolvedValue(answer(404, null))
      await expect(loadCoopArea()).resolves.toBeNull()

      resetCoopAreaForTests()
      setNodeEnv('development')
      global.fetch = jest.fn().mockResolvedValue(answer(200, AREA))
      await expect(loadCoopArea()).resolves.toEqual(AREA)

      expect(warn).not.toHaveBeenCalled()
    })
  })
})
