// Schedule logic: turning spreadsheet rows into games, and working out rounds,
// which round is "now"/"next", and the text helpers the display uses.
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Schedule: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROLES = [
    { key: 'referee', header: 'Referee', label: 'Referee' },
    { key: 'umpire', header: 'Umpire', label: 'Umpire' },
    { key: 'traineeReferee', header: 'Trainee (Referee)', label: 'Trainee (Referee)' },
    { key: 'traineeUmpire', header: 'Trainee (Umpire)', label: 'Trainee (Umpire)' },
    { key: 'coach1', header: 'Referee Coach 1', label: 'Coach 1' },
    { key: 'coach2', header: 'Referee Coach 2', label: 'Coach 2' },
    { key: 'scorer1', header: 'Scorer 1', label: 'Scorer 1' },
    { key: 'scorer2', header: 'Scorer 2', label: 'Scorer 2' }
  ];

  var REQUIRED_HEADERS = ['DIVISION', 'DATE', 'TIME', 'VENUE', 'COURT', 'HOME', 'AWAY', 'GAME NUMBER', 'Referee', 'Umpire'];

  var DEFAULT_ROUND_LENGTH = 45;

  function clean(value) {
    return value == null ? '' : String(value).trim();
  }

  // Accepts "08:00 PM", "8:00 pm", "08:00:00 AM", "20:00", and a time after a date
  // ("24/10/2026 08:00 PM"). Returns minutes after midnight, or NaN.
  function parseTime(text) {
    var m = /(?:^|[^\d])(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?(?![\w])/.exec(String(text == null ? '' : text));
    if (!m) return NaN;
    var h = Number(m[1]);
    var min = Number(m[2]);
    if (min > 59) return NaN;
    if (m[3]) {
      if (h < 1 || h > 12) return NaN;
      return (h % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + min;
    }
    if (h > 23) return NaN;
    return h * 60 + min;
  }

  function hourMinute(minutes) {
    var total = Math.round(minutes);
    var h24 = Math.floor(total / 60) % 24;
    var min = total % 60;
    var h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return { h12: h12, min: (min < 10 ? '0' : '') + min, pm: h24 >= 12 };
  }

  function formatTime(minutes) {
    var t = hourMinute(minutes);
    return t.h12 + ':' + t.min + (t.pm ? ' PM' : ' AM');
  }

  function shortTime(minutes) {
    var t = hourMinute(minutes);
    return t.h12 + ':' + t.min;
  }

  // Refbook's Daily Grid export cuts the division to the start of the day name
  // (e.g. "Wedn"), which says nothing useful: treat that as no division.
  var DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  function usefulDivision(division) {
    var d = clean(division);
    var lower = d.toLowerCase().replace(/\.$/, '');
    if (lower.length >= 2 && DAY_NAMES.some(function (day) { return day.indexOf(lower) === 0; })) return '';
    return d;
  }

  function rowsToGames(header, rows) {
    var index = {};
    header.forEach(function (h, i) {
      var name = clean(h);
      if (name && !(name in index)) index[name] = i;
    });
    REQUIRED_HEADERS.forEach(function (h) {
      if (!(h in index)) throw new Error('Missing column: ' + h);
    });
    function cell(row, name) {
      return name in index ? clean(row[index[name]]) : '';
    }
    var games = [];
    rows.forEach(function (row) {
      var id = cell(row, 'GAME NUMBER');
      if (!id && !cell(row, 'HOME')) return;
      var officials = {};
      ROLES.forEach(function (r) { officials[r.key] = cell(row, r.header); });
      var time = cell(row, 'TIME');
      games.push({
        id: id,
        division: usefulDivision(cell(row, 'DIVISION')),
        date: cell(row, 'DATE'),
        time: time,
        minutes: parseTime(time),
        venue: cell(row, 'VENUE'),
        court: cell(row, 'COURT'),
        home: cell(row, 'HOME'),
        away: cell(row, 'AWAY'),
        officials: officials,
        walkover: false,
        hidden: false,
        homeProblem: false,
        awayProblem: false,
        shotClock: ''
      });
    });
    return games;
  }

  function unreadableTimes(games) {
    return games.filter(function (g) { return Number.isNaN(g.minutes); });
  }

  function uniqueSorted(values, compare) {
    var seen = {};
    var out = [];
    values.forEach(function (v) {
      if (!Object.prototype.hasOwnProperty.call(seen, v)) { seen[v] = true; out.push(v); }
    });
    return out.sort(compare);
  }

  function listVenues(games) {
    return uniqueSorted(games.map(function (g) { return g.venue; }), function (a, b) { return a.localeCompare(b); });
  }

  // "9/12/2026", "09/12/2026" and "09/12/26" are all the same day.
  function dateKey(ddmmyyyy) {
    var p = String(ddmmyyyy).trim().split('/');
    if (p.length !== 3) return String(ddmmyyyy);
    var year = p[2].trim();
    if (/^\d{2}$/.test(year)) year = '20' + year;
    return year + p[1].trim().padStart(2, '0') + p[0].trim().padStart(2, '0');
  }

  function sameDate(a, b) {
    return dateKey(a) === dateKey(b);
  }

  function listDates(games) {
    return uniqueSorted(games.map(function (g) { return g.date; }), function (a, b) {
      var ka = dateKey(a), kb = dateKey(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }

  function formatDate(date) {
    var d = String(date.getDate()).padStart(2, '0');
    var m = String(date.getMonth() + 1).padStart(2, '0');
    return d + '/' + m + '/' + date.getFullYear();
  }

  function defaultDate(dates, today) {
    var t = formatDate(today);
    var match = dates.filter(function (d) { return sameDate(d, t); })[0];
    return match !== undefined ? match : dates[0];
  }

  function gamesFor(games, venue, date) {
    return games.filter(function (g) { return g.venue === venue && g.date === date; });
  }

  function courtSort(a, b) {
    var na = /\d+/.exec(a), nb = /\d+/.exec(b);
    if (na && nb && Number(na[0]) !== Number(nb[0])) return Number(na[0]) - Number(nb[0]);
    if (na && !nb) return -1;
    if (!na && nb) return 1;
    return a.localeCompare(b);
  }

  function buildBoard(games) {
    var timed = games.filter(function (g) { return !Number.isNaN(g.minutes); });
    var rounds = uniqueSorted(timed.map(function (g) { return g.minutes; }), function (a, b) { return a - b; });
    var courts = uniqueSorted(timed.map(function (g) { return g.court; }), courtSort);
    // A slot can hold more than one game (e.g. a forfeit listed in the same
    // court and time as a real game). Keep them all, refereed games first.
    var grid = rounds.map(function () { return courts.map(function () { return []; }); });
    timed.forEach(function (g) {
      grid[rounds.indexOf(g.minutes)][courts.indexOf(g.court)].push(g);
    });
    grid.forEach(function (row) {
      row.forEach(function (slot) {
        var refereed = slot.filter(function (g) { return g.officials.referee; });
        var rest = slot.filter(function (g) { return !g.officials.referee; });
        slot.splice.apply(slot, [0, slot.length].concat(refereed, rest));
      });
    });
    return { rounds: rounds, courts: courts, grid: grid };
  }

  // Officials on a break: not rostered in a round, but with games both before and
  // after it. Only referees, umpires and trainees are listed, but any spot (coach
  // and scorer included) counts as being rostered. Walkovers still count as rostered.
  var ON_COURT_ROLES = ['referee', 'umpire', 'traineeReferee', 'traineeUmpire'];

  function fold(name) { return String(name).trim().replace(/\s+/g, ' ').toLowerCase(); }

  function offDuty(board) {
    var spelling = {};
    var listable = {};
    var first = {};
    var last = {};
    var onByRound = board.rounds.map(function () { return {}; });
    board.grid.forEach(function (row, i) {
      row.forEach(function (slot) {
        slot.forEach(function (game) {
          ROLES.forEach(function (role) {
            var name = game.officials[role.key];
            if (!name) return;
            var k = fold(name);
            if (!(k in spelling)) spelling[k] = name.trim().replace(/\s+/g, ' ');
            if (ON_COURT_ROLES.indexOf(role.key) >= 0) listable[k] = true;
            first[k] = Math.min(k in first ? first[k] : Infinity, board.rounds[i]);
            last[k] = Math.max(k in last ? last[k] : -Infinity, board.rounds[i]);
            onByRound[i][k] = true;
          });
        });
      });
    });
    var people = Object.keys(listable).sort(function (a, b) { return spelling[a].localeCompare(spelling[b]); });
    return board.rounds.map(function (minutes, i) {
      return people
        .filter(function (k) { return !onByRound[i][k] && first[k] < minutes && last[k] > minutes; })
        .map(function (k) { return spelling[k]; });
    });
  }

  // Officials booked in two places at once. Within a venue that means the same
  // round; across venues, games whose times overlap (each venue's own round
  // length). Being listed twice in one game counts too. Games removed from the
  // TV (double-ups) and walkovers (not played) are left out.
  // Returns { "gameId|roleKey": [{ id, venue, court, minutes, roleKey }, ...] }:
  // for each booking, the other bookings it clashes with.
  function activeGames(games) {
    return games.filter(function (g) { return !g.hidden && !g.walkover && !Number.isNaN(g.minutes); });
  }

  // Round length per "venue|date", for working out which games overlap.
  function roundLengths(games) {
    var rounds = {};
    games.forEach(function (g) {
      if (Number.isNaN(g.minutes)) return;
      var vd = g.venue + '|' + g.date;
      (rounds[vd] = rounds[vd] || []).push(g.minutes);
    });
    var lengths = {};
    Object.keys(rounds).forEach(function (vd) {
      lengths[vd] = roundLength(uniqueSorted(rounds[vd], function (a, b) { return a - b; }));
    });
    return lengths;
  }

  // Can one person do both games? Same venue: not in the same round. Different
  // venues: not if the times overlap. The same game twice: no.
  function gamesClash(a, b, lengths) {
    if (a === b) return true;
    if (a.date !== b.date) return false;
    if (a.venue === b.venue) return a.minutes === b.minutes;
    var aEnd = a.minutes + (lengths[a.venue + '|' + a.date] || DEFAULT_ROUND_LENGTH);
    var bEnd = b.minutes + (lengths[b.venue + '|' + b.date] || DEFAULT_ROUND_LENGTH);
    return a.minutes < bEnd && b.minutes < aEnd;
  }

  function booking(game, roleKey) {
    return { id: game.id, venue: game.venue, court: game.court, minutes: game.minutes, roleKey: roleKey };
  }

  // Officials booked in two places at once. Within a venue that means the same
  // round; across venues, games whose times overlap (each venue's own round
  // length). Being listed twice in one game counts too. Games removed from the
  // TV (double-ups) and walkovers (not played) are left out.
  // Returns { "gameId|roleKey": [{ id, venue, court, minutes, roleKey }, ...] }:
  // for each booking, the other bookings it clashes with.
  function doubleBookings(games) {
    var active = activeGames(games);
    var lengths = roundLengths(active);
    var byPerson = {};
    active.forEach(function (g) {
      ROLES.forEach(function (r) {
        var name = g.officials[r.key];
        if (!name || !fold(name)) return;
        var k = g.date + '|' + fold(name);
        (byPerson[k] = byPerson[k] || []).push({ game: g, roleKey: r.key });
      });
    });
    var out = {};
    function add(a, b) {
      var k = a.game.id + '|' + a.roleKey;
      (out[k] = out[k] || []).push(booking(b.game, b.roleKey));
    }
    Object.keys(byPerson).forEach(function (k) {
      var list = byPerson[k];
      for (var i = 0; i < list.length; i++) {
        for (var j = i + 1; j < list.length; j++) {
          if (gamesClash(list[i].game, list[j].game, lengths)) { add(list[i], list[j]); add(list[j], list[i]); }
        }
      }
    });
    return out;
  }

  // Who can't take this spot because they're already in a game at the same time.
  // Returns { foldedName: { id, venue, court, minutes, roleKey } } (their first clash).
  function busyAt(games, game, roleKey) {
    var active = activeGames(games);
    var lengths = roundLengths(active);
    var out = {};
    active.forEach(function (g) {
      if (!gamesClash(game, g, lengths)) return;
      ROLES.forEach(function (r) {
        if (g === game && r.key === roleKey) return;
        var name = g.officials[r.key];
        if (!name || !fold(name) || out[fold(name)]) return;
        out[fold(name)] = booking(g, r.key);
      });
    });
    return out;
  }

  function roundLength(rounds) {
    if (rounds.length < 2) return DEFAULT_ROUND_LENGTH;
    var counts = {};
    for (var i = 1; i < rounds.length; i++) {
      var gap = rounds[i] - rounds[i - 1];
      counts[gap] = (counts[gap] || 0) + 1;
    }
    var best = null;
    Object.keys(counts).forEach(function (k) {
      var gap = Number(k);
      if (best === null || counts[k] > counts[best] || (counts[k] === counts[best] && gap < best)) best = gap;
    });
    return best;
  }

  function phase(rounds, nowMinutes, roundLen) {
    if (!rounds.length) return { state: 'empty', nowIndex: -1, nextIndex: -1 };
    if (nowMinutes < rounds[0]) return { state: 'before', nowIndex: -1, nextIndex: 0 };
    var nowIndex = 0;
    for (var i = 0; i < rounds.length; i++) if (rounds[i] <= nowMinutes) nowIndex = i;
    var last = rounds.length - 1;
    if (nowIndex < last) return { state: 'running', nowIndex: nowIndex, nextIndex: nowIndex + 1 };
    var state = nowMinutes < rounds[last] + roundLen ? 'final' : 'done';
    return { state: state, nowIndex: last, nextIndex: -1 };
  }

  function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  }

  function countdownText(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = String(s % 60).padStart(2, '0');
    return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec;
  }

  function officialStatus(game) {
    if (!game.officials.referee) return 'none';
    if (!game.officials.umpire) return 'solo';
    return 'full';
  }

  return {
    usefulDivision: usefulDivision,
    ROLES: ROLES,
    REQUIRED_HEADERS: REQUIRED_HEADERS,
    parseTime: parseTime,
    formatTime: formatTime,
    shortTime: shortTime,
    rowsToGames: rowsToGames,
    unreadableTimes: unreadableTimes,
    listVenues: listVenues,
    listDates: listDates,
    formatDate: formatDate,
    defaultDate: defaultDate,
    sameDate: sameDate,
    gamesFor: gamesFor,
    courtSort: courtSort,
    buildBoard: buildBoard,
    offDuty: offDuty,
    doubleBookings: doubleBookings,
    busyAt: busyAt,
    foldName: fold,
    roundLength: roundLength,
    phase: phase,
    minutesOfDay: minutesOfDay,
    countdownText: countdownText,
    officialStatus: officialStatus
  };
});
