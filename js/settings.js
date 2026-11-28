// Export / import of the lists this laptop remembers (names, problem teams,
// walkovers, removed games, shot clocks, theme), so a supervisor can carry them
// to another laptop or to the installed web version. Importing merges: nothing
// already on this laptop is lost.
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode ? { Names: require('./names.js') } : { Names: root.RAD.Names };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Settings: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var Names = deps.Names;
  var APP = 'waverley-referee-appointments';
  var LISTS = ['rad.rememberedNames', 'rad.problemTeams'];
  var MAPS = ['rad.walkovers', 'rad.hidden', 'rad.shotClocks'];
  var VALUES = ['rad.theme', 'rad.lastVenue', 'rad.sidebar'];
  var KEYS = LISTS.concat(MAPS, VALUES);

  function parse(text, fallback) {
    try {
      var v = JSON.parse(text);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function exportSettings(storage, now) {
    var d = now || new Date();
    var data = {};
    KEYS.forEach(function (k) {
      var v = storage.getItem(k);
      if (v != null) data[k] = v;
    });
    return {
      app: APP,
      version: 1,
      exported: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
      data: data
    };
  }

  function importSettings(storage, file) {
    if (!file || file.app !== APP || !file.data || typeof file.data !== 'object') {
      throw new Error('This is not a Waverley settings file.');
    }
    var summary = { names: 0, problemTeams: 0, walkovers: 0, hidden: 0, shotClocks: 0 };
    var countKey = {
      'rad.rememberedNames': 'names', 'rad.problemTeams': 'problemTeams',
      'rad.walkovers': 'walkovers', 'rad.hidden': 'hidden', 'rad.shotClocks': 'shotClocks'
    };

    LISTS.forEach(function (k) {
      if (!(k in file.data)) return;
      var mine = parse(storage.getItem(k), []);
      var theirs = parse(file.data[k], []);
      if (!Array.isArray(mine)) mine = [];
      if (!Array.isArray(theirs)) return;
      var added = 0;
      theirs.forEach(function (name) {
        if (typeof name !== 'string' || !Names.normalize(name)) return;
        if (mine.some(function (m) { return Names.sameName(m, name); })) return;
        mine.push(Names.normalize(name));
        added++;
      });
      storage.setItem(k, JSON.stringify(mine));
      summary[countKey[k]] = added;
    });

    MAPS.forEach(function (k) {
      if (!(k in file.data)) return;
      var mine = parse(storage.getItem(k), {});
      var theirs = parse(file.data[k], {});
      if (!mine || typeof mine !== 'object' || Array.isArray(mine)) mine = {};
      if (!theirs || typeof theirs !== 'object' || Array.isArray(theirs)) return;
      var added = 0;
      Object.keys(theirs).forEach(function (entry) {
        if (!(entry in mine)) added++;
        mine[entry] = theirs[entry];
      });
      storage.setItem(k, JSON.stringify(mine));
      summary[countKey[k]] = added;
    });

    VALUES.forEach(function (k) {
      if (typeof file.data[k] === 'string') storage.setItem(k, file.data[k]);
    });

    return summary;
  }

  return { exportSettings: exportSettings, importSettings: importSettings };
});
