// Reports from the editor: "Tonight's changes" (to send to the appointments
// coordinator) and "Games per official" (for pay, or to check nobody is overloaded).
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode ? { Schedule: require('./schedule.js') } : { Schedule: root.RAD.Schedule };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Reports: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var S = deps.Schedule;

  function gameOrder(a, b) {
    return a.venue.localeCompare(b.venue) || a.minutes - b.minutes || S.courtSort(a.court, b.court);
  }

  function gameLine(g) {
    return S.formatTime(g.minutes) + ', ' + g.court + ' (' + (g.division ? g.division + ': ' : '') + g.home + ' v ' + g.away + ')';
  }

  // Everything changed on one date compared with the file as loaded: names
  // (single edits and Replace official), walkovers and games removed from the TV.
  // original: Map of "gameId|roleKey" -> name as it was in the file.
  function changes(games, original, date) {
    var out = [];
    games.filter(function (g) { return g.date === date; }).sort(gameOrder).forEach(function (g) {
      var names = [];
      S.ROLES.forEach(function (r) {
        var was = original.get(g.id + '|' + r.key) || '';
        var now = g.officials[r.key] || '';
        if (was !== now) names.push({ role: r.header, from: was, to: now });
      });
      if (names.length || g.walkover || g.hidden) {
        out.push({ game: g, names: names, walkover: !!g.walkover, removed: !!g.hidden });
      }
    });
    return out;
  }

  function changeCount(list) {
    return list.reduce(function (n, c) { return n + c.names.length + (c.walkover ? 1 : 0) + (c.removed ? 1 : 0); }, 0);
  }

  // Plain text, ready to paste into an email.
  function changesText(list, opts) {
    var count = changeCount(list);
    var venues = [];
    list.forEach(function (c) { if (venues.indexOf(c.game.venue) < 0) venues.push(c.game.venue); });
    var lines = ['Referee appointment changes: ' + opts.dateLabel];
    if (opts.fileName) lines.push('File: ' + opts.fileName);
    if (!count) {
      lines.push('', 'No changes.');
      return lines.join('\n');
    }
    lines.push(count + ' change' + (count === 1 ? '' : 's') + ' at ' + venues.length + ' venue' + (venues.length === 1 ? '' : 's') + '.');
    var venue = null;
    list.forEach(function (c) {
      if (c.game.venue !== venue) {
        venue = c.game.venue;
        lines.push('', venue.toUpperCase());
      }
      var notes = [];
      if (c.walkover) notes.push('walkover');
      if (c.removed) notes.push('removed from the TV (double-up)');
      lines.push(gameLine(c.game) + (notes.length ? ': ' + notes.join(', ') : ''));
      c.names.forEach(function (n) {
        lines.push('  ' + n.role + ': ' + (n.from || '(none)') + ' → ' + (n.to || '(none)'));
      });
    });
    return lines.join('\n');
  }

  var ROLE_GROUP = {
    referee: 'referee', umpire: 'umpire',
    traineeReferee: 'trainee', traineeUmpire: 'trainee',
    coach1: 'coach', coach2: 'coach',
    scorer1: 'scorer', scorer2: 'scorer'
  };

  // One row per official on that date (optionally one venue). Games removed from
  // the TV don't count; walkovers do, and are also counted on their own.
  function gamesPerOfficial(games, date, venue) {
    var rows = {};
    games.forEach(function (g) {
      if (g.date !== date || g.hidden || (venue && g.venue !== venue)) return;
      S.ROLES.forEach(function (r) {
        var name = g.officials[r.key];
        if (!name || !S.foldName(name)) return;
        var k = S.foldName(name);
        var row = rows[k] = rows[k] || {
          name: name.trim().replace(/\s+/g, ' '), total: 0, referee: 0, umpire: 0, trainee: 0, coach: 0, scorer: 0,
          walkovers: 0, venues: [], first: Infinity, last: -Infinity
        };
        row.total++;
        row[ROLE_GROUP[r.key]]++;
        if (g.walkover) row.walkovers++;
        if (row.venues.indexOf(g.venue) < 0) row.venues.push(g.venue);
        if (!Number.isNaN(g.minutes)) {
          row.first = Math.min(row.first, g.minutes);
          row.last = Math.max(row.last, g.minutes);
        }
      });
    });
    return Object.keys(rows).map(function (k) { return rows[k]; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  var COLUMNS = ['Name', 'Games', 'Referee', 'Umpire', 'Trainee', 'Coach', 'Scorer', 'Walkovers', 'First game', 'Last game', 'Venues'];

  function rowCells(r) {
    return [r.name, r.total, r.referee, r.umpire, r.trainee, r.coach, r.scorer, r.walkovers,
      r.first === Infinity ? '' : S.formatTime(r.first), r.last === -Infinity ? '' : S.formatTime(r.last), r.venues.join(', ')];
  }

  // Tab-separated, so it pastes straight into Excel.
  function gamesPerOfficialText(rows) {
    return [COLUMNS].concat(rows.map(rowCells)).map(function (cells) { return cells.join('\t'); }).join('\n');
  }

  return {
    changes: changes,
    changeCount: changeCount,
    changesText: changesText,
    gamesPerOfficial: gamesPerOfficial,
    gamesPerOfficialText: gamesPerOfficialText,
    COLUMNS: COLUMNS,
    rowCells: rowCells
  };
});
