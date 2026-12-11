// Pure rendering for the TV display: header text and the court-columns board as HTML.
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode ? { Schedule: require('./schedule.js') } : { Schedule: root.RAD.Schedule };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { DisplayView: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var S = deps.Schedule;

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function headerText(ph, rounds, secondsToNext) {
    switch (ph.state) {
      case 'before':
        return { label: 'First games ' + S.formatTime(rounds[ph.nextIndex]), countdown: 'starts in ' + S.countdownText(secondsToNext) };
      case 'running':
        return { label: 'Next round ' + S.formatTime(rounds[ph.nextIndex]), countdown: 'starts in ' + S.countdownText(secondsToNext) };
      case 'final':
        return { label: 'Final round', countdown: '' };
      case 'done':
        return { label: "That's all for today", countdown: '' };
      default:
        return { label: '', countdown: '' };
    }
  }

  function roundState(i, ph) {
    if (ph.state === 'done') return 'past';
    if (i === ph.nowIndex) return 'now';
    if (i === ph.nextIndex) return 'next';
    if (ph.nowIndex >= 0 && i < ph.nowIndex) return 'past';
    return 'later';
  }

  // "Saturday U10 Boys Section 04" -> "U10 Boys Section 04": the day is the same for every game.
  function shortDivision(division) {
    return String(division || '').replace(/^(mon|tues|wednes|thurs|fri|satur|sun)day\s+/i, '');
  }

  // Icon: Phosphor "timer" (bold), MIT licence (img/icons/LICENSE-Phosphor.txt).
  var CLOCK_ICON = '<svg class="clock-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">' +
    '<path d="M128,44a96,96,0,1,0,96,96A96.11,96.11,0,0,0,128,44Zm0,168a72,72,0,1,1,72-72A72.08,72.08,0,0,1,128,212ZM164.49,99.51a12,12,0,0,1,0,17l-28,28a12,12,0,0,1-17-17l28-28A12,12,0,0,1,164.49,99.51ZM92,16A12,12,0,0,1,104,4h48a12,12,0,0,1,0,24H104A12,12,0,0,1,92,16Z"/></svg>';

  // Short labels so each trainee, coach or scorer fits on one line on the TV.
  var SHORT_ROLE = {
    traineeReferee: 'T(R)',
    traineeUmpire: 'T(U)',
    coach1: 'RC',
    coach2: 'RC',
    scorer1: 'S',
    scorer2: 'S'
  };

  function officialsHTML(game) {
    var status = S.officialStatus(game);
    if (status === 'none') return '<div class="none-off">No officials</div>';
    var o = game.officials;
    var html = '<div class="main-off">' + esc(o.referee) + (status === 'solo' ? ' <span class="solo">SOLO</span>' : '') + '</div>';
    if (o.umpire) html += '<div class="main-off">' + esc(o.umpire) + '</div>';
    S.ROLES.forEach(function (r) {
      if (r.key === 'referee' || r.key === 'umpire' || !o[r.key]) return;
      html += '<div class="extra-off"><span class="role-tag">' + esc(SHORT_ROLE[r.key]) + '</span> ' + esc(o[r.key]) + '</div>';
    });
    return html;
  }

  function slotHTML(games, state, i, minutes) {
    if (!games.length) return '<div class="card ' + state + ' empty" data-round="' + i + '">—</div>';
    if (games.length === 1) return cardHTML(games[0], state, i, minutes);
    return '<div class="slot">' + games.map(function (g) { return cardHTML(g, state, i, minutes); }).join('') + '</div>';
  }

  function cardHTML(game, state, i, minutes) {
    var cls = 'card ' + state + (game.walkover ? ' walkover' : S.officialStatus(game) === 'none' ? ' no-officials' : '');
    return '<div class="' + cls + '" data-round="' + i + '">' +
      (game.division ? '<div class="division">' + esc(shortDivision(game.division)) + '</div>' : '') +
      (game.shotClock ? '<div class="shot-clock">' + CLOCK_ICON + esc(game.shotClock) + ' second shot clock</div>' : '') +
      '<div class="teams"><span class="team' + (game.homeProblem ? ' problem' : '') + '">' + esc(game.home) + '</span> <span class="vs">v</span> <span class="team' + (game.awayProblem ? ' problem' : '') + '">' + esc(game.away) + '</span></div>' +
      '<div class="officials">' + officialsHTML(game) + '</div>' +
      '</div>';
  }

  // Focus mode shows just the round on now (or the first to come), the next one and
  // the one after, bigger. Returns the round indexes to show.
  var FOCUS_ROUNDS = 3;
  function focusRounds(board, ph) {
    var start = ph.nowIndex >= 0 ? ph.nowIndex : ph.nextIndex >= 0 ? ph.nextIndex : 0;
    var out = [];
    for (var i = start; i < Math.min(board.rounds.length, start + FOCUS_ROUNDS); i++) out.push(i);
    return out;
  }

  // opts: { focus: true } for focus mode.
  function boardHTML(board, ph, venue, date, opts) {
    if (ph.state === 'empty' || !board.rounds.length) {
      return '<div class="no-games">No games for ' + esc(venue) + ' on ' + esc(date) + '</div>';
    }
    var focus = !!(opts && opts.focus);
    var shown = focus ? focusRounds(board, ph) : null;
    var html = '<div class="board' + (focus ? ' focus' : '') + '" style="--courts:' + board.courts.length + '">';
    html += '<div class="corner"></div>';
    board.courts.forEach(function (c) { html += '<div class="court-head">' + esc(c) + '</div>'; });
    var off = S.offDuty(board);
    board.rounds.forEach(function (minutes, i) {
      if (shown && shown.indexOf(i) < 0) return;
      var state = roundState(i, ph);
      html += '<div class="round-label ' + state + '" data-round="' + i + '">' +
        '<div class="rl-time">' + esc(S.shortTime(minutes)) + '</div>' +
        (state === 'now' || state === 'next' ? '<div class="rl-state">' + state.toUpperCase() + '</div>' : '') +
        (off[i].length
          ? '<div class="rl-off"><div class="rl-off-title">Not rostered</div>' +
            off[i].map(function (n) { return '<div>' + esc(n) + '</div>'; }).join('') + '</div>'
          : '') +
        '</div>';
      board.grid[i].forEach(function (games) { html += slotHTML(games, state, i, minutes); });
    });
    return html + '</div>';
  }

  return { headerText: headerText, boardHTML: boardHTML, focusRounds: focusRounds, escapeHTML: esc };
});
