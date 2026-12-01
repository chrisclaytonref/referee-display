// Editor page (laptop): load the file, pick venue/date, edit names, drive the
// TV displays, replace an official, preview the clock, and save to Excel.
(function () {
  'use strict';

  var S = RAD.Schedule;
  var N = RAD.Names;
  var E = RAD.Edits;
  var W = RAD.Workbook;
  var AC = RAD.Autocomplete;

  var LAST_VENUE_KEY = 'rad.lastVenue';
  var SIDEBAR_KEY = 'rad.sidebar';
  var EXTRA_ROLES = S.ROLES.filter(function (r) { return r.key !== 'referee' && r.key !== 'umpire'; });
  var MAIN_ROLES = S.ROLES.filter(function (r) { return r.key === 'referee' || r.key === 'umpire'; });

  var storage = (function () {
    try {
      var t = '__rad_test__';
      localStorage.setItem(t, t);
      localStorage.removeItem(t);
      return localStorage;
    } catch (e) {
      var mem = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
      };
    }
  })();

  var app = {
    fileName: '',
    workbook: null,
    state: null,
    dates: [],
    venue: '',
    date: '',
    fileRoster: [],
    clockOffsetMs: 0,
    savedDiff: '{}',
    written: [] // "gameId|roleKey" cells already written into the workbook by a save
  };

  function $(id) { return document.getElementById(id); }

  var ui = {
    file: $('file'),
    venueList: $('venue-list'),
    title: $('title'),
    summary: $('summary'),
    sidebarToggle: $('sidebar-toggle'),
    sidebarToggleLabel: $('sidebar-toggle-label'),
    date: $('date'),
    dateWrap: $('date-wrap'),
    openDisplay: $('open-display'),
    replace: $('replace'),
    save: $('save'),
    pretend: $('pretend'),
    realTime: $('real-time'),
    badge: $('preview-badge'),
    banners: $('banners'),
    games: $('games'),
    dialog: $('replace-dialog'),
    replaceFrom: $('replace-from'),
    replaceTo: $('replace-to'),
    replaceStart: $('replace-start'),
    replaceNone: $('replace-none'),
    replacePreview: $('replace-preview'),
    replaceApply: $('replace-apply'),
    replaceCancel: $('replace-cancel')
  };

  // ---- helpers -------------------------------------------------------------

  function effectiveNow() {
    return new Date(Date.now() + app.clockOffsetMs);
  }

  function setBanner(id, kind, text) {
    var existing = document.querySelector('.banner[data-id="' + id + '"]');
    if (!text) { if (existing) existing.remove(); return; }
    var b = existing || document.createElement('div');
    b.className = 'banner ' + kind;
    b.dataset.id = id;
    b.textContent = text;
    if (!existing) ui.banners.appendChild(b);
  }

  function pool() {
    return N.mergePool(N.rosterFromGames(app.state ? app.state.games : []), N.loadRemembered(storage));
  }

  function currentGames() {
    return S.gamesFor(app.state.games, app.venue, app.date);
  }

  function roleLabel(key) {
    for (var i = 0; i < S.ROLES.length; i++) if (S.ROLES[i].key === key) return S.ROLES[i].header;
    return key;
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
  }

  function fillSelect(select, values, selected) {
    select.innerHTML = '';
    values.forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      if (v === selected) o.selected = true;
      select.appendChild(o);
    });
  }

  // ---- display hub ---------------------------------------------------------

  var hub = RAD.Channel.createEditorHub(window, function (venue, date) {
    if (!app.state) return null;
    return {
      rad: 1,
      type: 'state',
      venue: venue,
      date: date,
      games: S.gamesFor(app.state.games, venue, date).filter(function (g) { return !g.hidden; }),
      clockOffsetMs: app.clockOffsetMs
    };
  });

  // ---- loading -------------------------------------------------------------

  function readFile(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
      r.readAsArrayBuffer(file);
    });
  }

  async function loadFile(file) {
    if (!file) return;
    var result;
    try {
      result = await W.loadWorkbook(await readFile(file));
    } catch (err) {
      setBanner('error', 'error', "Couldn't open " + file.name + ': ' + (err && err.message ? err.message : err));
      return;
    }
    if (app.state && E.diff(app.state) && JSON.stringify(E.diff(app.state)) !== app.savedDiff &&
        !confirm('You have unsaved name changes in ' + app.fileName + '. Open ' + file.name + ' anyway? (They stay recoverable if you reopen that file.)')) {
      return;
    }
    setBanner('error', 'error', '');
    setBanner('status', 'ok', '');

    app.fileName = file.name;
    app.workbook = result.workbook;
    app.written = [];
    E.applyWalkovers(result.games, E.loadWalkovers(storage));
    E.applyHidden(result.games, E.loadHidden(storage));
    E.applyShotClocks(result.games, E.loadShotClocks(storage));
    E.applyProblemTeams(result.games, E.loadProblemTeams(storage));
    app.state = E.createState(result.games);
    app.fileRoster = N.rosterFromGames(result.games);
    app.dates = S.listDates(result.games);
    app.date = S.defaultDate(app.dates, new Date());
    var venues = S.listVenues(result.games);
    var last = storage.getItem(LAST_VENUE_KEY);
    app.venue = venues.indexOf(last) >= 0 ? last : venues[0];

    fillSelect(ui.date, app.dates, app.date);
    ui.dateWrap.hidden = app.dates.length < 2;
    [ui.openDisplay, ui.replace, ui.save].forEach(function (b) { b.disabled = false; });
    document.title = file.name + ' · Referee Appointments';

    app.savedDiff = '{}';
    offerRestore();
    showDateWarning();
    showUnreadableTimes(result.games);
    render();
    hub.broadcast();
    if (RAD.Usage) RAD.Usage.track('file-loaded');
  }

  function showUnreadableTimes(games) {
    var bad = S.unreadableTimes(games);
    setBanner('times', 'warn', bad.length
      ? bad.length + ' game' + (bad.length === 1 ? ' has a' : 's have a') + " time that couldn't be read, so " +
        (bad.length === 1 ? "it isn't" : "they aren't") + ' shown: ' +
        bad.map(function (g) { return '#' + g.id + ' ' + g.home + ' v ' + g.away + ' (time "' + g.time + '")'; }).join('; ')
      : '');
  }

  function offerRestore() {
    var key = E.autosaveKey(app.fileName, app.dates);
    var saved;
    try { saved = JSON.parse(storage.getItem(key) || '{}'); } catch (e) { saved = {}; }
    var count = Object.keys(saved || {}).length;
    if (!count) return;
    if (confirm('Restore ' + count + ' unsaved name change' + (count === 1 ? '' : 's') + ' from earlier?')) {
      E.applyDiff(app.state, saved);
    } else {
      storage.removeItem(key);
    }
  }

  function showDateWarning() {
    var today = S.formatDate(new Date());
    setBanner('date', 'warn', app.date && app.date !== today
      ? 'This file is for ' + app.date + ', but today is ' + today + '. Times are shown as if the games were today.'
      : '');
  }

  // ---- games list ----------------------------------------------------------

  function render() {
    var games = currentGames();
    var board = S.buildBoard(games);
    ui.games.innerHTML = '';
    renderVenueList();
    updateSummary();

    board.rounds.forEach(function (minutes, i) {
      var section = el('section', 'round');
      var head = el('div', 'round-head');
      head.appendChild(el('h2', null, S.formatTime(minutes)));
      head.appendChild(el('span', 'col-caption', 'Referee'));
      head.appendChild(el('span', 'col-caption', 'Umpire'));
      section.appendChild(head);
      board.grid[i].forEach(function (slot) {
        slot.forEach(function (game) { section.appendChild(gameRow(game)); });
      });
      ui.games.appendChild(section);
    });
    if (!board.rounds.length) ui.games.appendChild(el('p', 'no-games', 'No games for this venue on this date.'));
  }

  // Venues down the left: click one to show its games.
  function renderVenueList() {
    var venues = S.listVenues(app.state.games.filter(function (g) { return g.date === app.date; }));
    ui.venueList.innerHTML = '';
    venues.forEach(function (v) {
      var b = el('button', 'venue-btn');
      b.type = 'button';
      b.dataset.venue = v;
      if (v === app.venue) b.setAttribute('aria-current', 'true');
      b.appendChild(el('span', 'venue-name', v));
      b.appendChild(el('span', 'venue-count', String(S.gamesFor(app.state.games, v, app.date).length)));
      b.addEventListener('click', function () { selectVenue(v); });
      ui.venueList.appendChild(b);
    });
  }

  function selectVenue(venue) {
    app.venue = venue;
    storage.setItem(LAST_VENUE_KEY, venue);
    render();
  }

  function longDate(ddmmyyyy) {
    var p = String(ddmmyyyy).split('/');
    var d = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
    if (isNaN(d.getTime())) return ddmmyyyy;
    return d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' });
  }

  function updateSummary() {
    if (!app.state) return;
    var games = currentGames();
    var noRef = games.filter(function (g) { return !g.officials.referee; }).length;
    var walkovers = games.filter(function (g) { return g.walkover; }).length;
    var removed = games.filter(function (g) { return g.hidden; }).length;
    ui.title.textContent = app.venue;
    ui.summary.textContent = longDate(app.date) + ': ' + games.length + ' games' +
      (noRef ? ', ' + noRef + ' without a referee' : '') +
      (walkovers ? ', ' + walkovers + ' walkover' + (walkovers === 1 ? '' : 's') : '') +
      (removed ? ', ' + removed + ' removed from TV' : '');
  }

  function gameRow(game) {
    var row = el('div', 'game');
    row.dataset.id = game.id;
    // Just the court number is shown; "Court" stays in the text for screen readers.
    var court = el('div', 'court');
    var m = /^(\D*?)(\d+)$/.exec(game.court);
    if (m && m[1]) {
      court.appendChild(el('span', 'visually-hidden', m[1]));
      court.appendChild(document.createTextNode(m[2]));
    } else {
      court.textContent = game.court;
    }
    row.appendChild(court);
    var info = el('div', 'info');
    info.appendChild(el('div', 'division', game.division));
    row.appendChild(info);
    var teams = el('div', 'teams');
    teams.appendChild(teamFlag(game, 'home'));
    teams.appendChild(document.createTextNode(' '));
    teams.appendChild(el('span', 'vs', 'v'));
    teams.appendChild(document.createTextNode(' '));
    teams.appendChild(teamFlag(game, 'away'));
    info.appendChild(teams);
    var flags = el('div', 'flags');
    flags.appendChild(el('span', 'no-ref-label', 'No referee'));
    flags.appendChild(el('span', 'hidden-label', 'Not shown on TV'));
    info.appendChild(flags);
    MAIN_ROLES.forEach(function (r) { row.appendChild(roleInput(game, r, row)); });

    var actions = el('div', 'actions');
    var wo = el('label', 'walkover-label');
    var box = el('input', 'walkover-box');
    box.type = 'checkbox';
    box.checked = !!game.walkover;
    box.addEventListener('change', function () {
      if (!E.setWalkover(app.state, game.id, box.checked)) return;
      E.saveWalkover(storage, game.date, game.id, box.checked);
      updateRowState(row, game);
      hub.broadcast();
      updateSummary();
    });
    wo.appendChild(box);
    wo.appendChild(document.createTextNode(' Walkover'));
    actions.appendChild(wo);

    // Shot clock for this game: none, 14 or 24 seconds. Shown as a tag on the TV.
    var shot = el('label', 'shot-label');
    shot.appendChild(el('span', null, 'Shot clock'));
    var shotSelect = el('select', 'shot-select');
    [['', 'None'], ['14', '14 sec'], ['24', '24 sec']].forEach(function (o) {
      var opt = el('option', null, o[1]);
      opt.value = o[0];
      shotSelect.appendChild(opt);
    });
    shotSelect.value = game.shotClock || '';
    shotSelect.addEventListener('change', function () {
      if (!E.setShotClock(app.state, game.id, shotSelect.value)) return;
      E.saveShotClock(storage, game.date, game.id, shotSelect.value);
      updateRowState(row, game);
      hub.broadcast();
    });
    shot.appendChild(shotSelect);
    actions.appendChild(shot);

    var hide = el('button', 'hide-toggle');
    hide.type = 'button';
    hide.addEventListener('click', function () {
      E.setHidden(app.state, game.id, !game.hidden);
      E.saveHidden(storage, game.date, game.id, game.hidden);
      updateRowState(row, game);
      hub.broadcast();
      updateSummary();
    });
    actions.appendChild(hide);
    var more = el('button', 'more', 'More');
    more.type = 'button';
    actions.appendChild(more);
    row.appendChild(actions);

    var extras = el('div', 'extras');
    EXTRA_ROLES.forEach(function (r) { extras.appendChild(roleInput(game, r, row)); });
    extras.hidden = !EXTRA_ROLES.some(function (r) { return game.officials[r.key]; });
    more.textContent = extras.hidden ? 'More' : 'Less';
    more.addEventListener('click', function () {
      extras.hidden = !extras.hidden;
      more.textContent = extras.hidden ? 'More' : 'Less';
    });
    row.appendChild(extras);

    updateRowState(row, game);
    return row;
  }

  // Tick box beside a team name: marks the team as a problem (behaviour). It's
  // shown orange on the TV and remembered on this laptop for future rosters.
  function teamFlag(game, side) {
    var name = side === 'home' ? game.home : game.away;
    var label = el('label', 'team-flag');
    label.title = 'Problem team: shows orange on the TV and is remembered for future rosters';
    var box = el('input', 'problem-box');
    box.type = 'checkbox';
    box.dataset.side = side;
    box.checked = side === 'home' ? game.homeProblem : game.awayProblem;
    box.addEventListener('change', function () {
      E.setProblemTeam(storage, name, box.checked);
      E.applyProblemTeams(app.state.games, E.loadProblemTeams(storage));
      render();
      hub.broadcast();
    });
    var span = el('span', 'team-name' + (box.checked ? ' problem' : ''), name);
    span.dataset.side = side;
    label.appendChild(box);
    label.appendChild(span);
    return label;
  }

  function roleInput(game, role, row) {
    var label = el('label', 'role');
    label.appendChild(el('span', null, role.header));
    var input = el('input');
    input.type = 'text';
    input.value = game.officials[role.key] || '';
    input.dataset.role = role.key;
    AC.attach(input, pool, function (value) { commitEdit(game, role.key, value, input, row); });
    label.appendChild(input);
    return label;
  }

  function updateRowState(row, game) {
    row.classList.toggle('no-ref', !game.officials.referee);
    row.classList.toggle('walkover', !!game.walkover);
    row.classList.toggle('hidden-game', !!game.hidden);
    row.classList.toggle('shot-clock', !!game.shotClock);
    var hide = row.querySelector('.hide-toggle');
    if (hide) hide.textContent = game.hidden ? 'Restore to TV' : 'Remove from TV';
  }

  function commitEdit(game, roleKey, value, input, row) {
    var name = N.normalize(value);
    var changed = E.setOfficial(app.state, game.id, roleKey, name);
    input.value = name;
    if (!changed) return;
    if (name) N.rememberName(storage, name, app.fileRoster);
    updateRowState(row, game);
    afterChange();
  }

  function afterChange() {
    persist();
    hub.broadcast();
    updateSummary();
    setBanner('status', 'ok', '');
  }

  function persist() {
    var key = E.autosaveKey(app.fileName, app.dates);
    var diff = E.diff(app.state);
    if (Object.keys(diff).length) storage.setItem(key, JSON.stringify(diff));
    else storage.removeItem(key);
  }

  // ---- saving --------------------------------------------------------------

  async function save() {
    if (!app.state) return;
    var name = W.editedFileName(app.fileName);
    var buffer;
    try {
      // Edits since the file was opened, plus any cell an earlier save wrote
      // (so an edit that was undone after saving is undone in the file too).
      var changes = Object.assign(E.valuesFor(app.state, app.written), E.diff(app.state));
      W.applyToWorkbook(app.workbook, changes);
      app.written = Object.keys(changes);
      buffer = await W.workbookToBuffer(app.workbook);
    } catch (err) {
      setBanner('error', 'error', "Couldn't create the Excel file: " + (err && err.message ? err.message : err));
      return;
    }
    var savedAs = name;
    if (window.showSaveFilePicker) {
      try {
        var handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'Excel workbook', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }]
        });
        var writable = await handle.createWritable();
        await writable.write(buffer);
        await writable.close();
        savedAs = handle.name || name;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        if (err && err.name !== 'SecurityError' && err.name !== 'NotAllowedError') {
          setBanner('error', 'error', "Couldn't save: " + (err.message || err));
          return;
        }
        download(buffer, name);
      }
    } else {
      download(buffer, name);
    }
    storage.removeItem(E.autosaveKey(app.fileName, app.dates));
    app.savedDiff = JSON.stringify(E.diff(app.state));
    setBanner('error', 'error', '');
    setBanner('status', 'ok', 'Saved ' + savedAs);
  }

  function download(buffer, name, type) {
    var blob = new Blob([buffer], { type: type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  // ---- replace official ----------------------------------------------------

  function remainingRounds() {
    var nowMinutes = S.minutesOfDay(effectiveNow());
    return S.buildBoard(currentGames()).rounds.filter(function (m) { return m > nowMinutes; });
  }

  function openReplace() {
    var rounds = remainingRounds();
    ui.replaceStart.innerHTML = '';
    rounds.forEach(function (m) {
      var o = document.createElement('option');
      o.value = String(m);
      o.textContent = S.formatTime(m);
      ui.replaceStart.appendChild(o);
    });
    ui.replaceStart.disabled = !rounds.length;
    ui.replaceNone.hidden = rounds.length > 0;
    ui.replaceFrom.value = '';
    ui.replaceTo.value = '';
    renderReplacePreview();
    ui.dialog.showModal();
    ui.replaceFrom.focus();
  }

  function currentPlan() {
    if (ui.replaceStart.disabled || !ui.replaceStart.value) return [];
    return E.planReplace(app.state.games, {
      venue: app.venue,
      date: app.date,
      from: ui.replaceFrom.value,
      fromMinutes: Number(ui.replaceStart.value),
      nowMinutes: S.minutesOfDay(effectiveNow())
    });
  }

  function renderReplacePreview() {
    var plan = currentPlan();
    ui.replacePreview.innerHTML = '';
    plan.forEach(function (p) {
      ui.replacePreview.appendChild(el('li', null, S.formatTime(p.minutes) + ' · ' + p.court + ' · ' + roleLabel(p.roleKey)));
    });
    if (!plan.length) {
      ui.replacePreview.appendChild(el('li', 'none', N.normalize(ui.replaceFrom.value) ? 'No matching games' : 'Type a name above'));
    }
    ui.replaceApply.disabled = !plan.length || !N.normalize(ui.replaceTo.value);
  }

  function applyReplace() {
    var plan = currentPlan();
    var to = N.normalize(ui.replaceTo.value);
    var from = N.normalize(ui.replaceFrom.value);
    if (!plan.length || !to) return;
    var changed = E.applyReplace(app.state, plan, to);
    N.rememberName(storage, to, app.fileRoster);
    ui.dialog.close();
    afterChange();
    render();
    setBanner('status', 'ok', 'Replaced ' + from + ' with ' + to + ' in ' + changed + ' game' + (changed === 1 ? '' : 's') + '.');
  }

  // ---- preview clock -------------------------------------------------------

  function setPretend(value) {
    if (value) {
      var parts = value.split(':');
      var target = new Date();
      target.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
      app.clockOffsetMs = target.getTime() - Date.now();
    } else {
      app.clockOffsetMs = 0;
      ui.pretend.value = '';
    }
    ui.realTime.hidden = app.clockOffsetMs === 0;
    updateBadge();
    hub.broadcast();
  }

  function updateBadge() {
    ui.badge.hidden = app.clockOffsetMs === 0;
    if (!ui.badge.hidden) ui.badge.textContent = 'PREVIEW ' + S.formatTime(Math.floor(S.minutesOfDay(effectiveNow())));
  }

  // ---- wiring --------------------------------------------------------------

  ui.file.addEventListener('change', function () {
    loadFile(ui.file.files[0]);
    ui.file.value = '';
  });

  document.addEventListener('dragover', function (e) {
    e.preventDefault();
    document.body.classList.add('dragging');
  });
  document.addEventListener('dragleave', function (e) {
    if (!e.relatedTarget) document.body.classList.remove('dragging');
  });
  document.addEventListener('drop', function (e) {
    e.preventDefault();
    document.body.classList.remove('dragging');
    if (e.dataTransfer && e.dataTransfer.files.length) loadFile(e.dataTransfer.files[0]);
  });

  // The venue sidebar can be hidden to give the games more room; remembered on this laptop.
  function setSidebar(hidden) {
    if (hidden) document.documentElement.dataset.sidebar = 'hidden';
    else delete document.documentElement.dataset.sidebar;
    var label = hidden ? 'Show the venue list' : 'Hide the venue list';
    ui.sidebarToggle.setAttribute('aria-expanded', String(!hidden));
    ui.sidebarToggle.title = label;
    ui.sidebarToggleLabel.textContent = label;
    if (hidden) storage.setItem(SIDEBAR_KEY, 'hidden');
    else storage.removeItem(SIDEBAR_KEY);
  }
  setSidebar(storage.getItem(SIDEBAR_KEY) === 'hidden');
  ui.sidebarToggle.addEventListener('click', function () {
    setSidebar(document.documentElement.dataset.sidebar !== 'hidden');
  });

  ui.date.addEventListener('change', function () {
    app.date = ui.date.value;
    showDateWarning();
    render();
  });

  ui.openDisplay.addEventListener('click', function () {
    var w = hub.openDisplay(app.venue, app.date);
    if (!w) setBanner('error', 'error', 'The display window was blocked. Allow pop-ups for this page and try again.');
  });

  ui.save.addEventListener('click', save);
  ui.replace.addEventListener('click', openReplace);
  ui.replaceCancel.addEventListener('click', function () { ui.dialog.close(); });
  ui.replaceApply.addEventListener('click', applyReplace);
  ui.replaceStart.addEventListener('change', renderReplacePreview);
  [ui.replaceFrom, ui.replaceTo].forEach(function (input) {
    input.addEventListener('input', renderReplacePreview);
    AC.attach(input, pool, renderReplacePreview);
  });

  // ---- theme ---------------------------------------------------------------

  var THEME_KEY = 'rad.theme';
  var themeSelect = $('theme');
  var savedTheme = storage.getItem(THEME_KEY);
  themeSelect.value = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'auto';
  themeSelect.addEventListener('change', function () {
    var t = themeSelect.value;
    if (t === 'auto') {
      delete document.documentElement.dataset.theme;
      storage.removeItem(THEME_KEY);
    } else {
      document.documentElement.dataset.theme = t;
      storage.setItem(THEME_KEY, t);
    }
  });

  // ---- export / import settings -------------------------------------------

  async function exportSettings() {
    var text = JSON.stringify(RAD.Settings.exportSettings(storage), null, 2);
    var name = 'waverley-officials-settings.json';
    if (window.showSaveFilePicker) {
      try {
        var handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Settings file', accept: { 'application/json': ['.json'] } }] });
        var w = await handle.createWritable();
        await w.write(text);
        await w.close();
        setBanner('status', 'ok', 'Settings exported to ' + (handle.name || name) + '.');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    download(text, name, 'application/json');
    setBanner('status', 'ok', 'Settings exported to ' + name + '.');
  }

  async function importSettings(file) {
    if (!file) return;
    var summary;
    try {
      summary = RAD.Settings.importSettings(storage, JSON.parse(await file.text()));
    } catch (err) {
      setBanner('error', 'error', "Couldn't import " + file.name + ': ' + (err && err.message ? err.message : err));
      return;
    }
    var theme = storage.getItem('rad.theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    $('theme').value = theme === 'light' || theme === 'dark' ? theme : 'auto';
    if (app.state) {
      E.applyWalkovers(app.state.games, E.loadWalkovers(storage));
      E.applyHidden(app.state.games, E.loadHidden(storage));
      E.applyShotClocks(app.state.games, E.loadShotClocks(storage));
      E.applyProblemTeams(app.state.games, E.loadProblemTeams(storage));
      render();
      hub.broadcast();
    }
    function n(count, word) { return count + ' ' + word + (count === 1 ? '' : 's'); }
    setBanner('error', 'error', '');
    setBanner('status', 'ok', 'Imported settings: ' + [n(summary.names, 'new name'), n(summary.problemTeams, 'problem team'),
      n(summary.walkovers, 'walkover'), n(summary.shotClocks, 'shot clock'), n(summary.hidden, 'removed game')].join(', ') + '.');
  }

  $('export-settings').addEventListener('click', exportSettings);
  $('import-settings').addEventListener('change', function () {
    importSettings(this.files[0]);
    this.value = '';
  });

  ui.pretend.addEventListener('change', function () { setPretend(ui.pretend.value); });
  ui.realTime.addEventListener('click', function () { setPretend(''); });
  setInterval(updateBadge, 1000);

  window.addEventListener('beforeunload', function (e) {
    if (!app.state) return;
    if (JSON.stringify(E.diff(app.state)) === app.savedDiff) return;
    e.preventDefault();
    e.returnValue = '';
  });
})();
