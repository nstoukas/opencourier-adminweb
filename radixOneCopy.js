// Row 393. Radix's Dialog brings its own copy of these two packages, and Select and Menu use another. Two copies do
// not know about each other: Escape in an open list closed the dialog too, and both fought over the focus. So the
// whole app uses the top copy of each. next.config.js and jest.config.js both read this list.
// Delete this file and its two uses once `yarn why` shows one version of each.
const path = require('path')

const NAMES = ['@radix-ui/react-dismissable-layer', '@radix-ui/react-focus-scope']

// { package name: its folder at the top of node_modules }. fromEntries builds an object from [key, value] pairs.
module.exports = Object.fromEntries(NAMES.map((name) => [name, path.join(__dirname, 'node_modules', name)]))
