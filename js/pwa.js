// Web version only (does nothing when opened as a local file from the zip):
// makes the program installable, lets it run offline, and offers updates.
// The offline worker (sw.js) is generated when the site is published.
(function () {
  'use strict';

  if (!/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator)) return;

  var isEditor = !!document.getElementById('games');
  var UPDATE_CHECK_MS = 30 * 60 * 1000;
  var REMIND_LATER_MS = 60 * 60 * 1000; // "Remind me later" brings the message back after an hour

  // Anonymous counts (see usage.js): which page opened, and whether from the installed app.
  // Counted once per window, so reloads (including after an update) don't count again.
  function track(event, title) { if (window.RAD && RAD.Usage) RAD.Usage.track(event, title); }
  var installed = window.matchMedia && matchMedia('(display-mode: standalone)').matches;
  var openEvent = isEditor ? 'editor-opened' : 'display-opened';
  var alreadyCounted = false;
  try {
    alreadyCounted = sessionStorage.getItem('rad.counted.' + openEvent) === '1';
    sessionStorage.setItem('rad.counted.' + openEvent, '1');
  } catch (e) { /* storage blocked: count it */ }
  if (!alreadyCounted) track(openEvent, installed ? 'installed app' : 'browser tab');

  // Describe the app to the browser so Edge/Chrome offer "Install".
  var manifest = document.createElement('link');
  manifest.rel = 'manifest';
  manifest.href = 'manifest.webmanifest';
  document.head.appendChild(manifest);

  // When a new version takes over: the TV reloads itself (it reconnects to the
  // editor on its own); the editor reloads only when the supervisor says so.
  var reloading = false;
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    // The very first install also "changes" the controller; no reload needed then.
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    reloading = true;
    location.reload();
  });

  function showUpdateBanner(worker) {
    var banners = document.getElementById('banners');
    if (!banners || document.getElementById('update-banner')) return;
    var b = document.createElement('div');
    b.className = 'banner ok';
    b.id = 'update-banner';
    b.appendChild(document.createTextNode('A new version of the program is ready. '));
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary';
    btn.textContent = 'Update now';
    btn.addEventListener('click', function () { track('update-installed'); worker.postMessage('skipWaiting'); });
    b.appendChild(btn);
    // Not now: hide it, and show it again in an hour (or next time the program opens).
    function later() {
      b.remove();
      setTimeout(function () {
        if (worker.state === 'installed') showUpdateBanner(worker);
      }, REMIND_LATER_MS);
    }
    var laterBtn = document.createElement('button');
    laterBtn.type = 'button';
    laterBtn.className = 'banner-btn';
    laterBtn.textContent = 'Remind me later';
    laterBtn.addEventListener('click', later);
    b.appendChild(document.createTextNode(' '));
    b.appendChild(laterBtn);
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'banner-close';
    close.setAttribute('aria-label', 'Hide this message (it comes back later)');
    close.title = 'Hide (comes back later)';
    close.textContent = '×';
    close.addEventListener('click', later);
    b.appendChild(close);
    banners.prepend(b);
  }

  function watchForUpdate(reg) {
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBanner(reg.waiting);
    reg.addEventListener('updatefound', function () {
      var w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', function () {
        if (w.state === 'installed' && navigator.serviceWorker.controller) {
          if (isEditor) showUpdateBanner(w);
          else w.postMessage('skipWaiting'); // the TV just updates
        }
      });
    });
  }

  var registration = navigator.serviceWorker.register('sw.js').then(function (reg) {
    watchForUpdate(reg);
    setInterval(function () { reg.update().catch(function () {}); }, UPDATE_CHECK_MS);
    return reg;
  });
  registration.catch(function () { /* no offline worker yet (e.g. not published): run normally */ });

  // "Check for updates" next to the version in the editor. It checks straight
  // away instead of waiting for the half-hourly check, and brings back the
  // update message if it was hidden with "Remind me later".
  var checkBtn = document.getElementById('check-updates');
  if (checkBtn) {
    var CHECK_LABEL = checkBtn.textContent;
    checkBtn.hidden = false;
    var say = function (text) {
      checkBtn.textContent = text;
      setTimeout(function () { checkBtn.textContent = CHECK_LABEL; checkBtn.disabled = false; }, 4000);
    };
    // A new version that is still downloading: wait (up to 30 s) until it's ready.
    var whenReady = function (worker) {
      return new Promise(function (resolve) {
        if (!worker || worker.state === 'installed' || worker.state === 'redundant') return resolve(worker);
        var timer = setTimeout(function () { resolve(worker); }, 30000);
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' || worker.state === 'redundant') { clearTimeout(timer); resolve(worker); }
        });
      });
    };
    checkBtn.addEventListener('click', function () {
      checkBtn.disabled = true;
      checkBtn.textContent = 'Checking…';
      if (!navigator.onLine) { say("Couldn't check: no internet"); return; }
      registration.then(function (reg) {
        return reg.update().then(function () { return whenReady(reg.installing || reg.waiting); }).then(function () {
          if (reg.waiting && navigator.serviceWorker.controller) {
            showUpdateBanner(reg.waiting);
            say('Update ready (see the top)');
          } else {
            say("You're up to date");
          }
        });
      }).catch(function () { say("Couldn't check: try again later"); });
    });
  }

  // Offer an "Install app" button in the editor when the browser allows it.
  var installBtn = document.getElementById('install-app');
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred = null;
      installBtn.hidden = true;
    });
  }
  window.addEventListener('appinstalled', function () {
    if (installBtn) installBtn.hidden = true;
    track('app-installed');
  });
})();
