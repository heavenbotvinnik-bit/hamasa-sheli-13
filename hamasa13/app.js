/* המסע שלי לגיל 13 - מחברת דיגיטלית. כל המידע נשמר רק במכשיר (localStorage). */
(function () {
  'use strict';
  var B = null;
  var PRODUCT = window.PRODUCT || { id: 'product', title: '' };
  var PID = PRODUCT.id;
  var KEY = 'nb:' + PID + ':data';          // what the child writes (this device only)
  var TICKET_KEY = 'nb:' + PID + ':ticket'; // the personal link this notebook was opened with
  var TIP_KEY = 'nb:' + PID + ':tip';
  var WHO = null;                          // verified owner: {n: name, id: notebook id, p: product}
  var state = load();
  var saveTimer = null;
  var deferredInstall = null;

  /* ---------- storage ---------- */
  function blank() { return { f: {}, lists: {}, ded: { locked: false, code: '' }, meta: {} }; }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.f) { s.lists = s.lists || {}; s.ded = s.ded || { locked: false, code: '' }; s.meta = s.meta || {}; return s; }
    } catch (e) {}
    return blank();
  }
  function save(quiet) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
        if (!quiet) flashSaved('נשמר ✓');
      } catch (e) {
        flashSaved('⚠️ לא הצלחתי לשמור. כדאי לשמור גיבוי לקובץ.', true);
      }
    }, 250);
  }
  var savedEl;
  function flashSaved(msg, stay) {
    savedEl.textContent = msg; savedEl.classList.add('show');
    clearTimeout(flashSaved.t);
    if (!stay) flashSaved.t = setTimeout(function () { savedEl.classList.remove('show'); }, 1400);
  }
  function get(k) { return state.f[k] == null ? '' : state.f[k]; }
  function set(k, v) { state.f[k] = v; save(); }

  /* ---------- dates ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); }
  function parseDate(s) {
    var m = /^\s*(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})\s*$/.exec(s || '');
    if (!m) return null;
    var y = +m[3]; if (y < 100) y += 2000;
    return new Date(y, +m[2] - 1, +m[1]).getTime();
  }

  /* ---------- tiny DOM helper ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }
  var uid = 0;

  /* ---------- fields ---------- */
  function autosize(t) {
    if (!t.offsetParent) return;
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 'px';
  }
  function area(key, lines, labelText, opts) {
    opts = opts || {};
    var id = 'f' + (++uid);
    var mirror = h('div', { class: 'print-mirror', style: '--lines:' + lines, 'aria-hidden': 'true' });
    var t = h('textarea', {
      id: id, class: 'lined', style: '--lines:' + lines, rows: lines, dir: 'auto',
      'data-key': key, 'aria-label': labelText ? null : (opts.aria || 'תיבת כתיבה')
    });
    t.value = get(key); mirror.textContent = t.value;
    t.addEventListener('input', function () {
      set(key, t.value); mirror.textContent = t.value; autosize(t);
      if (opts.onInput) opts.onInput(t.value);
    });
    return h('div', { class: 'q' }, labelText ? h('label', { for: id, text: labelText }) : null, t, mirror);
  }
  function lineInput(key, opts) {
    opts = opts || {};
    var i = h('input', {
      type: 'text', class: 'line-input' + (opts.date ? ' date' : ''), 'data-key': key, dir: opts.date ? 'ltr' : 'auto',
      inputmode: opts.date ? 'numeric' : null, placeholder: opts.date ? '__.__.____' : (opts.placeholder || null),
      'aria-label': opts.aria || null, autocomplete: 'off'
    });
    i.value = get(key);
    i.addEventListener('input', function () { set(key, i.value); if (opts.onInput) opts.onInput(i.value); });
    return i;
  }
  function inlineField(label, input) { return h('div', { class: 'inline-field' }, h('span', { text: label }), input); }
  function checkbox(key, labelText, onChange, extraClass) {
    var c = h('input', { type: 'checkbox', 'data-key': key });
    c.checked = !!state.f[key];
    c.addEventListener('change', function () { state.f[key] = c.checked; save(); if (onChange) onChange(c.checked); });
    return h('label', { class: 'check' + (extraClass ? ' ' + extraClass : '') }, c, labelText ? h('span', { text: labelText }) : null);
  }

  /* ---------- screens ---------- */
  var screens = [];   // {id, title, el}
  function addScreen(id, title, build) {
    var el = h('section', { class: 'screen', id: 'screen-' + id, 'aria-label': title });
    build(el);
    screens.push({ id: id, title: title, el: el });
  }

  function buildAll() {
    screens = []; uid = 0;
    var main = document.getElementById('book');
    main.innerHTML = '';

    // שער
    addScreen('cover', 'שער', function (el) {
      var c = B.cover;
      el.append(
        h('div', { class: 'banner cover' },
          h('div', { class: 'line' }, h('h1', { text: c[0] })),
          h('div', { class: 'big13', text: c[1] }),
          h('div', { class: 'line', text: c[2] }),
          h('div', { class: 'sub', text: c[3] }),
          h('div', { class: 'tag', text: c[4] })),
        h('div', { class: 'card' },
          (WHO && WHO.n)
            ? inlineField('השם שלי:', (function () { var i = lineInput('name', { aria: 'השם שלי' }); i.readOnly = true; i.classList.add('locked-name'); return i; })())
            : inlineField('השם שלי:', lineInput('name', { aria: 'השם שלי', placeholder: 'כאן כותבים את השם', onInput: function () { refreshCert(); updateMarks(); } })),
          h('p', { class: 'muted', text: (WHO && WHO.n) ? '🔒 המחברת הזאת שייכת לך. השם קבוע ויופיע בתעודת הסיום.' : 'השם יופיע בתעודת הסיום ובכל עמוד מודפס.' })));
    });

    // screen: gift + dedication
    addScreen('gift', B.gift[0], function (el) {
      var g = B.gift;
      var dedText = area('ded-text', 5, null, { aria: 'הקדשה אישית', onInput: function (v) {
        var d = el.querySelector('[data-key="ded-date"]');
        if (v.trim() && !get('ded-date')) { set('ded-date', today()); d.value = today(); }
      } });
      el.append(
        h('div', { class: 'banner warm' }, h('h2', { text: g[0] }), h('div', { class: 'sub', text: g[1] }), h('div', { class: 'sub', text: g[2] })),
        h('div', { class: 'card' },
          h('p', { class: 'lead', text: g[3] }),
          h('h3', { class: 'ded-title', text: B.dedication, style: 'color:var(--teal-d);font-size:1.35rem;margin:10px 0 8px' }),
          dedText,
          h('div', { style: 'display:flex;gap:10px 22px;flex-wrap:wrap' },
            inlineField('באהבה,', lineInput('ded-from', { aria: 'באהבה, ממי' })),
            inlineField('תאריך:', lineInput('ded-date', { date: true, aria: 'תאריך ההקדשה' }))),
          h('div', { class: 'lockbar', id: 'lockbar' })));
      setTimeout(renderLock);
    });

    // screen: before
    addScreen('before', B.before[0], function (el) {
      var b = B.before;
      el.append(
        h('div', { class: 'banner' }, h('h2', { text: b[0] }), h('div', { class: 'sub', text: b[1] })),
        h('div', { class: 'card' }, h('p', { class: 'lead', text: b[2] }), h('p', { text: b[3] }), h('p', { text: b[4] })),
        h('div', { class: 'quote', text: b[5] }));
    });

    // screen: map
    addScreen('map', B.map[0], function (el) {
      var m = B.map;
      var grid = h('div', { class: 'map', id: 'mapGrid' });
      B.stations.forEach(function (s) {
        grid.append(h('button', { type: 'button', class: 'stop', 'data-station': s.n, onclick: function () { go('s' + s.n); } },
          h('span', { class: 'box', 'aria-hidden': 'true' }), h('span', { text: s.n + '. ' + s.name })));
      });
      grid.append(h('div', { class: 'stop-end', text: B.mapEnd }));
      el.append(
        h('div', { class: 'banner' }, h('h2', { text: m[0] }), h('div', { class: 'sub', text: m[1] }), h('div', { class: 'sub', style: 'font-size:.95rem;margin-top:8px', text: m[2] })),
        grid,
        h('p', { class: 'center muted', style: 'font-size:1rem', text: B.mapNote }));
    });

    // 13 תחנות
    B.stations.forEach(function (s) {
      addScreen('s' + s.n, 'תחנה ' + s.n + ': ' + s.name, function (el) { buildStation(el, s); });
    });

    // screen: review
    addScreen('review', B.review[0], function (el) {
      var r = B.review;
      var card = h('div', { class: 'card' });
      [3, 4, 5, 6].forEach(function (i, k) { card.append(area('review-' + (k + 1), 2, r[i])); });
      el.append(
        h('div', { class: 'banner warm' }, h('h2', { text: r[0] }), h('div', { class: 'sub', text: r[1] }), h('div', { class: 'sub', text: r[2] })),
        card, h('div', { class: 'quote', text: r[7] }));
    });

    // תעודת סיום
    addScreen('cert', 'תעודת סיום', function (el) {
      var c = B.cert;
      var dateLabel = c[4].replace(/[\s_]+$/, '');
      var signLabel = c[5].replace(/[\s_]+$/, '');
      el.append(h('div', { class: 'cert' },
        h('div', { class: 'medal', 'aria-hidden': 'true', text: '🏅' }),
        h('h1', { text: c[0] }),
        h('div', { class: 'c2', text: c[1] }),
        h('h2', { text: c[2] }),
        h('div', { class: 'kid', id: 'certName' }),
        h('p', { text: c[3] }),
        h('div', { class: 'row' }, h('span', { text: dateLabel }),
          lineInput('cert-date', { date: true, aria: 'היום שבו השלמתי את המסע', onInput: function () { state.f['cert-date-auto'] = false; save(true); } })),
        h('p', { class: 'muted no-print', id: 'certHint' }),
        h('div', { class: 'row' }, h('span', { text: signLabel }),
          (function () { var i = lineInput('cert-sign', { aria: 'החתימה שלי: הקלד את שמך' , placeholder: 'מקלידים כאן את השם' }); i.classList.add('sign'); return i; })()),
        h('div', { class: 'end', text: c[6] })));
    });

    // screen: moments
    addScreen('moments', B.moments[1], function (el) {
      var m = B.moments;
      el.append(
        h('div', { class: 'banner' }, h('div', { class: 'kicker', text: m[0] }), h('h2', { text: m[1] }), h('div', { class: 'sub', text: m[2] })),
        h('div', { class: 'card' }, area('moments', 11, null, { aria: m[1] })));
    });

    // סיום (הכריכה האחורית)
    addScreen('back', 'סיום', function (el) {
      var b = B.back;
      el.append(
        h('div', { class: 'banner warm cover' }, h('div', { class: 'line', text: b[0] }), h('h1', { text: b[1] }), h('div', { class: 'tag', text: b[2] })),
        h('div', { class: 'card center' }, h('p', { class: 'lead', style: 'margin:0' }, b[3], h('br'), b[4], h('br'), b[5])));
    });

    // printed watermark at the top of every section (each section starts a new page)
    if (WHO) {
      screens.forEach(function (sc) { sc.el.insertBefore(h('div', { class: 'print-mark-s', 'aria-hidden': 'true', text: markText() }), sc.el.firstChild); });
    }
    screens.forEach(function (s) { main.appendChild(s.el); });
    buildProgress(); buildToc(); refreshAll();
  }

  function buildStation(el, s) {
    var n = s.n;
    el.append(
      h('div', { class: 'banner' }, h('div', { class: 'kicker', text: 'תחנה ' + n + ' מתוך 13' }), h('h1', { text: s.name }), h('div', { class: 'sub', text: s.sub })),
      h('div', { class: 'card idea' }, h('h3', { text: s.head }), h('p', { class: 'lead', style: 'margin:0', text: s.text })),
      h('div', { class: 'challenge' }, h('h3', { text: 'האתגר שלך' }), h('p', { style: 'margin:0', text: s.challenge })),
      h('div', { class: 'think' }, h('h3', { text: 'רגע למחשבה' }), area('s' + n + '-think', s.thinkLines, s.think)));

    s.journal.forEach(function (sec) {
      el.append(h('div', { class: 'banner journal' },
        h('div', { class: 'kicker', text: sec.label }), h('h2', { text: sec.title }),
        sec.note ? h('div', { class: 'sub', style: 'font-size:.98rem', text: sec.note }) : null));
      var card = h('div', { class: 'card' });
      sec.items.forEach(function (it) {
        if (it.type === 'q') card.append(area(it.id, it.lines, it.q));
        else if (it.type === 'days') card.append(h('div', { class: 'label', style: 'font-weight:500', text: it.label }), days(n, it.n));
        else if (it.type === 'list') card.append(list(it));
      });
      if (n === 13) letter(card, s.letter);
      el.append(card);
    });

    var box = h('div', { class: 'done-box', id: 'done-' + n });
    var dateIn = lineInput('s' + n + '-date', { date: true, aria: 'תאריך השלמת התחנה', onInput: refreshCert });
    box.append(
      checkbox('s' + n + '-done', 'השלמתי את התחנה', function (on) {
        if (on && !get('s' + n + '-date')) { set('s' + n + '-date', today()); dateIn.value = today(); }
        if (!on) { set('s' + n + '-date', ''); dateIn.value = ''; }
        refreshAll();
        if (on) celebrate(n);
      }),
      inlineField('תאריך:', dateIn));
    el.append(box);
  }

  function days(n, count) {
    var wrap = h('div', { class: 'days' });
    for (var d = 1; d <= count; d++) {
      var key = 's' + n + '-d' + d;
      var c = h('input', { type: 'checkbox', 'data-key': key, 'aria-label': 'יום ' + d });
      c.checked = !!state.f[key];
      (function (c, key) { c.addEventListener('change', function () { state.f[key] = c.checked; save(); }); })(c, key);
      wrap.append(h('label', { class: 'day check' }, h('span', { text: 'יום ' + d }), c));
    }
    return wrap;
  }

  function list(it) {
    if (!state.lists[it.id]) { state.lists[it.id] = []; for (var i = 0; i < it.init; i++) state.lists[it.id].push({ t: '', c: false }); }
    var rows = state.lists[it.id];
    var box = h('div', { class: 'list' });
    function row(item) {
      var c = h('input', { type: 'checkbox', 'aria-label': 'סימון פריט' });
      c.checked = !!item.c;
      var t = h('input', { type: 'text', class: 'line-input', dir: 'auto', 'aria-label': it.label + ': פריט', placeholder: '' });
      t.value = item.t || '';
      var r = h('div', { class: 'list-row' + (item.c ? ' got' : '') }, h('label', { class: 'check' }, c), t,
        h('button', { type: 'button', class: 'del', 'aria-label': 'מחיקת שורה', text: '✕', onclick: function () {
          var i = rows.indexOf(item); if (i > -1) rows.splice(i, 1); r.remove(); save();
        } }));
      c.addEventListener('change', function () { item.c = c.checked; r.classList.toggle('got', c.checked); save(); });
      t.addEventListener('input', function () { item.t = t.value; save(); });
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addBtn.click(); } });
      return r;
    }
    rows.forEach(function (item) { box.append(row(item)); });
    var addBtn = h('button', { type: 'button', class: 'btn small ghost add', text: '+ הוסף פריט', onclick: function () {
      var item = { t: '', c: false }; rows.push(item); var r = row(item); box.append(r); save(); r.querySelector('.line-input').focus();
    } });
    return h('div', null, h('div', { class: 'label', style: 'font-weight:500', text: it.label }), box, addBtn);
  }

  function letter(card, L) {
    var dateIn = lineInput('s13-letter-date', { date: true, aria: 'תאריך המכתב' });
    card.append(
      h('p', { class: 'muted', style: 'font-size:1rem', text: L.intro }),
      h('div', { style: 'font-weight:500;font-size:1.1rem;margin-bottom:4px', text: L.open }),
      area('s13-letter', 18, null, { aria: 'המכתב שלי', onInput: function (v) {
        if (v.trim() && !get('s13-letter-date')) { set('s13-letter-date', today()); dateIn.value = today(); }
      } }),
      h('div', { style: 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px 20px;align-items:center' },
        h('div', { style: 'font-family:Secular;font-size:1.15rem', text: L.sign }), inlineField('תאריך:', dateIn)),
      h('div', { class: 'quote', style: 'margin-top:14px', text: L.keep }));
  }

  /* ---------- dedication lock ---------- */
  function renderLock() {
    var bar = document.getElementById('lockbar'); if (!bar) return;
    var locked = state.ded.locked;
    var gift = document.getElementById('screen-gift');
    ['ded-text', 'ded-from', 'ded-date'].forEach(function (k) {
      var f = gift.querySelector('[data-key="' + k + '"]'); if (f) f.readOnly = locked;
    });
    bar.innerHTML = '';
    if (locked) {
      bar.append(h('span', { text: '🔒 ההקדשה נעולה. אפשר לקרוא אותה, ורק ההורים יכולים לשנות.' }),
        h('button', { type: 'button', class: 'btn small ghost', text: 'פתיחה להורים', onclick: unlockFlow }));
    } else {
      bar.append(h('span', { text: 'להורים: סיימתם לכתוב? נעלו את ההקדשה, כדי שהיא תישאר בדיוק כפי שכתבתם.' }),
        h('button', { type: 'button', class: 'btn small', text: '🔒 נעילת ההקדשה', onclick: lockFlow }));
    }
  }
  function codeBox() { return h('input', { class: 'code-input', type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', 'aria-label': 'קוד בן 4 ספרות' }); }
  function lockFlow() {
    var inp = codeBox(), err = h('div', { class: 'err' });
    dialog('נעילת ההקדשה', [
      h('p', { text: 'בחרו קוד של 4 ספרות. הקוד יידרש רק אם תרצו לשנות את ההקדשה בעתיד. כדאי לרשום אותו אצלכם.' }),
      inp, err
    ], [
      { label: 'נעילה', primary: true, fn: function () {
        if (!/^\d{4}$/.test(inp.value)) { err.textContent = 'צריך בדיוק 4 ספרות.'; return false; }
        state.ded = { locked: true, code: inp.value }; save(); renderLock(); flashSaved('ההקדשה ננעלה 🔒');
      } },
      { label: 'ביטול' }
    ]);
    setTimeout(function () { inp.focus(); }, 50);
  }
  function unlockFlow() {
    var inp = codeBox(), err = h('div', { class: 'err' });
    dialog('פתיחת ההקדשה', [h('p', { text: 'הקלידו את הקוד של ההורים:' }), inp, err], [
      { label: 'פתיחה', primary: true, fn: function () {
        if (inp.value !== state.ded.code) { err.textContent = 'הקוד לא נכון.'; return false; }
        state.ded.locked = false; save(); renderLock();
      } },
      { label: 'ביטול' }
    ]);
    setTimeout(function () { inp.focus(); }, 50);
  }

  function markText() {
    var n = (WHO && WHO.n) || (get('name') || '').trim() || '____';
    return PRODUCT.title + ' · המחברת של ' + n + ' · מחברת מס׳ ' + (WHO ? WHO.id : '');
  }
  function updateMarks() {
    var t = markText();
    document.querySelectorAll('.print-mark-s').forEach(function (m) { m.textContent = t; });
    var pm = document.getElementById('printMark'); if (pm) pm.textContent = t;
  }

  /* ---------- progress, map, certificate ---------- */
  function doneCount() { var c = 0; for (var n = 1; n <= 13; n++) if (state.f['s' + n + '-done']) c++; return c; }
  function buildProgress() {
    var p = document.getElementById('progress'); p.innerHTML = '';
    B.stations.forEach(function (s) {
      p.append(h('button', { type: 'button', 'data-station': s.n, title: 'תחנה ' + s.n + ': ' + s.name, 'aria-label': 'תחנה ' + s.n + ': ' + s.name, text: String(s.n), onclick: function () { go('s' + s.n); } }));
    });
  }
  function buildToc() {
    var t = document.getElementById('toc'); t.innerHTML = '';
    screens.forEach(function (s) {
      t.append(h('button', { type: 'button', 'data-go': s.id, text: s.title, onclick: function () { closeSheet('menu'); go(s.id); } }));
    });
  }
  function refreshAll() {
    var c = doneCount();
    document.getElementById('progressText').textContent = c === 13 ? 'השלמת את כל 13 התחנות! 🎉' : 'השלמת ' + c + ' מתוך 13 תחנות';
    for (var n = 1; n <= 13; n++) {
      var on = !!state.f['s' + n + '-done'];
      document.querySelectorAll('[data-station="' + n + '"]').forEach(function (b) { b.classList.toggle('done', on); });
      var tb = document.querySelector('#toc [data-go="s' + n + '"]'); if (tb) tb.classList.toggle('done', on);
      var box = document.getElementById('done-' + n); if (box) box.classList.toggle('is-done', on);
      var stop = document.querySelector('#mapGrid [data-station="' + n + '"]');
      if (stop) stop.setAttribute('aria-label', 'תחנה ' + n + (on ? ', הושלמה' : ''));
    }
    refreshCert();
  }
  function refreshCert() {
    var nameEl = document.getElementById('certName'); if (!nameEl) return;
    var name = (get('name') || '').trim();
    nameEl.textContent = name || 'השם יופיע כאן (כותבים אותו בעמוד השער)';
    nameEl.classList.toggle('empty', !name);
    var all = doneCount() === 13;
    var dIn = document.querySelector('[data-key="cert-date"]');
    var auto = state.f['cert-date-auto'] !== false;
    if (all && (auto || !get('cert-date'))) {
      var latest = null, latestStr = '';
      for (var n = 1; n <= 13; n++) { var s = get('s' + n + '-date'), t = parseDate(s); if (t != null && (latest == null || t > latest)) { latest = t; latestStr = s.trim(); } }
      var v = latestStr || today();
      if (get('cert-date') !== v) { state.f['cert-date'] = v; save(true); }
      state.f['cert-date-auto'] = true;
    } else if (!all && auto && get('cert-date')) {
      state.f['cert-date'] = ''; save(true);
    }
    if (dIn && document.activeElement !== dIn) dIn.value = get('cert-date');
    var hint = document.getElementById('certHint');
    if (hint) hint.textContent = all ? '' : 'התאריך יתמלא לבד ביום שבו תשלים את כל 13 התחנות. (השלמת ' + doneCount() + ' מתוך 13)';
  }
  function celebrate(n) {
    if (doneCount() === 13) {
      dialog('🎉 השלמת את כל 13 התחנות!', [h('p', { text: 'עשית דרך! תעודת הסיום שלך מחכה לך.' })], [
        { label: 'לתעודת הסיום', primary: true, fn: function () { go('cert'); } }, { label: 'אחר כך' }]);
    } else flashSaved('כל הכבוד! תחנה ' + n + ' הושלמה 🎉');
  }

  /* ---------- navigation ---------- */
  var current = null;
  function go(id) { if (location.hash !== '#' + id) location.hash = id; else show(id); }
  function show(id) {
    var idx = screens.findIndex(function (s) { return s.id === id; });
    if (idx < 0) idx = screens.findIndex(function (s) { return s.id === 'map'; });
    current = screens[idx];
    screens.forEach(function (s) { s.el.classList.toggle('active', s === current); });
    document.querySelectorAll('#progress button').forEach(function (b) { b.classList.toggle('here', 's' + b.dataset.station === current.id); });
    var prev = screens[idx - 1], next = screens[idx + 1];
    var pb = document.getElementById('prevBtn'), nb = document.getElementById('nextBtn');
    pb.hidden = !prev; nb.hidden = !next;
    if (prev) pb.textContent = '→ ' + prev.title;
    if (next) nb.textContent = next.title + ' ←';
    pb.onclick = function () { if (prev) go(prev.id); };
    nb.onclick = function () { if (next) go(next.id); };
    window.scrollTo(0, 0);
    current.el.querySelectorAll('textarea').forEach(autosize);
    document.title = current.title + ' | המסע שלי לגיל 13';
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });

  /* ---------- dialogs & menu ---------- */
  function openSheet(id) { document.getElementById(id).hidden = false; }
  function closeSheet(id) { document.getElementById(id).hidden = true; }
  function dialog(title, body, actions) {
    document.getElementById('dialogTitle').textContent = title;
    var b = document.getElementById('dialogBody'); b.innerHTML = ''; b.append.apply(b, body);
    var a = document.getElementById('dialogActions'); a.innerHTML = '';
    (actions || [{ label: 'סגירה', primary: true }]).forEach(function (act) {
      a.append(h('button', { type: 'button', class: 'btn' + (act.primary ? '' : ' ghost'), text: act.label, onclick: function () {
        if (act.fn && act.fn() === false) return; closeSheet('dialog');
      } }));
    });
    openSheet('dialog');
  }
  document.querySelectorAll('.sheet-backdrop').forEach(function (bd) {
    bd.addEventListener('click', function (e) { if (e.target === bd || e.target.closest('[data-close]')) bd.hidden = true; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.querySelectorAll('.sheet-backdrop').forEach(function (bd) { bd.hidden = true; });
    if (e.key === 'Enter' && !document.getElementById('dialog').hidden && e.target.classList.contains('code-input')) {
      var p = document.querySelector('#dialogActions .btn'); if (p) p.click();
    }
  });

  /* ---------- backup ---------- */
  function backupName() {
    // שם באותיות לועזיות: שמות קבצים בעברית לא נשמרים נכון בכל הדפדפנים
    return PID + '-backup-' + today().replace(/\./g, '-') + '.json';
  }
  function doBackup() {
    state.meta.lastBackup = today();
    var payload = JSON.stringify({ app: 'masa-notebook', version: 2, product: PID, notebook: WHO && WHO.id, name: WHO && WHO.n, savedAt: new Date().toISOString(), data: state }, null, 1);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    var name = backupName();
    var blob = new Blob([payload], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) {}
    var touch = matchMedia('(pointer:coarse)').matches;
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'גיבוי: המסע שלי לגיל 13' }).then(afterBackup, function (e) {
        if (e && e.name !== 'AbortError') download(blob, name);
      });
    } else { download(blob, name); afterBackup(); }
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name }); document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function afterBackup() { updateLastBackup(); flashSaved('הגיבוי נשמר ✓'); }
  function updateLastBackup() {
    document.getElementById('lastBackup').textContent = state.meta.lastBackup ? 'גיבוי אחרון: ' + state.meta.lastBackup : 'עוד לא נשמר גיבוי. כדאי לשמור מדי פעם.';
  }
  function doRestore(file) {
    var r = new FileReader();
    r.onload = function () {
      var obj;
      try { obj = JSON.parse(r.result); } catch (e) { obj = null; }
      if (!obj || obj.app !== 'masa-notebook' || obj.product !== PID || !obj.data || !obj.data.f) {
        dialog('הקובץ לא מתאים', [h('p', { text: 'זה לא נראה כמו קובץ גיבוי של "' + PRODUCT.title + '". נסו לבחור קובץ אחר.' })]);
        return;
      }
      var who = (obj.name || obj.data.f.name || '').trim();
      if (WHO && !WHO.n ? (obj.notebook !== WHO.id) : (MasaLock.normName(who) !== MasaLock.normName(get('name')))) {
        dialog('הגיבוי שייך למחברת אחרת', [h('p', { text: 'אפשר לטעון רק גיבוי של המחברת של ' + get('name') + '.' + (who ? ' הקובץ הזה שייך למחברת של ' + who + '.' : '') })]);
        return;
      }
      dialog('לטעון את הגיבוי?', [
        h('p', { text: 'הגיבוי' + (who ? ' של ' + who : '') + (obj.data.meta && obj.data.meta.lastBackup ? ' מתאריך ' + obj.data.meta.lastBackup : '') + ' יחליף את כל מה שכתוב עכשיו במחברת במכשיר הזה.' })
      ], [
        { label: 'כן, לטעון', primary: true, fn: function () {
          var keepName = get('name');
          state = obj.data; if (WHO && WHO.n) state.f.name = keepName; state.meta = state.meta || {}; state.meta.notebookId = WHO.id; state.lists = state.lists || {}; state.ded = state.ded || { locked: false, code: '' }; state.meta = state.meta || {};
          try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
          buildAll(); updateLastBackup(); go('map'); show('map'); flashSaved('הגיבוי נטען ✓');
        } },
        { label: 'ביטול' }
      ]);
    };
    r.readAsText(file);
  }

  /* ---------- install / help ---------- */
  var isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var ua = navigator.userAgent;
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/.test(ua);
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
  function installHelp() {
    closeSheet('menu');
    if (isStandalone) { dialog('המחברת כבר על מסך הבית ✓', [h('p', { text: 'פותחים אותה מהאייקון במסך הבית.' })]); return; }
    if (deferredInstall) {
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function () { deferredInstall = null; });
      return;
    }
    var body = [];
    if (isIOS || !isAndroid) body.push(h('p', null, h('b', { text: 'באייפון או באייפד (בדפדפן Safari):' })),
      h('ol', null, h('li', { text: 'לוחצים על כפתור השיתוף (ריבוע עם חץ למעלה) בתחתית המסך.' }),
        h('li', { text: 'גוללים ובוחרים "הוספה למסך הבית" (Add to Home Screen).' }),
        h('li', { text: 'לוחצים "הוסף". מעכשיו פותחים את המחברת רק מהאייקון.' })));
    if (isAndroid || !isIOS) body.push(h('p', null, h('b', { text: 'באנדרואיד (בדפדפן Chrome):' })),
      h('ol', null, h('li', { text: 'לוחצים על שלוש הנקודות ⋮ למעלה.' }),
        h('li', { text: 'בוחרים "הוספה למסך הבית" או "התקנת אפליקציה".' })));
    if (!isIOS && !isAndroid) body.push(h('p', null, h('b', { text: 'במחשב (Chrome או Edge):' }), ' לוחצים על סמל ההתקנה בצד שורת הכתובת. אפשר גם פשוט לשמור את הקישור במועדפים.'));
    body.push(h('p', { class: 'muted', text: 'חשוב באייפון: מה שנכתב בתוך Safari ומה שנכתב באפליקציה שעל מסך הבית נשמרים בנפרד. לכן כדאי להוסיף למסך הבית לפני שמתחילים לכתוב. באייקון יבקשו שוב את הקוד האישי. אם כבר כתבתם ב-Safari, שמרו שם גיבוי וטענו אותו באפליקציה.' }));
    dialog('הוספה למסך הבית', body);
  }
  function about() {
    closeSheet('menu');
    dialog('איך המחברת עובדת?', [
      h('ul', null,
        h('li', { text: 'כל מה שכותבים נשמר לבד, מיד, רק במכשיר הזה. אין חשבון ואין סיסמה, ואף אחד אחר לא רואה.' }),
        h('li', { text: 'אפשר להיכנס לתחנות בכל סדר: דרך מפת המסע או הפס הצבעוני למעלה.' }),
        h('li', { text: 'כשמסמנים "השלמתי את התחנה", התאריך נכתב לבד והתחנה נצבעת במפה.' }),
        h('li', { text: 'כדי לעבור למכשיר אחר: "שמירת גיבוי לקובץ" כאן. במכשיר החדש פותחים את הקישור האישי, מקלידים את הקוד, ואז "טעינת גיבוי".' }),
        h('li', { text: 'מומלץ לשמור גיבוי מדי פעם, למשל אחרי כל תחנה. אם מוחקים את נתוני הדפדפן, מה שלא גובה ילך לאיבוד.' })),
      h('p', { class: 'muted', text: (PRODUCT.title || '') + ' · גרסה ' + (PRODUCT.version || '') + (WHO ? ' · מחברת מס׳ ' + WHO.id : '') })
    ]);
  }

  /* ---------- init ---------- */
  savedEl = document.getElementById('saved');
  function boot(book, who) {
    B = book; WHO = who;
    if (who.n) state.f.name = who.n;      // fixed name: always the one in the personal link
    state.meta.notebookId = who.id; save(true);
    var mark = document.getElementById('printMark');
    if (mark) mark.textContent = markText();
    document.body.classList.remove('locked');
    document.getElementById('gate').hidden = true;
    buildAll();
    updateLastBackup();
    document.getElementById('mapBtn').onclick = function () { go('map'); };
    document.getElementById('menuBtn').onclick = function () { updateLastBackup(); openSheet('menu'); };
    document.getElementById('backupBtn').onclick = function () { closeSheet('menu'); doBackup(); };
    document.getElementById('restoreBtn').onclick = function () { document.getElementById('restoreFile').click(); };
    document.getElementById('restoreFile').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; closeSheet('menu'); if (f) doRestore(f); };
    document.getElementById('printBtn').onclick = function () { closeSheet('menu'); setTimeout(function () { window.print(); }, 150); };
    document.getElementById('installBtn').onclick = installHelp;
    document.getElementById('aboutBtn').onclick = about;


    window.addEventListener('resize', function () { if (current) current.el.querySelectorAll('textarea').forEach(autosize); });
    window.addEventListener('beforeprint', function () { save(true); });


    var start = location.hash.slice(1);
    var hasData = Object.keys(state.f).some(function (k) { return state.f[k] && k !== 'name'; });
    show(start || (hasData ? 'map' : 'cover'));
  }

  /* ---------- opening with the personal link + code ---------- */
  function gateMsg(title, text) {
    document.body.classList.add('locked');
    document.getElementById('gate').hidden = false;
    document.getElementById('gateForm').hidden = true;
    document.getElementById('gateNoLink').hidden = true;
    var m = document.getElementById('gateMsg'); m.hidden = false;
    m.querySelector('h2').textContent = title; m.querySelector('p').textContent = text;
  }
  /* Cancelled notebooks: the seller publishes revoked.js with the cancelled notebook numbers.
     Checked on every opening (the file is fetched fresh whenever the device is online). The writing is kept. */
  function isRevoked(id) {
    var r = window.REVOKED;
    return !!(r && r.p === PID && Array.isArray(r.ids) && r.ids.indexOf(id) > -1);
  }
  function revokedError() { var e = new Error('revoked'); e.revoked = true; return e; }
  function showRevoked() {
    gateMsg('הגישה למחברת הזאת בוטלה', 'לפרטים פנו למי שמכר לכם את המחברת. מה שנכתב במחברת לא נמחק, והוא יחזור אם הגישה תוחזר.');
  }
  function openWith(key, ticket, ticketStr, fresh, boundId) {
    if (!fresh && boundId !== ticket.id) return Promise.reject(new Error('ticket does not match this device'));
    return MasaLock.verifyProof(key, ticket).then(function (who) {
      if (isRevoked(who.id)) throw revokedError();
      return MasaLock.decryptContent(key, PID, window.BOOK_ENC).then(function (book) {
        if (!fresh) return boot(book, who);
        try { localStorage.setItem(TICKET_KEY, ticketStr); } catch (e) {}
        var keep = (key && key.soft) ? Promise.reject(new Error('never store a raw key')) : MasaLock.storeKey(PID, { key: key, id: who.id });
        return keep.then(function () { boot(book, who); }, function () {
          boot(book, who);
          flashSaved('⚠️ המכשיר לא מאפשר לזכור את הפתיחה. בפעם הבאה יבקשו שוב את הקוד.', true);
        });
      });
    });
  }
  function gate() {
    if (!MasaLock.ready || !window.hashwasm) {
      return gateMsg('הדפדפן לא מתאים', 'המחברת צריכה דפדפן עדכני (Chrome, Safari, Edge או Firefox). נסו לעדכן את הדפדפן או לפתוח את הקישור בדפדפן אחר.');
    }
    if (!window.BOOK_ENC) return gateMsg('המחברת עוד לא מוכנה', 'התוכן של המחברת עוד לא הועלה. פנו למי ששלח לכם את הקישור.');
    var saved = null; try { saved = localStorage.getItem(TICKET_KEY); } catch (e) {}
    var tk = saved && MasaLock.readTicket(saved);
    (tk ? MasaLock.loadKey(PID) : Promise.resolve(null)).then(function (rec) {
      if (rec && rec.key && tk) return openWith(rec.key, tk, saved, false, rec.id);
      throw new Error('not opened yet');
    }).catch(function (e) {
      if (e && e.revoked) return showRevoked();
      document.body.classList.add('locked');
      document.getElementById('gate').hidden = false;
      var t = new URLSearchParams(location.search).get('k') || window.DEMO_TICKET || null;
      showGate(t ? MasaLock.readTicket(t) : null, t);
    });
  }
  function showGate(ticket, ticketStr) {
    var nameEl = document.getElementById('gateName'), form = document.getElementById('gateForm'), noLink = document.getElementById('gateNoLink');
    var code = document.getElementById('gateCode'), err = document.getElementById('gateErr'), btn = document.getElementById('gateBtn');
    if (ticket && ticket.p !== PID) { ticket = null; document.getElementById('gateLinkErr').textContent = 'הקישור הזה שייך למחברת אחרת.'; }
    form.hidden = !ticket; noLink.hidden = !!ticket;
    if (!ticket) {
      document.getElementById('gateLinkBtn').onclick = function () {
        var v = document.getElementById('gateLink').value.trim(), m = /[?&]k=([^&#\s]+)/.exec(v), str = m ? m[1] : v;
        var tk = MasaLock.readTicket(str);
        if (!tk) { document.getElementById('gateLinkErr').textContent = 'זה לא נראה כמו הקישור האישי. נסו להעתיק אותו שוב בשלמותו.'; return; }
        if (tk.p !== PID) { document.getElementById('gateLinkErr').textContent = 'הקישור הזה שייך למחברת אחרת.'; return; }
        try { history.replaceState(null, '', location.pathname + '?k=' + str); } catch (e) {}
        showGate(tk, str);
      };
      return;
    }
    nameEl.textContent = ticket.n || 'מחברת אישית';
    var codeLen = ticket.cl || 12; // links issued before the change have 12-digit codes
    code.maxLength = codeLen + Math.floor((codeLen - 1) / 4);
    code.placeholder = codeLen === 4 ? '____' : '____-____-____';
    var lbl = document.querySelector('label[for="gateCode"]'); if (lbl) lbl.textContent = 'הקוד האישי (' + codeLen + ' ספרות)';
    code.addEventListener('input', function () {
      var d = MasaLock.normCode(code.value).slice(0, codeLen), f = MasaLock.fmtCode(d);
      if (code.value !== f) code.value = f;
    });
    var fails = 0;
    // a direct click handler (not only form submit): some viewers block form submission
    btn.onclick = function (e) { e.preventDefault(); submit(); };
    code.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    form.onsubmit = function (e) { e.preventDefault(); submit(); };
    function submit() {
      if (btn.disabled) return;
      var c = MasaLock.normCode(code.value);
      if (c.length !== codeLen) { err.textContent = 'הקוד הוא ' + codeLen + ' ספרות.'; return; }
      btn.disabled = true; err.textContent = ''; btn.textContent = 'בודק… (זה לוקח כמה שניות)';
      MasaLock.openTicket(ticket, c).then(function (r) {
        return openWith(r.key, ticket, ticketStr, true);
      }).catch(function (e2) {
        if (e2 && e2.revoked) return showRevoked();
        fails++;
        err.textContent = 'הקוד לא נכון. בדקו את הספרות ונסו שוב.';
        setTimeout(function () { btn.disabled = false; btn.textContent = 'פתיחת המחברת'; }, Math.min(15000, 1000 * fails * fails));
      });
    }
  }
  gate();

  var tip = document.getElementById('installTip');
  var tipSeen = false; try { tipSeen = !!localStorage.getItem(TIP_KEY); } catch (e) {}
  if (!isStandalone && (isIOS || isAndroid) && !tipSeen) tip.hidden = false;
  document.getElementById('tipClose').onclick = function () { tip.hidden = true; try { localStorage.setItem(TIP_KEY, '1'); } catch (e) {} };
  document.getElementById('tipHow').onclick = installHelp;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
