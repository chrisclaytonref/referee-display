// Type-ahead name box. One shared suggestion list follows whichever input has focus.
// Free text is always allowed: the list ends with a "Use … as typed" option, so a
// new person whose name starts like a rostered one can still be entered exactly.
// With { dropdown: true } the box also works like a dropdown: clicking it (or ↓)
// lists every name, and typing narrows the list.
// The list sits inside an open dialog when the box is in one, so it shows above it.
// With { busy: fn } the list puts free people first: fn() returns
// { "lower-case name": "on Court 3" } for people who can't take this spot.
(function (root) {
  'use strict';

  var Names = root.RAD.Names;
  var MAX_SUGGESTIONS = 8;
  var LIST_ID = 'ac-list';

  var list = null;
  var current = null; // { input, items: [{label, value}], active, onCommit }

  function ensureList() {
    if (list) return list;
    list = document.createElement('ul');
    list.className = 'ac-list';
    list.id = LIST_ID;
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    list.addEventListener('mousedown', function (e) {
      var li = e.target.closest('li');
      if (!li || !current) return;
      e.preventDefault();
      commit(current, current.items[Number(li.dataset.index)].value);
    });
    document.body.appendChild(list);
    window.addEventListener('resize', close);
    // Keep the list under its box when the page or dialog scrolls (but not when the list itself does).
    window.addEventListener('scroll', function (e) {
      if (e.target !== list && current && !list.hidden) place(current);
    }, true);
    return list;
  }

  // Screen readers follow the open list and the highlighted name through these.
  function setExpanded(w, open) {
    w.input.setAttribute('aria-expanded', String(open));
    if (open && w.active >= 0) w.input.setAttribute('aria-activedescendant', LIST_ID + '-' + w.active);
    else w.input.removeAttribute('aria-activedescendant');
  }

  function close() {
    if (list) list.hidden = true;
    if (current) { current.items = []; current.active = -1; setExpanded(current, false); }
  }

  function renderList(w) {
    ensureList();
    list.innerHTML = '';
    w.items.forEach(function (item, i) {
      var li = document.createElement('li');
      li.textContent = item.label;
      if (item.note) {
        var note = document.createElement('span');
        note.className = 'ac-note';
        note.textContent = item.note;
        li.appendChild(note);
      }
      li.dataset.index = String(i);
      li.id = LIST_ID + '-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === w.active));
      li.className = (item.typed ? 'typed' : '') + (item.note ? ' busy' : '') + (i === w.active ? ' active' : '');
      list.appendChild(li);
    });
    if (!w.items.length) { list.hidden = true; setExpanded(w, false); return; }
    var host = w.input.closest('dialog') || document.body;
    if (list.parentNode !== host) host.appendChild(list);
    place(w);
    list.hidden = false;
    setExpanded(w, true);
    var active = list.children[w.active];
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function place(w) {
    var r = w.input.getBoundingClientRect();
    list.style.left = r.left + 'px';
    list.style.top = (r.bottom + 2) + 'px';
    list.style.minWidth = r.width + 'px';
    list.style.maxHeight = Math.max(120, Math.min(300, window.innerHeight - r.bottom - 12)) + 'px';
  }

  function byName(a, b) { return a.localeCompare(b); }

  function update(w) {
    var typed = w.input.value;
    var names = w.dropdown && !Names.normalize(typed)
      ? w.getPool().slice().sort(byName)
      : Names.suggest(typed, w.getPool(), w.dropdown || w.busy ? Infinity : MAX_SUGGESTIONS);
    var exact = names.some(function (n) { return Names.sameName(n, typed); });
    if (names.length === 1 && exact) names = [];
    var busy = w.busy ? w.busy() : {};
    var items = names.map(function (n) {
      var note = busy[n.trim().replace(/\s+/g, ' ').toLowerCase()];
      return { label: n, value: n, note: note || '' };
    });
    // Free people first; those already busy at this time after them, greyed.
    items = items.filter(function (it) { return !it.note; }).concat(items.filter(function (it) { return it.note; }));
    if (!w.dropdown) items = items.slice(0, MAX_SUGGESTIONS);
    if (items.length && !exact && Names.normalize(typed)) {
      var t = Names.normalize(typed);
      items.push({ label: 'Use "' + t + '" as typed', value: t, typed: true });
    }
    w.items = items;
    w.active = items.length ? 0 : -1;
    renderList(w);
  }

  function commit(w, value) {
    w.input.value = value;
    close();
    w.onCommit(value);
  }

  function attach(input, getPool, onCommit, options) {
    var w = {
      input: input, getPool: getPool, onCommit: onCommit, items: [], active: -1,
      dropdown: !!(options && options.dropdown), busy: options && options.busy
    };
    function isOpen() { return list && !list.hidden && current === w && w.items.length; }
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', LIST_ID);
    input.setAttribute('aria-expanded', 'false');
    ensureList();

    input.addEventListener('focus', function () {
      current = w;
      if (w.dropdown) update(w);
    });
    input.addEventListener('click', function () {
      if (w.dropdown && !isOpen()) { current = w; update(w); }
    });
    input.addEventListener('input', function () { current = w; update(w); });
    input.addEventListener('keydown', function (e) {
      var open = isOpen();
      if (e.key === 'ArrowDown' && !open && w.dropdown) {
        e.preventDefault();
        current = w;
        update(w);
      } else if (e.key === 'ArrowDown' && open) {
        e.preventDefault();
        w.active = (w.active + 1) % w.items.length;
        renderList(w);
      } else if (e.key === 'ArrowUp' && open) {
        e.preventDefault();
        w.active = (w.active - 1 + w.items.length) % w.items.length;
        renderList(w);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commit(w, open && w.active >= 0 ? w.items[w.active].value : input.value);
      } else if (e.key === 'Tab' && open && w.active >= 0) {
        commit(w, w.items[w.active].value);
      } else if (e.key === 'Escape' && open) {
        // Close just the suggestions, not a surrounding dialog.
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    });
    input.addEventListener('blur', function () {
      if (current === w) close();
      onCommit(input.value);
    });
  }

  root.RAD = Object.assign(root.RAD || {}, { Autocomplete: { attach: attach } });
})(typeof self !== 'undefined' ? self : this);
