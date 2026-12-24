// layout: English texts (spec 0054, row 47). Every key here has its Greek in ../el/layout.ts.
// The shell around every signed in page: the sidebar, its groups and links, the skip link.
export const layout = {
  skipToContent: 'Skip to content',
  mainNav: 'Main',
  signOut: 'Sign out',
  // Spec 0098: open a page by typing its name.
  goToPage: {
    title: 'Go to page',
    none: 'No page matches',
  },
  // Row 391: Next's page for a wrong address.
  notFound: {
    title: 'There is no such page',
    line: 'The link may be old or mistyped.',
  },
  // Row 268: the admin's own name in records, set from the sidebar.
  displayName: {
    edit: 'Your name in records',
    title: 'Your name in records',
    body: 'Shown in history instead of your login ({{login}}). Leave empty to show the login.',
    label: 'Name',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Name saved',
    cleared: 'Name cleared, your login shows',
    failed: 'The name could not be saved. Try again.',
  },
  // Spec 0108: your own password.
  password: {
    title: 'Change password',
    body: 'You stay signed in here and are signed out everywhere else.',
    current: 'Current password',
    submit: 'Change password',
    saved: 'Password changed',
    failed: 'The password could not be changed. Try again.',
  },
  navGroup: {
    runTheDay: 'Run the day',
    people: 'People',
    coop: 'Co-op',
  },
  nav: {
    dispatch: 'Dispatch',
    deliveries: 'Deliveries',
    messages: 'Messages',
    sos: 'SOS',
    productReports: 'Product reports',
    splitRequests: 'Split requests',
    couriers: 'Couriers',
    restaurants: 'Restaurants',
    settings: 'Settings',
    logins: 'Logins',
    shiftSlots: 'Shift slots',
    charges: 'Charges',
    reviews: 'Reviews',
    complaints: 'Complaints',
    addressNotes: 'Address notes',
    timeWorked: 'Time worked',
    history: 'History',
    privacy: 'Privacy',
    dataRequests: 'Data requests',
  },
}
