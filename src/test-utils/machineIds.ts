// Row 397: the ids of a split order's legs, and a check that no machine made id (25 characters) is in the words on the
// screen. A `title` or an `href` may still hold one; textContent leaves those out.
export const QUOTE_ID = 'cmy18abcdefghijklmnopqrst'
export const LEG_ID = 'clegaaaaaaaaaaaaaaanxykvk'
export const BARE_ID = 'clegbbbbbbbbbbbbbbbq2w3er'
export const SPLIT_REFERENCE = `T358-B#${QUOTE_ID}`

export function expectNoMachineId(text: string | null = document.body.textContent) {
  expect(text ?? '').not.toMatch(/c[a-z0-9]{24}/)
}
