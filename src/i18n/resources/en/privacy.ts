// privacy: English texts for the Privacy page (spec 0078). Every key here has its Greek in ../el/privacy.ts.
export const privacy = {
  title: 'Privacy',
  description: 'What is erased automatically, and whether the erasing really happens.',
  jobs: {
    title: 'Automatic erasing',
    periodsLink: 'Change the periods',
    loadFailed: 'The erasing jobs could not be loaded. Try again in a moment.',
    notRefreshed: 'Could not be refreshed. What you see below may be out of date.',
    // The table's columns.
    what: 'What is erased',
    lastSuccess: 'Last success',
    erased: 'Erased then',
    status: 'Status',
    // Each job by the name the server records it under; a job not named here shows its own name.
    name: {
      'customer-details-retention': 'Customer details on old deliveries',
      'saved-customer-retention': 'Saved customers nobody orders for',
      'address-note-retention': 'Address notes nobody upvotes',
      'sos-location-retention': 'Positions from an SOS',
      'chat-retention': 'Chat messages',
      'unused-quote-retention': 'Unused quotes and unused addresses',
      'case-text-retention': 'Text and photos of closed cases, and old notes on deliveries',
      'offer-comparison-retention': 'Other riders compared for an offer',
      'old-records-retention': 'Old work records',
      'former-people-retention': 'Names of riders and restaurants that left years ago',
      'live-position-retention': 'Position of a rider whose phone went silent',
    },
    never: 'Never',
    onTime: 'On time',
    firstRun: 'Waiting for its first run',
    late: 'No success for 48 hours',
    alertTitle_one: 'An erasing job has stopped',
    alertTitle_other: '{{count}} erasing jobs have stopped',
    alertBody: 'No success for 48 hours: {{jobs}}. This data is kept longer than it should be. Tell whoever looks after the server.',
  },
  waiting: {
    title: 'Waiting for a case to close',
    none: 'No delivery is waiting.',
    count_one: '{{count}} delivery keeps its customer details until its open case closes. It ended on {{date}}.',
    count_other: '{{count}} deliveries keep their customer details until their open cases close. The oldest ended on {{date}}.',
  },
  // The sidebar's mark beside Privacy.
  badge: {
    warning: 'An erasing job has not succeeded for 48 hours',
    notChecked: 'The erasing jobs could not be checked',
  },
}
