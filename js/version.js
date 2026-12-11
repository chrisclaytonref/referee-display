// The program's version and "What's new". Add an entry at the top for each
// update supervisors should know about, and bump NUMBER to match.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Version: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var NOTES = [
    {
      version: '1.9',
      date: '12 Dec 2026',
      items: [
        "Reads refbook's newer Daily Grid export (a sheet per venue, a block per time) as well as the older one. Saving writes the changes back into the same grid.",
        'When the file only has a cut-short division (like "Wedn"), it is left off the TV and the editor.'
      ]
    },
    {
      version: '1.8',
      date: '11 Dec 2026',
      items: [
        '"Check for updates" next to the version checks for a new version straight away, instead of waiting for the half-hourly check (installed or web version).'
      ]
    },
    {
      version: '1.7',
      date: '11 Dec 2026',
      items: [
        'The "update available" message can be hidden with × or "Remind me later". It comes back in an hour, or next time the program opens.',
        'The "Updated" message has an × to dismiss it.'
      ]
    },
    {
      version: '1.6',
      date: '11 Dec 2026',
      items: [
        'Find a person: type a name at the top of the venue list to see all their games tonight, at every venue.',
        'Name suggestions put people who are free first. Anyone already in a game at that time is greyed out, with where they are.',
        'Reopen last file: one click opens the file you used last. After the first save, Save to Excel saves straight to the same file.',
        'Focus mode for the TV: shows just now, next and the round after, bigger. Turn it on under On the TV.',
        'Reports: Tonight\'s changes (ready to copy into an email) and Games per official.',
        'This version number, and these notes after each update.'
      ]
    },
    {
      version: '1.5',
      date: '9 Dec 2026',
      items: [
        'Replace official: both boxes list names to pick from.',
        'Undo (or Ctrl+Z) for every change, including a whole Replace official.',
        'Double-booked officials are shown in red, at this venue or another one.',
        'Open display goes straight onto the TV when it is plugged in as a second screen.',
        'Change which venue a TV shows from the editor, under On the TV.'
      ]
    }
  ];

  return { NUMBER: NOTES[0].version, NOTES: NOTES };
});
