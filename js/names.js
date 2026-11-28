// Officials' names: the roster for autofill, matching, and names remembered on this laptop.
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode ? { Schedule: require('./schedule.js') } : { Schedule: root.RAD.Schedule };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Names: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var Schedule = deps.Schedule;
  var REMEMBERED_KEY = 'rad.rememberedNames';

  function normalize(name) {
    return String(name == null ? '' : name).trim().replace(/\s+/g, ' ');
  }

  function fold(name) {
    return normalize(name).toLowerCase();
  }

  function sameName(a, b) {
    return fold(a) === fold(b);
  }

  function byName(a, b) {
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  }

  function mergePool() {
    var seen = {};
    var out = [];
    Array.prototype.forEach.call(arguments, function (list) {
      (list || []).forEach(function (name) {
        var n = normalize(name);
        var k = n.toLowerCase();
        if (!n || seen[k]) return;
        seen[k] = true;
        out.push(n);
      });
    });
    return out.sort(byName);
  }

  function rosterFromGames(games) {
    var names = [];
    games.forEach(function (g) {
      Schedule.ROLES.forEach(function (r) { if (g.officials[r.key]) names.push(g.officials[r.key]); });
    });
    return mergePool(names);
  }

  function suggest(query, pool, limit) {
    var q = fold(query);
    if (!q) return [];
    var max = limit == null ? 8 : limit;
    var whole = [];
    var word = [];
    pool.forEach(function (name) {
      var n = fold(name);
      if (n.indexOf(q) === 0) whole.push(name);
      else if (n.split(' ').some(function (w) { return w.indexOf(q) === 0; })) word.push(name);
    });
    return whole.sort(byName).concat(word.sort(byName)).slice(0, max);
  }

  function loadRemembered(storage) {
    try {
      var list = JSON.parse(storage.getItem(REMEMBERED_KEY) || '[]');
      return Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) {
      return [];
    }
  }

  function rememberName(storage, name, pool) {
    var n = normalize(name);
    if (!n) return false;
    var stored = loadRemembered(storage);
    var known = (pool || []).concat(stored).some(function (x) { return sameName(x, n); });
    if (known) return false;
    stored.push(n);
    storage.setItem(REMEMBERED_KEY, JSON.stringify(stored));
    return true;
  }

  return {
    normalize: normalize,
    sameName: sameName,
    rosterFromGames: rosterFromGames,
    mergePool: mergePool,
    suggest: suggest,
    loadRemembered: loadRemembered,
    rememberName: rememberName
  };
});
