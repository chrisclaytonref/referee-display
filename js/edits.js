// Edits to officials' names: single changes, "Replace official", and the
// difference from the loaded file that is autosaved for crash recovery.
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode
    ? { Schedule: require('./schedule.js'), Names: require('./names.js') }
    : { Schedule: root.RAD.Schedule, Names: root.RAD.Names };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Edits: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var Schedule = deps.Schedule;
  var Names = deps.Names;
  var ROLE_KEYS = Schedule.ROLES.map(function (r) { return r.key; });

  function key(gameId, roleKey) {
    return gameId + '|' + roleKey;
  }

  function createState(games) {
    var original = new Map();
    games.forEach(function (g) {
      ROLE_KEYS.forEach(function (k) { original.set(key(g.id, k), g.officials[k] || ''); });
    });
    return { games: games, original: original };
  }

  function findGame(state, gameId) {
    for (var i = 0; i < state.games.length; i++) if (state.games[i].id === gameId) return state.games[i];
    return null;
  }

  function setOfficial(state, gameId, roleKey, name) {
    if (ROLE_KEYS.indexOf(roleKey) < 0) throw new Error('Unknown role: ' + roleKey);
    var game = findGame(state, gameId);
    if (!game) throw new Error('Unknown game: ' + gameId);
    var value = Names.normalize(name);
    if ((game.officials[roleKey] || '') === value) return false;
    game.officials[roleKey] = value;
    return true;
  }

  function planReplace(games, opts) {
    if (!Names.normalize(opts.from)) return [];
    var plan = [];
    games.forEach(function (g) {
      if (g.venue !== opts.venue || g.date !== opts.date) return;
      if (!(g.minutes >= opts.fromMinutes && g.minutes > opts.nowMinutes)) return;
      ROLE_KEYS.forEach(function (k) {
        if (g.officials[k] && Names.sameName(g.officials[k], opts.from)) {
          plan.push({ gameId: g.id, roleKey: k, minutes: g.minutes, court: g.court });
        }
      });
    });
    return plan.sort(function (a, b) {
      return a.minutes - b.minutes || Schedule.courtSort(a.court, b.court);
    });
  }

  function applyReplace(state, plan, to) {
    var changed = 0;
    plan.forEach(function (p) { if (setOfficial(state, p.gameId, p.roleKey, to)) changed++; });
    return changed;
  }

  function diff(state) {
    var out = {};
    state.games.forEach(function (g) {
      ROLE_KEYS.forEach(function (k) {
        var v = g.officials[k] || '';
        if (state.original.get(key(g.id, k)) !== v) out[key(g.id, k)] = v;
      });
    });
    return out;
  }

  function applyDiff(state, changes) {
    var applied = 0;
    Object.keys(changes || {}).forEach(function (k) {
      var bar = k.lastIndexOf('|');
      var gameId = k.slice(0, bar);
      var roleKey = k.slice(bar + 1);
      if (ROLE_KEYS.indexOf(roleKey) < 0 || !findGame(state, gameId)) return;
      setOfficial(state, gameId, roleKey, changes[k]);
      applied++;
    });
    return applied;
  }

  function valuesFor(state, keys) {
    var out = {};
    keys.forEach(function (k) {
      var bar = k.lastIndexOf('|');
      var game = findGame(state, k.slice(0, bar));
      var roleKey = k.slice(bar + 1);
      if (game && ROLE_KEYS.indexOf(roleKey) >= 0) out[k] = game.officials[roleKey] || '';
    });
    return out;
  }

  // Walkovers and games removed from the TV live on this laptop (not in the Excel
  // file, whose format stays as exported), keyed by date and game number so they
  // survive reloads and saved copies.
  var FLAG_KEYS = { walkover: 'rad.walkovers', hidden: 'rad.hidden' };

  function setFlag(state, gameId, flag, on) {
    var game = findGame(state, gameId);
    if (!game) throw new Error('Unknown game: ' + gameId);
    if (game[flag] === !!on) return false;
    game[flag] = !!on;
    return true;
  }

  function loadFlags(storage, flag) {
    try {
      var map = JSON.parse(storage.getItem(FLAG_KEYS[flag]) || '{}');
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    } catch (e) {
      return {};
    }
  }

  function saveFlag(storage, flag, date, gameId, on) {
    var map = loadFlags(storage, flag);
    var k = date + '|' + gameId;
    if (on) map[k] = true;
    else delete map[k];
    storage.setItem(FLAG_KEYS[flag], JSON.stringify(map));
  }

  function applyFlags(games, flag, map) {
    var count = 0;
    games.forEach(function (g) {
      g[flag] = map[g.date + '|' + g.id] === true;
      if (g[flag]) count++;
    });
    return count;
  }

  // Shot clock per game: '' (none), '14' or '24' seconds. Remembered on this
  // laptop by date and game number, like walkovers.
  var SHOT_CLOCK_KEY = 'rad.shotClocks';
  var SHOT_CLOCKS = ['', '14', '24'];

  function setShotClock(state, gameId, value) {
    var v = String(value == null ? '' : value);
    if (SHOT_CLOCKS.indexOf(v) < 0) throw new Error('Unknown shot clock: ' + value);
    var game = findGame(state, gameId);
    if (!game) throw new Error('Unknown game: ' + gameId);
    if ((game.shotClock || '') === v) return false;
    game.shotClock = v;
    return true;
  }

  function loadShotClocks(storage) {
    try {
      var map = JSON.parse(storage.getItem(SHOT_CLOCK_KEY) || '{}');
      return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    } catch (e) {
      return {};
    }
  }

  function saveShotClock(storage, date, gameId, value) {
    var map = loadShotClocks(storage);
    var k = date + '|' + gameId;
    if (value === '14' || value === '24') map[k] = value;
    else delete map[k];
    storage.setItem(SHOT_CLOCK_KEY, JSON.stringify(map));
  }

  function applyShotClocks(games, map) {
    var count = 0;
    games.forEach(function (g) {
      var v = map[g.date + '|' + g.id];
      g.shotClock = v === '14' || v === '24' ? v : '';
      if (g.shotClock) count++;
    });
    return count;
  }

  // Problem teams (behaviour) are remembered by team name on this laptop, so a
  // team flagged in one roster is already flagged in the next.
  var PROBLEM_KEY = 'rad.problemTeams';

  function loadProblemTeams(storage) {
    try {
      var list = JSON.parse(storage.getItem(PROBLEM_KEY) || '[]');
      return Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string' && Names.normalize(x); }) : [];
    } catch (e) {
      return [];
    }
  }

  function isProblemTeam(list, team) {
    return !!Names.normalize(team) && list.some(function (t) { return Names.sameName(t, team); });
  }

  function setProblemTeam(storage, team, on) {
    var name = Names.normalize(team);
    if (!name) return;
    var current = loadProblemTeams(storage);
    if (on && isProblemTeam(current, name)) return; // keep the first spelling
    var list = current.filter(function (t) { return !Names.sameName(t, name); });
    if (on) list.push(name);
    list.sort(function (a, b) { return a.localeCompare(b); });
    storage.setItem(PROBLEM_KEY, JSON.stringify(list));
  }

  function applyProblemTeams(games, list) {
    var count = 0;
    games.forEach(function (g) {
      g.homeProblem = isProblemTeam(list, g.home);
      g.awayProblem = isProblemTeam(list, g.away);
      if (g.homeProblem || g.awayProblem) count++;
    });
    return count;
  }

  function autosaveKey(fileName, dates) {
    return 'rad.autosave.' + fileName + '|' + dates.join(',');
  }

  return {
    createState: createState,
    setOfficial: setOfficial,
    planReplace: planReplace,
    applyReplace: applyReplace,
    diff: diff,
    applyDiff: applyDiff,
    valuesFor: valuesFor,
    setWalkover: function (state, id, on) { return setFlag(state, id, 'walkover', on); },
    loadWalkovers: function (storage) { return loadFlags(storage, 'walkover'); },
    saveWalkover: function (storage, date, id, on) { saveFlag(storage, 'walkover', date, id, on); },
    applyWalkovers: function (games, map) { return applyFlags(games, 'walkover', map); },
    setHidden: function (state, id, on) { return setFlag(state, id, 'hidden', on); },
    loadHidden: function (storage) { return loadFlags(storage, 'hidden'); },
    saveHidden: function (storage, date, id, on) { saveFlag(storage, 'hidden', date, id, on); },
    applyHidden: function (games, map) { return applyFlags(games, 'hidden', map); },
    setShotClock: setShotClock,
    loadShotClocks: loadShotClocks,
    saveShotClock: saveShotClock,
    applyShotClocks: applyShotClocks,
    loadProblemTeams: loadProblemTeams,
    isProblemTeam: isProblemTeam,
    setProblemTeam: setProblemTeam,
    applyProblemTeams: applyProblemTeams,
    autosaveKey: autosaveKey
  };
});
