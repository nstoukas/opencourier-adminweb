// components: English texts (spec 0054, row 47). Every key here has its Greek in ../el/components.ts.
// The shared building blocks (src/admin-web-components, src/components): generic words a table, a
// dialog or the sidebar says on every page. The corner X of a dialog, sheet or toast uses common.close.
export const components = {
  // A login just made for a rider or a restaurant, shown once (src/components/forms/NewLogin.tsx).
  newLogin: {
    keepPassword: 'Copy the password now. It is not shown again.',
    copy: 'Copy',
    copyLabel: 'Copy: {{what}}',
    copied: 'Copied',
    copyFailed: 'The browser did not copy. Select the text and copy it yourself.',
    email: 'Email',
    password: 'Password',
    copyAll: 'Copy all',
  },
  // What stands where a list goes, and its search box (spec 0099, src/components/lists).
  list: {
    noMatch: 'Nothing matches',
    clearFilters: 'Clear filters',
    clearSearch: 'Clear the search',
    refreshFailed: 'Could not refresh.',
    asOf: 'Shown as of {{time}}.',
    // At one o'clock, where Greek needs another word.
    asOfOneOClock: 'Shown as of {{time}}.',
  },
  pagination: {
    label: 'pagination',
    previousLabel: 'Go to previous page',
    previous: 'Previous',
    nextLabel: 'Go to next page',
    next: 'Next',
    firstLabel: 'Go to the first page',
    lastLabel: 'Go to the last page, page {{page}}',
    morePages: 'More pages',
    pageOf: 'Page {{page}} of {{total}}',
    // Which rows of the whole list show.
    range: '{{from}} to {{to}} of {{total}}',
  },
  sidebar: {
    menu: 'Menu',
    description: 'Links to every admin page.',
    openMenu: 'Open menu',
  },
  spinner: {
    loading: 'Loading',
  },
  breadcrumb: {
    label: 'Breadcrumb',
  },
  // The co-op's own map (spec 0077): the note on a map whose area file did not load (AC-5), and the line
  // under the Instance configuration region map (AC-4).
  map: {
    backgroundUnavailable: 'Map background unavailable',
    regionHelp: 'The map covers the area this instance serves, plus about 10 km. A wider area is a server step.',
    // Row 389: the drawing tools' names, where they are clearer than the map library's own.
    draw: {
      edit: 'Change the shape',
      move: 'Move the shape',
      cut: 'Cut a piece out',
      remove: 'Remove a shape',
      turn: 'Turn the shape',
    },
  },
}
