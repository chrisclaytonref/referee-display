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

  async function loadWorkbook(data) {
    var workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data);
    var ws = primarySheet(workbook);
    if (!ws) throw new Error('No games found in this file');
    var sheet = sheetRows(ws);
    var games = Schedule.rowsToGames(sheet.header, sheet.rows);
    if (!games.length) throw new Error('No games found in this file');
    return { workbook: workbook, games: games };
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
