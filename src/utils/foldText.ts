// A text made ready for comparing: no accents, no capitals, and the final "ς" as "σ" (the server's rule, spec 0025).
// `normalize('NFD')` splits each accent off its letter, and the pattern then drops the accents.
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .trim()
}

// The letter each Greek key writes when the keyboard is on Latin, in the same order.
const GREEK_KEYS = 'αβγδεζηθικλμνξοπρστυφχψω'
const LATIN_KEYS = 'abgdezhuiklmnjoprstyfxcv'

/** A folded text as the keys that were pressed, so a text typed with the other keyboard on still compares equal. */
export function sameKeys(folded: string): string {
  return (
    folded
      .replace(/[α-ω]/g, (letter) => LATIN_KEYS[GREEK_KEYS.indexOf(letter)] ?? letter)
      // The key of the final "ς" is W, and the fold made that letter an "s". The accent has a key of its own, ";".
      .replace(/w/g, 's')
      .replace(/;/g, '')
  )
}
