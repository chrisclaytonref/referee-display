// Editor <-> TV display messaging. Uses window.postMessage, which works between
// windows opened from local files. Displays say "hello" every 2 s, so they
// reconnect on their own if the editor is refreshed.
//
// Only messages between the editor and the displays it opened are accepted:
// the editor checks the sender is a window it opened (its opener is the editor),
// and a display only listens to its opener. On the web version messages are
// also limited to the program's own address.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RAD = Object.assign(root.RAD || {}, { Channel: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HELLO_INTERVAL_MS = 2000;
  var FULLSCREEN_GRACE_MS = 4000; // the click on "Open display" still counts this long

  function isOurs(msg, type) {
    return msg && msg.rad === 1 && msg.type === type;
  }

  // Local files (the zip copy) have no usable address, so '*' is the only option
  // there; the sender checks below still apply.
  function targetOrigin(win) {
    var loc = win.location;
    return loc && /^https?:$/.test(loc.protocol) && loc.origin ? loc.origin : '*';
  }

  function fromOurOrigin(win, e) {
    var o = targetOrigin(win);
    return o === '*' || e.origin === o;
  }

  function openedBy(source, win) {
    try { return !!source && source.opener === win; } catch (err) { return false; }
  }

  function createEditorHub(win, getPayload, onDisplaysChange) {
    var displays = [];
    var nextNumber = 1;
    var justOpened = []; // windows opened by a click moments ago: { win, at }

    function changed() { if (onDisplaysChange) onDisplaysChange(list()); }

    function post(target, msg, options) {
      try {
        target.postMessage(msg, Object.assign({ targetOrigin: targetOrigin(win) }, options || {}));
        return true;
      } catch (err) {
        return false;
      }
    }

    function send(entry) {
      var payload = getPayload(entry.venue, entry.date);
      if (payload) post(entry.source, payload);
    }

    // A freshly opened TV is asked to go full screen, passing on the click
    // that opened it (Chrome and Edge allow this on the web version).
    function offerFullscreen(source) {
      var now = Date.now();
      justOpened = justOpened.filter(function (j) { return now - j.at < FULLSCREEN_GRACE_MS && !j.win.closed; });
      var match = justOpened.filter(function (j) { return j.win === source; })[0];
      if (!match) return;
      justOpened.splice(justOpened.indexOf(match), 1);
      if (targetOrigin(win) === '*') return;
      if (!post(source, { rad: 1, type: 'fullscreen' }, { delegate: 'fullscreen' })) post(source, { rad: 1, type: 'fullscreen' });
    }

    win.addEventListener('message', function (e) {
      if (!isOurs(e.data, 'hello') || !e.source || !fromOurOrigin(win, e) || !openedBy(e.source, win)) return;
      var entry = displays.filter(function (d) { return d.source === e.source; })[0];
      var isNew = !entry;
      if (isNew) {
        entry = { source: e.source, number: nextNumber++ };
        displays.push(entry);
      }
      var moved = entry.venue !== e.data.venue || entry.date !== e.data.date;
      entry.venue = e.data.venue;
      entry.date = e.data.date;
      send(entry);
      if (isNew) offerFullscreen(e.source);
      if (isNew || moved) changed();
    });

    function prune() {
      var before = displays.length;
      displays = displays.filter(function (d) { return !d.source.closed; });
      if (displays.length !== before) changed();
    }

    function list() {
      return displays.map(function (d) { return { number: d.number, venue: d.venue, date: d.date }; });
    }

    return {
      // placement: optional { left, top, width, height } in screen pixels (e.g. the TV).
      openDisplay: function (venue, date, placement) {
        var url = 'display.html?venue=' + encodeURIComponent(venue) + '&date=' + encodeURIComponent(date);
        var features = placement
          ? 'popup,fullscreen,left=' + placement.left + ',top=' + placement.top + ',width=' + placement.width + ',height=' + placement.height
          : 'popup,width=1280,height=720';
        if (placement) url += '&tv=1';
        var w = win.open(url, 'rad-display-' + Date.now(), features);
        if (w) justOpened.push({ win: w, at: Date.now() });
        return w;
      },
      broadcast: function () {
        prune();
        displays.forEach(send);
      },
      prune: prune,
      displays: list,
      // Switch an open display to another venue (and date).
      show: function (number, venue, date) {
        var entry = displays.filter(function (d) { return d.number === number; })[0];
        if (!entry || entry.source.closed) return false;
        entry.venue = venue;
        entry.date = date;
        post(entry.source, { rad: 1, type: 'show', venue: venue, date: date });
        send(entry);
        changed();
        return true;
      }
    };
  }

  // target: { venue, date }, kept up to date when the editor switches this display.
  // handlers: { onState(payload), onShow(venue, date), onFullscreen() }
  function connectDisplay(win, target, handlers) {
    if (!win.opener) return false;
    function sayHello() {
      try {
        if (win.opener && !win.opener.closed) {
          win.opener.postMessage({ rad: 1, type: 'hello', venue: target.venue, date: target.date }, targetOrigin(win));
        }
      } catch (e) { /* editor gone */ }
    }
    win.addEventListener('message', function (e) {
      if (!e.data || e.source !== win.opener || !fromOurOrigin(win, e)) return;
      if (isOurs(e.data, 'show') && typeof e.data.venue === 'string' && typeof e.data.date === 'string') {
        target.venue = e.data.venue;
        target.date = e.data.date;
        if (handlers.onShow) handlers.onShow(target.venue, target.date);
      } else if (isOurs(e.data, 'state') && e.data.venue === target.venue && e.data.date === target.date) {
        handlers.onState(e.data);
      } else if (isOurs(e.data, 'fullscreen') && handlers.onFullscreen) {
        handlers.onFullscreen();
      }
    });
    sayHello();
    win.setInterval(sayHello, HELLO_INTERVAL_MS);
    return true;
  }

  // The screen to put the TV display on: any screen other than the laptop's
  // own, preferring the biggest. Null when there's only one screen.
  function pickTvScreen(screens, current) {
    var others = (screens || []).filter(function (s) { return s !== current; });
    if (!others.length) return null;
    others.sort(function (a, b) { return b.width * b.height - a.width * a.height; });
    var s = others[0];
    return { left: s.availLeft, top: s.availTop, width: s.availWidth, height: s.availHeight };
  }

  return { createEditorHub: createEditorHub, connectDisplay: connectDisplay, pickTvScreen: pickTvScreen };
});
