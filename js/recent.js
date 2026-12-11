// Remembers the last appointments file opened, and where each file was saved,
// so "Reopen" is one click and later saves go straight to the same file.
// Uses the browser's file access (Chrome and Edge); does nothing elsewhere.
(function (root) {
  'use strict';

  var DB_NAME = 'rad-files';
  var STORE = 'handles';

  function supported() {
    return typeof root.showOpenFilePicker === 'function' && typeof root.indexedDB !== 'undefined';
  }

  function open() {
    return new Promise(function (resolve, reject) {
      var req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function run(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var result = fn(tx.objectStore(STORE));
        tx.oncomplete = function () { db.close(); resolve(result && 'result' in result ? result.result : undefined); };
        tx.onerror = function () { db.close(); reject(tx.error); };
        tx.onabort = function () { db.close(); reject(tx.error); };
      });
    });
  }

  function put(key, handle) {
    return run('readwrite', function (store) { store.put(handle, key); }).catch(function () { /* can't remember it: fine */ });
  }

  function get(key) {
    return run('readonly', function (store) { return store.get(key); }).catch(function () { return undefined; });
  }

  function remove(key) {
    return run('readwrite', function (store) { store.delete(key); }).catch(function () {});
  }

  // Asks the browser for access again if needed (it shows "Allow" the first time
  // after the program is reopened). Must be called from a click.
  function allowed(handle, mode) {
    if (!handle || !handle.queryPermission) return Promise.resolve(false);
    var opts = { mode: mode || 'read' };
    return handle.queryPermission(opts).then(function (state) {
      if (state === 'granted') return true;
      return handle.requestPermission(opts).then(function (s) { return s === 'granted'; });
    }).catch(function () { return false; });
  }

  root.RAD = Object.assign(root.RAD || {}, {
    Recent: { supported: supported, put: put, get: get, remove: remove, allowed: allowed }
  });
})(typeof self !== 'undefined' ? self : this);
