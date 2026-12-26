// weatherSupplement: English texts (spec 0112). Every key here has its Greek in ../el/weatherSupplement.ts.
// The harsh weather panel on Dispatch and the line on every page (src/modules/weather-supplement).
export const weatherSupplement = {
  name: 'Harsh weather supplement',
  // {{weather}} is a small word from server.enum.harshWeather ("rain").
  on: 'Harsh weather supplement: on ({{weather}}), +{{percent}}%',
  // The weather "other" says nothing, so it has no brackets.
  onOther: 'Harsh weather supplement: on, +{{percent}}%',
  // {{sentence}} is one of the two above.
  withEnd: '{{sentence}}, until {{time}}',
  off: 'Harsh weather supplement is off ({{percent}}%)',
  nextTime: '{{percent}}% from the next time',
  setPercent: 'Set the percentage first',
  loadFailed: 'Could not load whether the harsh weather supplement is on.',
  switchOn: 'Switch on',
  changeEnd: 'Change end time',
  switchOff: 'Switch off',
  switchedOff: 'The harsh weather supplement is off.',
  saveFailed: 'That did not work. Please try again.',
  // The choices in the dialog and the periods list.
  weather: {
    RAIN: 'Rain',
    WIND: 'Wind',
    COLD_SNOW: 'Cold or snow',
    HEAT: 'Heat',
    OTHER: 'Other',
  },
  dialog: {
    titleOn: 'Switch on the harsh weather supplement',
    descriptionOn:
      'Every order priced from now on pays the rider {{percent}}% more, and the customer pays it. If riding is not safe, stop dispatch instead. Times are Athens time.',
    descriptionEnd: 'At this time the supplement ends by itself. Orders already priced keep it. Times are Athens time.',
    weather: 'Weather',
    hasEnd: 'Set an end time (otherwise until you switch it off)',
    endsOn: 'Ends on',
    at: 'At',
    farEnd: 'This is more than a day away: {{time}}. Are you sure?',
    farEndYes: "Yes, I'm sure",
    save: 'Save',
    switchedOn: 'The harsh weather supplement is on.',
    endChanged: 'The end time is saved.',
  },
  periods: {
    title: 'Harsh weather periods',
    none: 'No periods yet.',
    loadFailed: 'Could not load the harsh weather periods.',
    columnFrom: 'From',
    columnBy: 'Switched on by',
    columnWeather: 'Weather',
    columnPercent: 'Supplement',
    columnEnd: 'End',
    onNow: 'On now',
    switchedOffBy: '{{time}}, switched off by {{user}}',
    endedBySelf: '{{time}}, at its end time',
    noEnd: 'no end time',
    endChange: '{{time}}, {{user}} changed the end time: {{from}} → {{to}}',
  },
}
