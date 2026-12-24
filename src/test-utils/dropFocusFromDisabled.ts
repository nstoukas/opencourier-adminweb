// Chrome moves the focus to <body> when the focused button becomes disabled; jsdom leaves it there. A test that is about
// where the keyboard is does what Chrome does, or it would pass with the focus never moved.
export function dropFocusFromDisabled() {
  expect(document.activeElement).toBeDisabled()
  // jsdom will not blur a disabled button, so another element takes the focus and gives it up.
  const other = document.body.appendChild(document.createElement('button'))
  other.focus()
  other.blur()
  other.remove()
  expect(document.activeElement).toBe(document.body)
}
