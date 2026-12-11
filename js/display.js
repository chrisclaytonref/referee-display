// TV display page: receives games from the editor, ticks every second,
// renders the court-columns board, and scrolls back to now/next on its own.
(function () {
  'use strict';

  var S = RAD.Schedule;
  var V = RAD.DisplayView;

  var AUTO_RETURN_MS = 30000;
  var OFFLINE_AFTER_MS = 6000; // the editor answers every 2 s hello
  var TICK_MS = 1000;

  var params = new URLSearchParams(location.search);
  // Which venue this TV shows. The editor can switch it while it's open.
  var target = { venue: params.get('venue') || '', date: params.get('date') || '' };
  var openedOnTv = params.get('tv') === '1';
  var FULLSCREEN_HINT_AFTER_MS = 1500;

  var el = {
    venue: document.getElementById('venue'),
    label: document.getElementById('label'),
    countdown: document.getElementById('countdown'),
    clock: document.getElementById('clock'),
    preview: document.getElementById('preview'),
    scroller: document.getElementById('scroller'),
    message: document.getElementById('message'),
    offline: document.getElementById('offline'),
    fsHint: document.getElementById('fs-hint')
  };

  var board = S.buildBoard([]);
  var roundLen = S.roundLength([]);
  var clockOffsetMs = 0;
  var focus = false;
  var dataVersion = 0;
  var renderedKey = '';
  var lastNowIndex = null;
  var lastUserActivity = -Infinity;
  var needsJump = true;
  var lastStateAt = null;

  function showVenueName() {
    document.title = target.venue ? target.venue + ' · Referee Display' : 'Referee Display';
    el.venue.textContent = target.venue;
  }
  showVenueName();

  function showMessage(text) {
    el.message.textContent = text;
    el.message.hidden = !text;
  }

  var lastSignature = '';

  function onState(payload) {
    lastStateAt = Date.now();
    // The editor answers every 2 s hello; only rebuild when something changed,
    // so a rebuild never interrupts someone scrolling the TV.
    var signature = JSON.stringify([payload.games || [], payload.clockOffsetMs || 0, !!payload.focus]);
    if (signature === lastSignature) return;
    lastSignature = signature;
    board = S.buildBoard(payload.games || []);
    roundLen = S.roundLength(board.rounds);
    clockOffsetMs = payload.clockOffsetMs || 0;
    if (focus !== !!payload.focus) needsJump = true;
    focus = !!payload.focus;
    dataVersion++;
    showMessage('');
    tick();
  }

  // "starts in 23:41": the words are small, the numbers big.
  var shownCountdown = null;
  function setCountdown(text) {
    if (text === shownCountdown) return;
    shownCountdown = text;
    el.countdown.textContent = '';
    var m = /^(starts in )(.*)$/.exec(text);
    if (!m) { el.countdown.textContent = text; return; }
    var pre = document.createElement('span');
    pre.className = 'cd-pre';
    pre.textContent = m[1];
    el.countdown.appendChild(pre);
    el.countdown.appendChild(document.createTextNode(m[2]));
  }

  function animateRoundChange() {
    var boardEl = el.scroller.querySelector('.board');
    if (!boardEl) return;
    ['now', 'next'].forEach(function (state) {
      Array.prototype.forEach.call(boardEl.querySelectorAll('.card.' + state), function (card, i) {
        card.style.setProperty('--i', i);
      });
    });
    boardEl.classList.add('entering');
  }

  function targetIndex(ph) {
    return ph.nowIndex >= 0 ? ph.nowIndex : ph.nextIndex;
  }

  function scrollToRound(index, smooth) {
    var label = el.scroller.querySelector('.round-label[data-round="' + index + '"]');
    if (!label) return;
    var head = el.scroller.querySelector('.court-head');
    var headHeight = head ? head.getBoundingClientRect().height : 0;
    var top = label.getBoundingClientRect().top - el.scroller.getBoundingClientRect().top +
      el.scroller.scrollTop - headHeight - 8;
    top = Math.max(0, Math.round(top));
    if (Math.abs(el.scroller.scrollTop - top) < 4) return;
    el.scroller.scrollTo({ top: top, behavior: smooth ? 'smooth' : 'auto' });
  }

  function tick() {
    var now = new Date(Date.now() + clockOffsetMs);
    var minutes = S.minutesOfDay(now);
    var ph = S.phase(board.rounds, minutes, roundLen);
    var secondsToNext = ph.nextIndex >= 0 ? Math.ceil((board.rounds[ph.nextIndex] - minutes) * 60) : 0;
    var header = V.headerText(ph, board.rounds, secondsToNext);

    el.label.textContent = header.label;
    setCountdown(header.countdown);
    el.clock.textContent = S.formatTime(Math.floor(minutes));
    el.preview.hidden = clockOffsetMs === 0;
    el.offline.hidden = lastStateAt === null || Date.now() - lastStateAt < OFFLINE_AFTER_MS;

    var key = dataVersion + '|' + ph.state + '|' + ph.nowIndex + '|' + ph.nextIndex;
    if (key !== renderedKey) {
      var keepTop = el.scroller.scrollTop;
      el.scroller.innerHTML = V.boardHTML(board, ph, target.venue, target.date, { focus: focus });
      el.scroller.scrollTop = keepTop;
      // When the round rolls over, the new NOW and NEXT boxes slide in, court by court.
      if (lastNowIndex !== null && ph.nowIndex !== lastNowIndex) animateRoundChange();
      renderedKey = key;
    }

    var round = targetIndex(ph);
    if (round < 0) return;
    if (needsJump) {
      needsJump = false;
      lastNowIndex = ph.nowIndex;
      scrollToRound(round, false);
    } else if (ph.nowIndex !== lastNowIndex) {
      lastNowIndex = ph.nowIndex;
      scrollToRound(round, true);
    } else if (Date.now() - lastUserActivity > AUTO_RETURN_MS) {
      scrollToRound(round, true);
    }
  }

  function markUserActivity() {
    lastUserActivity = Date.now();
  }

  ['wheel', 'keydown', 'pointerdown', 'touchstart'].forEach(function (type) {
    window.addEventListener(type, markUserActivity, { passive: true });
  });

  document.addEventListener('dblclick', function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else goFullscreen();
  });

  function goFullscreen() {
    var root = document.documentElement;
    if (document.fullscreenElement || !root.requestFullscreen) return Promise.resolve();
    try {
      return root.requestFullscreen().catch(function () { /* needs a click: the hint covers it */ });
    } catch (e) {
      return Promise.resolve();
    }
  }

  // Opened straight onto the TV: try to go full screen by itself. If the browser
  // wants a click first, cover the screen with "Click anywhere to go full screen".
  if (openedOnTv) {
    goFullscreen();
    setTimeout(function () { if (!document.fullscreenElement) el.fsHint.hidden = false; }, FULLSCREEN_HINT_AFTER_MS);
  }
  el.fsHint.addEventListener('click', function () {
    el.fsHint.hidden = true;
    goFullscreen();
  });
  document.addEventListener('fullscreenchange', function () {
    if (document.fullscreenElement) el.fsHint.hidden = true;
  });

  // The editor switched this TV to another venue: start afresh with its games.
  function onShow() {
    var url = new URL(location.href);
    url.searchParams.set('venue', target.venue);
    url.searchParams.set('date', target.date);
    try { history.replaceState(null, '', url.toString()); } catch (e) { /* local file: fine either way */ }
    showVenueName();
    lastSignature = '';
    board = S.buildBoard([]);
    roundLen = S.roundLength([]);
    dataVersion++;
    needsJump = true;
    lastNowIndex = null;
    showMessage('Waiting for the editor…');
    tick();
  }

  if (RAD.Channel.connectDisplay(window, target, { onState: onState, onShow: onShow, onFullscreen: goFullscreen })) {
    showMessage('Waiting for the editor…');
  } else {
    showMessage('Open the display from the editor window.');
  }

  el.scroller.focus();
  tick();
  setInterval(tick, TICK_MS);
})();
