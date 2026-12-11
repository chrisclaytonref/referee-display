// Excel reading and writing. The original workbook is kept and edited in place,
// so sheets, styles, column widths and text cells survive a save untouched.
(function (root, factory) {
  var isNode = typeof module === 'object' && module.exports;
  var deps = isNode
    ? { ExcelJS: require('exceljs'), Schedule: require('./schedule.js') }
    : { ExcelJS: root.ExcelJS, Schedule: root.RAD.Schedule };
  var api = factory(deps);
  if (isNode) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Workbook: api });
})(typeof self !== 'undefined' ? self : this, function (deps) {
  'use strict';

  var ExcelJS = deps.ExcelJS;
  var Schedule = deps.Schedule;

  function cellText(value) {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (value instanceof Date) return dateCellText(value);
    if (Array.isArray(value.richText)) return value.richText.map(function (r) { return r.text; }).join('');
    if (value.text != null) return cellText(value.text);
    if (value.result != null) return cellText(value.result);
    return String(value);
  }

  // ExcelJS gives date/time cells as Dates holding the sheet's wall-clock time in UTC.
  function dateCellText(d) {
    function pad(n) { return String(n).padStart(2, '0'); }
    var h = d.getUTCHours();
    var time = pad(h % 12 === 0 ? 12 : h % 12) + ':' + pad(d.getUTCMinutes()) + (h >= 12 ? ' PM' : ' AM');
    var date = pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
    if (d.getUTCFullYear() < 1900) return time;
    if (h === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return date;
    return date + ' ' + time;
  }

  function primarySheet(workbook) {
    return workbook.getWorksheet('Summary') || workbook.worksheets[0];
  }

  function headerIndex(ws) {
    var index = {};
    ws.getRow(1).eachCell({ includeEmpty: false }, function (cell, col) {
      var name = cellText(cell.value).trim();
      if (name && !(name in index)) index[name] = col;
    });
    return index;
  }

  function sheetRows(ws) {
    var width = ws.columnCount;
    var header = [];
    for (var c = 1; c <= width; c++) header.push(cellText(ws.getRow(1).getCell(c).value));
    var rows = [];
    for (var r = 2; r <= ws.rowCount; r++) {
      var row = ws.getRow(r);
      var values = [];
      for (var c2 = 1; c2 <= width; c2++) values.push(cellText(row.getCell(c2).value));
      rows.push(values);
    }
    return { header: header, rows: rows };
  }

  // ---- refbook "Daily Grid" export ----------------------------------------------
  // One sheet per venue (named after it). The date is in the top row, then a
  // "Time | Game Details | Court 1 | Court 2 …" row, then a block of rows per time
  // slot: Competition, Division, Home Team, Away Team, Status, Court, Round, REF,
  // UMP, T REF, T UMP, RC1, RC2, SCR1, SCR2, with one column per court.
  // There are no game numbers, so each game gets one from venue, date, time and court.

  var GRID_LABELS = {
    'division': 'DIVISION', 'home team': 'HOME', 'home': 'HOME', 'away team': 'AWAY', 'away': 'AWAY', 'court': 'COURT',
    'ref': 'referee', 'referee': 'referee', 'ump': 'umpire', 'umpire': 'umpire',
    't ref': 'traineeReferee', 'trainee ref': 'traineeReferee', 'trainee referee': 'traineeReferee',
    't ump': 'traineeUmpire', 'trainee ump': 'traineeUmpire', 'trainee umpire': 'traineeUmpire',
    'rc1': 'coach1', 'rc 1': 'coach1', 'referee coach 1': 'coach1',
    'rc2': 'coach2', 'rc 2': 'coach2', 'referee coach 2': 'coach2',
    'scr1': 'scorer1', 'scr 1': 'scorer1', 'scorer 1': 'scorer1',
    'scr2': 'scorer2', 'scr 2': 'scorer2', 'scorer 2': 'scorer2'
  };
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

  function label(text) {
    return cellText(text).trim().toLowerCase().replace(/[().]/g, '').replace(/\s+/g, ' ');
  }

  // The "Time | Game Details" row, if this sheet is a Daily Grid (looks in the first few rows).
  function gridHeaderRow(ws) {
    for (var r = 1; r <= Math.min(ws.rowCount, 6); r++) {
      var row = ws.getRow(r);
      if (label(row.getCell(1).value) === 'time' && label(row.getCell(2).value) === 'game details') return r;
    }
    return 0;
  }

  // "Wednesday 09 December 2026" (or a real date cell) -> "09/12/2026"
  function gridDate(ws, headerRow) {
    function pad(n) { return String(n).padStart(2, '0'); }
    for (var r = 1; r < headerRow; r++) {
      var row = ws.getRow(r);
      for (var c = 1; c <= Math.max(1, ws.columnCount); c++) {
        var v = row.getCell(c).value;
        if (v instanceof Date) return pad(v.getUTCDate()) + '/' + pad(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
        var m = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s+(\d{4})/i.exec(cellText(v));
        if (m) {
          var month = MONTHS.findIndex(function (name) { return name.indexOf(m[2].toLowerCase()) === 0 && m[2].length >= 3; });
          if (month >= 0) return pad(m[1]) + '/' + pad(month + 1) + '/' + m[3];
        }
        var d = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(cellText(v));
        if (d) return cellText(v).match(/\d{1,2}\/\d{1,2}\/\d{2,4}/)[0];
      }
    }
    return '';
  }

  // Reads one Daily Grid sheet. Returns rows in the old export's columns, plus
  // where each official's name lives so a save can write it back.
  function readGridSheet(ws, headerRow) {
    var venue = ws.name.trim();
    var date = gridDate(ws, headerRow);
    var header = ws.getRow(headerRow);
    var courts = [];
    for (var c = 3; c <= ws.columnCount; c++) {
      var name = cellText(header.getCell(c).value).trim();
      if (name) courts.push({ col: c, name: name });
    }
    var blocks = [];
    var block = null;
    for (var r = headerRow + 1; r <= ws.rowCount; r++) {
      var row = ws.getRow(r);
      var time = cellText(row.getCell(1).value).trim();
      var field = GRID_LABELS[label(row.getCell(2).value)];
      // A new time starts a block; so does a label repeating within one (a second
      // game on the same court at the same time, listed without the time again).
      if (time || (block && field && field in block.fields)) {
        block = { time: time || block.time, fields: {} };
        blocks.push(block);
      }
      if (!block) continue;
      if (field) block.fields[field] = r;
    }
    var rows = [];
    var cells = {};
    var used = {};
    blocks.forEach(function (b) {
      courts.forEach(function (court) {
        function value(field) {
          return field in b.fields ? cellText(ws.getRow(b.fields[field]).getCell(court.col).value).trim() : '';
        }
        var home = value('HOME');
        var away = value('AWAY');
        if (!home && !away) return; // no game on this court at this time
        var courtName = value('COURT') || court.name;
        var id = 'G ' + venue + ' ' + date + ' ' + b.time + ' ' + courtName;
        if (used[id]) id += ' #' + (++used[id]); else used[id] = 1;
        var where = {};
        var record = {
          'GAME NUMBER': id, DIVISION: value('DIVISION'), DATE: date, TIME: b.time, VENUE: venue,
          COURT: courtName, HOME: home, AWAY: away
        };
        Schedule.ROLES.forEach(function (role) {
          record[role.header] = value(role.key);
          if (role.key in b.fields) where[role.key] = { row: b.fields[role.key], col: court.col };
        });
        cells[id] = { sheet: ws.name, roles: where };
        rows.push(record);
      });
    });
    return { rows: rows, cells: cells };
  }

  var TABLE_HEADER = ['GAME NUMBER', 'DIVISION', 'DATE', 'TIME', 'VENUE', 'COURT', 'HOME', 'AWAY']
    .concat(Schedule.ROLES.map(function (r) { return r.header; }));

  function readGrid(workbook) {
    var rows = [];
    var cells = {};
    var found = false;
    workbook.worksheets.forEach(function (ws) {
      var headerRow = gridHeaderRow(ws);
      if (!headerRow) return;
      found = true;
      var sheet = readGridSheet(ws, headerRow);
      rows = rows.concat(sheet.rows);
      Object.assign(cells, sheet.cells);
    });
    if (!found) return null;
    return {
      header: TABLE_HEADER,
      rows: rows.map(function (rec) { return TABLE_HEADER.map(function (h) { return rec[h]; }); }),
      cells: cells
    };
  }

  // Where Daily Grid names were read from, kept with the workbook for saving.
  var gridCells = typeof WeakMap === 'function' ? new WeakMap() : null;

  async function loadWorkbook(data) {
    var workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data);
    var grid = readGrid(workbook);
    var sheet;
    if (grid) {
      sheet = grid;
      if (gridCells) gridCells.set(workbook, grid.cells);
    } else {
      var ws = primarySheet(workbook);
      if (!ws) throw new Error('No games found in this file');
      sheet = sheetRows(ws);
    }
    var games = Schedule.rowsToGames(sheet.header, sheet.rows);
    if (!games.length) throw new Error('No games found in this file');
    return { workbook: workbook, games: games, layout: grid ? 'grid' : 'table' };
  }

  // Writes only the given changes ({ "gameId|roleKey": name }) into every sheet,
  // matching rows by GAME NUMBER. Cells already holding that name are left alone.
  function applyToWorkbook(workbook, changes) {
    var byId = {};
    Object.keys(changes || {}).forEach(function (k) {
      var bar = k.lastIndexOf('|');
      var id = k.slice(0, bar);
      (byId[id] = byId[id] || {})[k.slice(bar + 1)] = changes[k] || '';
    });
    var changed = 0;
    var cells = gridCells && gridCells.get(workbook);
    if (cells) {
      Object.keys(byId).forEach(function (id) {
        var place = cells[id];
        if (!place) return;
        var ws = workbook.getWorksheet(place.sheet);
        Object.keys(byId[id]).forEach(function (roleKey) {
          var at = place.roles[roleKey];
          if (!ws || !at) return; // this grid has no row for that role
          var cell = ws.getRow(at.row).getCell(at.col);
          var wanted = byId[id][roleKey];
          if (cellText(cell.value).trim() === wanted) return;
          cell.value = wanted ? wanted : '';
          changed++;
        });
      });
      return changed;
    }
    workbook.worksheets.forEach(function (ws) {
      var index = headerIndex(ws);
      if (!('GAME NUMBER' in index)) return;
      for (var r = 2; r <= ws.rowCount; r++) {
        var row = ws.getRow(r);
        var wantedRoles = byId[cellText(row.getCell(index['GAME NUMBER']).value).trim()];
        if (!wantedRoles) continue;
        Schedule.ROLES.forEach(function (role) {
          if (!(role.key in wantedRoles) || !(role.header in index)) return;
          var cell = row.getCell(index[role.header]);
          var wanted = wantedRoles[role.key];
          if (cellText(cell.value).trim() === wanted) return;
          cell.value = wanted ? wanted : null;
          changed++;
        });
      }
    });
    return changed;
  }

  async function workbookToBuffer(workbook) {
    return workbook.xlsx.writeBuffer();
  }

  function editedFileName(name) {
    var base = String(name).replace(/\.xlsx$/i, '');
    if (/ \(edited\)$/.test(base)) return base + '.xlsx';
    return base + ' (edited).xlsx';
  }

  return {
    loadWorkbook: loadWorkbook,
    applyToWorkbook: applyToWorkbook,
    workbookToBuffer: workbookToBuffer,
    editedFileName: editedFileName
  };
});
