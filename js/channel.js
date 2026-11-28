// Editor <-> TV display messaging. Uses window.postMessage, which works between
// windows opened from local files. Displays say "hello" every 2 s, so they
// reconnect on their own if the editor is refreshed.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Channel: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HELLO_INTERVAL_MS = 2000;

  function isOurs(msg, type) {
    return msg && msg.rad === 1 && msg.type === type;
  }

  function createEditorHub(win, getPayload) {
    var displays = [];

    function send(entry) {
      var payload = getPayload(entry.venue, entry.date);
      if (payload) entry.source.postMessage(payload, '*');
    }

    win.addEventListener('message', function (e) {
      if (!isOurs(e.data, 'hello') || !e.source) return;
      displays = displays.filter(function (d) { return d.source !== e.source; });
      var entry = { source: e.source, venue: e.data.venue, date: e.data.date };
      displays.push(entry);
      send(entry);
    });

    return {
      openDisplay: function (venue, date) {
        var url = 'display.html?venue=' + encodeURIComponent(venue) + '&date=' + encodeURIComponent(date);
        return win.open(url, 'rad-display-' + Date.now(), 'popup,width=1280,height=720');
      },
      broadcast: function () {
        displays = displays.filter(function (d) { return !d.source.closed; });
        displays.forEach(send);
      }
    };
  }

  function connectDisplay(win, venue, date, onState) {
    if (!win.opener) return false;
    var hello = { rad: 1, type: 'hello', venue: venue, date: date };
    function sayHello() {
      try { if (win.opener && !win.opener.closed) win.opener.postMessage(hello, '*'); } catch (e) { /* editor gone */ }
    }
    win.addEventListener('message', function (e) {
      if (isOurs(e.data, 'state') && e.data.venue === venue && e.data.date === date) onState(e.data);
    });
    sayHello();
    win.setInterval(sayHello, HELLO_INTERVAL_MS);
    return true;
  }

  return { createEditorHub: createEditorHub, connectDisplay: connectDisplay };
});
