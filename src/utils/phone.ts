// Row 264: a phone as it will be stored, by the backend's rule for the co-op's dispatch line
// (opencourier-backend src/domains/config/dispatch-phone-number.ts): spaces, dashes, dots and brackets
// are fine while typing and are removed before saving, so a phone dials exactly what is kept.
// Then digits only, an optional leading +, 3 to 15 digits (15 is the international limit).
// `(?!\+300)`: no Greek number starts with 0 after its +30.
const PHONE_NUMBER = /^(?!\+300)\+?[0-9]{3,15}$/

// '' when nothing was typed (the phone is cleared), null when it is not a phone number.
export function compactPhone(typed: string): string | null {
  // Row 349: "+30 (0)24210 12345" loses the 0, which no phone can dial.
  const compact = typed.replace(/[\s().-]/g, '').replace(/^\+300(?=[0-9]{10}$)/, '+30')
  if (compact === '') return ''
  return PHONE_NUMBER.test(compact) ? compact : null
}
