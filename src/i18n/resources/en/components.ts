// components: English texts (spec 0054, row 47). Every key here has its Greek in ../el/components.ts.
// The shared building blocks (src/admin-web-components, src/components): generic words a table, a
// dialog or the sidebar says on every page. The corner X of a dialog, sheet or toast uses common.close.
export const components = {
  dataTable: {
    noResults: 'No results.',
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
  placesAutocomplete: {
    placeholder: 'Search an address',
    empty: 'No address found.',
  },
}
