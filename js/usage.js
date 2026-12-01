// Anonymous usage counts for the web version (GoatCounter, no cookies).
// Sends only an event name such as "file-loaded": never referee names, teams,
// venues or file contents. Counts only from the published site, so the zip
// copy, local testing and offline laptops send nothing.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RAD = root.RAD || {}; root.RAD.Usage = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ENDPOINT = 'https://waverley-refs.goatcounter.com/count';
  var SITE_HOST = 'chrisclaytonref.github.io';
  var EVENTS = ['editor-opened', 'display-opened', 'file-loaded', 'app-installed', 'update-installed'];

  function shouldCount(loc, nav) {
    return !!loc && loc.protocol === 'https:' && loc.hostname === SITE_HOST && !(nav && nav.onLine === false);
  }

  function countUrl(event, title, nonce) {
    if (EVENTS.indexOf(event) < 0) throw new Error('Unknown usage event: ' + event);
    var q = 'p=' + encodeURIComponent(event) + '&e=true';
    if (title) q += '&t=' + encodeURIComponent(title);
    return ENDPOINT + '?' + q + '&rnd=' + encodeURIComponent(nonce);
  }

  function track(event, title) {
    try {
      if (typeof location === 'undefined' || !shouldCount(location, typeof navigator !== 'undefined' ? navigator : null)) return false;
      var url = countUrl(event, title, Math.random().toString(36).slice(2));
      if (navigator.sendBeacon && navigator.sendBeacon(url)) return true;
      new Image().src = url;
      return true;
    } catch (e) {
      return false; // counting must never get in the way
    }
  }

  return { EVENTS: EVENTS, shouldCount: shouldCount, countUrl: countUrl, track: track };
});
