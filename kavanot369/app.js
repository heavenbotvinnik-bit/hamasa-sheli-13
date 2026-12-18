/* מחברת הכוונות שלי - מחברת דיגיטלית בשיטת 3/6/9. כל המידע נשמר רק במכשיר (localStorage). */
(function () {
  'use strict';
  var B = null;
  var PRODUCT = window.PRODUCT || { id: 'product', title: '' };
  var PID = PRODUCT.id;
  var KEY = 'nb:' + PID + ':data';          // what the owner writes (this device only)
  var TICKET_KEY = 'nb:' + PID + ':ticket'; // the personal link this notebook was opened with
  var TIP_KEY = 'nb:' + PID + ':tip';
  var WHO = null;                          // verified owner: {n: name, id: notebook id, p: product}
  var DAYS = 30, CYCLES = 10;
  var PARTS = [['m', 3], ['n', 6], ['e', 9]];
  var state = load();
  var saveTimer = null;
  var deferredInstall = null;

  var EMBLEM = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><circle cx="120" cy="128" r="82"/><polygon points="120,46 191.01,169 48.99,169"/><polygon points="120,210 191.01,87 48.99,87"/><g stroke-dasharray="5 4" stroke-width="1.5"><line x1="120" y1="46" x2="120" y2="210"/><line x1="38" y1="128" x2="202" y2="128"/><line x1="70.65" y1="62.51" x2="90.11" y2="88.33"/><line x1="169.35" y1="62.51" x2="149.89" y2="88.33"/><circle cx="120" cy="128" r="44"/><circle cx="120" cy="128" r="26"/><path d="M98 189 A22 22 0 0 1 142 189"/></g><g stroke-width="1.6" fill="var(--dot,#fff)"><circle cx="120" cy="46" r="3.6"/><circle cx="120" cy="210" r="3.6"/><circle cx="38" cy="128" r="3.6"/><circle cx="202" cy="128" r="3.6"/><circle cx="70.65" cy="62.51" r="3.6"/><circle cx="169.35" cy="62.51" r="3.6"/></g><g fill="currentColor" stroke="none" font-family="Rubik,Arial,sans-serif" font-size="30" text-anchor="middle"><text x="120" y="36">9</text><text x="24" y="194">6</text><text x="216" y="194">3</text></g></svg>';
  function emblem(cls) { var d = document.createElement('div'); d.className = 'emblem' + (cls ? ' ' + cls : ''); d.innerHTML = EMBLEM; return d; }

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

  /* ---------- dates & text ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); }
  function fill(s, o) { return String(s).replace(/\{(\w)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }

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
      'data-key': key, placeholder: opts.placeholder || null, 'aria-label': labelText ? null : (opts.aria || 'תיבת כתיבה')
    });
    t.value = get(key); mirror.textContent = t.value;
    t.addEventListener('input', function () {
      set(key, t.value); mirror.textContent = t.value; autosize(t);
      if (opts.onInput) opts.onInput(t.value);
    });
    return h('div', { class: 'q' + (opts.cls ? ' ' + opts.cls : '') }, labelText ? h('label', { for: id, text: labelText }) : null, t, mirror);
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

  /* one writing line of the 3/6/9 practice: a single-line box that wraps, Enter jumps to the next line */
  function writeLine(key, num, aria, onInput) {
    var mirror = h('div', { class: 'print-mirror wl-mirror', 'aria-hidden': 'true' });
    var t = h('textarea', { class: 'wl-input', rows: 1, dir: 'auto', 'data-key': key, 'aria-label': aria, enterkeyhint: 'next' });
    t.value = get(key); mirror.textContent = t.value;
    t.addEventListener('input', function () {
      var v = t.value.replace(/\n+/g, ' ');
      if (v !== t.value) t.value = v;
      set(key, v); mirror.textContent = v; autosize(t);
      if (onInput) onInput(v);
    });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var all = Array.prototype.slice.call(t.closest('.screen').querySelectorAll('.wl-input'));
        var nx = all[all.indexOf(t) + 1]; if (nx) nx.focus();
      }
    });
    var row = h('div', { class: 'wl' + (t.value.trim() ? ' filled' : '') }, h('span', { class: 'wl-n', text: num }), t, mirror);
    t.addEventListener('input', function () { row.classList.toggle('filled', !!t.value.trim()); });
    return row;
  }

  /* ---------- the 3/6/9 logic ---------- */
  function cycleOf(d) { return Math.ceil(d / 3); }
  function filled(k) { return !!String(get(k)).trim(); }
  function partDone(d, p) {
    var n = p === 'm' ? 3 : p === 'n' ? 6 : 9;
    for (var i = 1; i <= n; i++) if (!filled('d' + d + '-' + p + i)) return false;
    return true;
  }
  function partCount(d) { var c = 0; PARTS.forEach(function (p) { if (partDone(d, p[0])) c++; }); return c; }
  function dayDone(d) { return partCount(d) === 3; }
  function dayStarted(d) {
    for (var k in state.f) if (k.indexOf('d' + d + '-') === 0 && k !== 'd' + d + '-date' && filled(k)) return true;
    return false;
  }
  function doneCount() { var c = 0; for (var d = 1; d <= DAYS; d++) if (dayDone(d)) c++; return c; }
  /* the sentence to copy on a given day: the latest one written up to this cycle, else the main intention */
  function sentenceFor(c) {
    for (var i = c; i >= 1; i--) if (filled('c' + i + '-sent')) return get('c' + i + '-sent').trim();
    return get('int-main').trim();
  }
  function n2(n) { return pad(n); }

  /* ---------- screens ---------- */
  var screens = [];   // {id, title, el}
  function addScreen(id, title, build) {
    var el = h('section', { class: 'screen', id: 'screen-' + id, 'aria-label': title });
    build(el);
    screens.push({ id: id, title: title, el: el });
  }
  function head(kicker, title, lead, cls) {
    return h('div', { class: 'banner journal' + (cls ? ' ' + cls : '') },
      h('div', { class: 'kicker', text: kicker }), h('h2', { text: title }), lead ? h('p', { class: 'sub', text: lead }) : null);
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
          h('div', { class: 'kicker-en', text: c.kicker }),
          emblem(),
          h('div', { class: 'sub', text: c.sub }),
          h('h1', { text: c.title }),
          h('div', { class: 'line', text: c.line })),
        h('div', { class: 'card' },
          (WHO && WHO.n)
            ? inlineField(c.owner, (function () { var i = lineInput('name', { aria: 'שם בעלת המחברת' }); i.readOnly = true; i.classList.add('locked-name'); return i; })())
            : inlineField(c.owner, lineInput('name', { aria: 'שם בעלת המחברת', placeholder: 'כאן כותבים את השם', onInput: updateMarks })),
          h('p', { class: 'muted', text: (WHO && WHO.n) ? '🔒 המחברת הזאת שייכת לך. השם קבוע ויופיע בכל עמוד מודפס.' : 'השם יופיע בכל עמוד מודפס.' })),
        h('p', { class: 'en-line', text: c.en }),
        h('p', { class: 'motto', text: c.motto }),
        h('div', { class: 'center' }, h('button', { type: 'button', class: 'btn', text: 'מתחילות ←', onclick: function () { go('welcome'); } })));
    });

    // ברוכה הבאה
    addScreen('welcome', 'שיטת 3 / 6 / 9', function (el) {
      var w = B.welcome;
      el.append(head(w.kicker, w.title, w.lead),
        h('div', { class: 'card' },
          h('p', { class: 'quote', text: w.same }),
          h('p', { class: 'lead', text: w.intro }),
          h('div', { class: 'steps' }, w.steps.map(function (s) {
            return h('div', { class: 'step' }, h('div', { class: 'step-n', text: s[0] }), h('div', null, h('h3', { text: s[1] }), h('p', { text: s[2] })));
          })),
          h('p', { class: 'note', text: w.cycle }),
          h('p', { class: 'muted', text: w.how })));
    });

    // משפט הכוונה
    addScreen('intent', 'משפט הכוונה שלי', function (el) {
      var t = B.intent;
      el.append(head(t.kicker, t.title, t.lead),
        h('div', { class: 'card' },
          h('div', { class: 'main-intent' },
            area('int-main', 3, t.main, { placeholder: t.example.replace(/^[^:]+:\s*/, ''), onInput: refreshSentences }),
            h('p', { class: 'muted', text: t.example })),
          t.qs.map(function (q, i) { return area('int-q' + (i + 1), 3, q); })));
    });

    // 30 הימים שלי
    addScreen('map', '30 הימים שלי', function (el) {
      el.append(head('בוקר 3 · צהריים 6 · ערב 9', '30 הימים שלי', 'לוחצים על יום כדי לכתוב בו. כל יום נצבע כשמשלימים את 18 השורות שלו.'),
        h('div', { class: 'cycles', id: 'cycles' }));
    });

    for (var c = 1; c <= CYCLES; c++) (function (c) {
      var a = c * 3 - 2, b = c * 3;
      addScreen('c' + c, 'מחזור ' + n2(c), function (el) { buildCycle(el, c, a, b); });
      for (var d = a; d <= b; d++) (function (d) {
        addScreen('d' + d, 'יום ' + d, function (el) { buildDay(el, d, c); });
      })(d);
      addScreen('sum' + c, 'סיכום מחזור ' + n2(c), function (el) { buildSum(el, c, a, b); });
    })(c);

    // סיכום מסע
    addScreen('end', 'סיכום המסע', function (el) {
      var e = B.end;
      el.append(head(e.kicker, e.title, e.lead, 'deep'),
        h('div', { class: 'card' },
          e.qs.map(function (q, i) { return area('end-q' + (i + 1), 4, q); }),
          h('p', { class: 'quote', text: e.thanks }),
          h('div', { class: 'sign-row' },
            inlineField(e.sign, (function () { var i = lineInput('end-sign', { aria: 'חתימה', placeholder: 'מקלידים כאן את השם' }); i.classList.add('sign'); return i; })()),
            inlineField(e.date, lineInput('end-date', { date: true, aria: 'תאריך' })))),
        h('p', { class: 'motto', text: B.cover.motto }),
        emblem('small'));
    });

    // printed watermark at the top of every section (each section starts a new page)
    if (WHO) {
      screens.forEach(function (sc) { sc.el.insertBefore(h('div', { class: 'print-mark-s', 'aria-hidden': 'true', text: markText() }), sc.el.firstChild); });
    }
    screens.forEach(function (s) { main.appendChild(s.el); });
    buildProgress(); buildMap(); buildToc(); refreshAll();
  }

  function buildCycle(el, c, a, b) {
    var t = B.cycle, o = { c: n2(c), a: a, b: b };
    var dayBtns = h('div', { class: 'cyc-days' });
    for (var d = a; d <= b; d++) (function (d) {
      dayBtns.append(h('button', { type: 'button', class: 'cyc-day', 'data-day': d, onclick: function () { go('d' + d); } },
        h('b', { text: 'יום ' + d }), h('span', { text: '3 / 6 / 9' }), dots(d)));
    })(d);
    function prevSent() { return c > 1 ? sentenceFor(c - 1) : get('int-main').trim(); }
    el.append(head(fill(t.kicker, o), t.title, fill(t.lead, o)),
      h('div', { class: 'band', text: t.band }),
      h('div', { class: 'card' },
        area('c' + c + '-sent', 2, t.sentence, { cls: 'main-intent', placeholder: prevSent() || 'אותו משפט, או ניסוח מדויק יותר', onInput: refreshSentences }),
        h('button', { type: 'button', class: 'btn small ghost copy-prev no-print', 'data-copyprev': c, hidden: !prevSent(), text: c > 1 ? 'להעתיק את המשפט מהמחזור הקודם' : 'להעתיק את משפט הכוונה המרכזי', onclick: function () {
          var ta = el.querySelector('[data-key="c' + c + '-sent"]'); ta.value = prevSent(); ta.dispatchEvent(new Event('input'));
        } }),
        area('c' + c + '-help', 3, t.help)),
      dayBtns);
  }

  function dots(d) {
    return h('span', { class: 'dots', 'data-dots': d }, PARTS.map(function (p) { return h('i', { 'data-part': p[0] }); }));
  }

  function buildDay(el, d, c) {
    var t = B.day;
    var dateIn = lineInput('d' + d + '-date', { date: true, aria: 'תאריך' });
    function touched() {
      if (!get('d' + d + '-date').trim()) { var v = today(); state.f['d' + d + '-date'] = v; dateIn.value = v; save(true); }
      refreshDay(d);
    }
    el.append(head(fill(t.kicker, { d: n2(d), c: n2(c) }), t.title, null),
      h('div', { class: 'day-top' }, inlineField(t.date, dateIn), h('span', { class: 'muted', text: t.same })),
      h('div', { class: 'my-sentence', 'data-sentence': c }));
    t.parts.forEach(function (p) {
      var key = p[0], n = p[1];
      var box = h('div', { class: 'part part-' + key, 'data-part-box': key },
        h('div', { class: 'part-head' }, h('h3', { text: p[2] }), h('span', { text: p[3] }), h('span', { class: 'part-ok', text: '✓' })));
      for (var i = 1; i <= n; i++) box.append(writeLine('d' + d + '-' + key + i, n2(i), p[2] + ', שורה ' + i, touched));
      el.append(box);
    });
    el.append(h('div', { class: 'card step-card' }, area('d' + d + '-step', 2, t.step + ' | ' + t.stepQ, { onInput: touched })),
      h('div', { class: 'done-box', id: 'done-' + d },
        h('span', { class: 'done-l', text: t.done }),
        t.parts.map(function (p) { return h('span', { class: 'chip', 'data-chip': p[0] }, h('i'), p[4]); })));
  }

  function buildSum(el, c, a, b) {
    var t = B.sum, o = { c: n2(c), a: a, b: b };
    var stat = h('div', { class: 'sum-days' });
    for (var d = a; d <= b; d++) (function (d) {
      stat.append(h('button', { type: 'button', class: 'cyc-day small', 'data-day': d, onclick: function () { go('d' + d); } }, h('b', { text: 'יום ' + d }), dots(d)));
    })(d);
    el.append(head(fill(t.kicker, o), t.title, fill(t.lead, o)),
      h('div', { class: 'card' },
        h('div', { class: 'q' }, h('span', { class: 'label', text: t.qs[0] }), stat),
        area('s' + c + '-q1', 2, null, { aria: t.qs[0], placeholder: 'אפשר להוסיף כאן מילים משלך' }),
        t.qs.slice(1).map(function (q, i) { return area('s' + c + '-q' + (i + 2), 3, q); })),
      h('p', { class: 'note center', text: t.note }));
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

  /* ---------- progress, map ---------- */
  function buildProgress() {
    var p = document.getElementById('progress'); p.innerHTML = '';
    for (var d = 1; d <= DAYS; d++) (function (d) {
      p.append(h('button', { type: 'button', 'data-pday': d, class: d % 3 === 0 && d < DAYS ? 'cyc-end' : null, title: 'יום ' + d, 'aria-label': 'יום ' + d, onclick: function () { go('d' + d); } }));
    })(d);
  }
  function buildMap() {
    var box = document.getElementById('cycles'); if (!box) return;
    box.innerHTML = '';
    for (var c = 1; c <= CYCLES; c++) (function (c) {
      var a = c * 3 - 2, row = h('div', { class: 'cyc' },
        h('button', { type: 'button', class: 'cyc-name', onclick: function () { go('c' + c); } }, h('b', { text: 'מחזור ' + n2(c) }), h('span', { text: 'ימים ' + a + '-' + (a + 2) })));
      for (var d = a; d < a + 3; d++) (function (d) {
        row.append(h('button', { type: 'button', class: 'cyc-day', 'data-day': d, onclick: function () { go('d' + d); } }, h('b', { text: 'יום ' + d }), dots(d)));
      })(d);
      row.append(h('button', { type: 'button', class: 'cyc-sum', 'data-sum': c, onclick: function () { go('sum' + c); }, text: 'סיכום' }));
      box.append(row);
    })(c);
    box.append(h('button', { type: 'button', class: 'btn warm end-btn', text: 'סיכום המסע ←', onclick: function () { go('end'); } }));
  }
  function buildToc() {
    var t = document.getElementById('toc'); t.innerHTML = '';
    screens.forEach(function (s) {
      t.append(h('button', { type: 'button', 'data-go': s.id, text: s.title, onclick: function () { closeSheet('menu'); go(s.id); } }));
    });
  }
  function refreshSentences() {
    for (var c = 1; c <= CYCLES; c++) {
      var s = sentenceFor(c), p = c > 1 ? sentenceFor(c - 1) : get('int-main').trim();
      var ta = document.querySelector('[data-key="c' + c + '-sent"]'); if (ta) ta.placeholder = p || 'אותו משפט, או ניסוח מדויק יותר';
      var cb = document.querySelector('[data-copyprev="' + c + '"]'); if (cb) cb.hidden = !p || ta && ta.value.trim() === p;
      document.querySelectorAll('[data-sentence="' + c + '"]').forEach(function (el) {
        el.innerHTML = '';
        if (s) el.append(h('span', { class: 'ms-l', text: 'המשפט שלי:' }), h('span', { class: 'ms-t', text: s }));
        else el.append(h('span', { class: 'ms-l', text: 'עוד לא נבחר משפט כוונה.' }),
          h('button', { type: 'button', class: 'btn small ghost no-print', text: 'לבחירת המשפט', onclick: function () { go('intent'); } }));
      });
    }
  }
  function refreshDay(d) {
    var wasDone = !!state.meta['done' + d];
    PARTS.forEach(function (p) {
      var ok = partDone(d, p[0]);
      document.querySelectorAll('[data-dots="' + d + '"] [data-part="' + p[0] + '"]').forEach(function (i) { i.classList.toggle('on', ok); });
      var chip = document.querySelector('#done-' + d + ' [data-chip="' + p[0] + '"]'); if (chip) chip.classList.toggle('on', ok);
      var bx = document.querySelector('#screen-d' + d + ' [data-part-box="' + p[0] + '"]'); if (bx) bx.classList.toggle('ok', ok);
    });
    var done = dayDone(d), cnt = partCount(d), started = dayStarted(d);
    var box = document.getElementById('done-' + d); if (box) box.classList.toggle('is-done', done);
    document.querySelectorAll('[data-day="' + d + '"]').forEach(function (b) { b.classList.toggle('done', done); b.classList.toggle('part', !done && started); });
    var pb = document.querySelector('[data-pday="' + d + '"]');
    if (pb) { pb.classList.toggle('done', done); pb.classList.toggle('part', !done && started); pb.setAttribute('aria-label', 'יום ' + d + (done ? ', הושלם' : cnt ? ', ' + cnt + ' מתוך 3' : '')); }
    var tb = document.querySelector('#toc [data-go="d' + d + '"]'); if (tb) tb.classList.toggle('done', done);
    if (done !== wasDone) { state.meta['done' + d] = done; save(true); if (done && B) celebrate(d); }
    refreshTop();
  }
  function refreshTop() {
    var c = doneCount();
    document.getElementById('progressText').textContent = c === DAYS ? 'השלמת את כל 30 הימים! ✧' : 'השלמת ' + c + ' מתוך 30 ימים';
  }
  function refreshAll() {
    var quiet = B; B = null;               // no celebrations while drawing the pages
    for (var d = 1; d <= DAYS; d++) refreshDay(d);
    B = quiet;
    refreshSentences(); refreshTop();
  }
  function celebrate(d) {
    if (doneCount() === DAYS) {
      dialog('✧ השלמת את כל 30 הימים!', [h('p', { text: 'חודש של כוונה, בוקר, צהריים וערב. דף סיכום המסע מחכה לך.' })], [
        { label: 'לסיכום המסע', primary: true, fn: function () { go('end'); } }, { label: 'אחר כך' }]);
    } else flashSaved('יום ' + d + ' הושלם ✧ 3 / 6 / 9');
  }

  /* ---------- navigation ---------- */
  var current = null;
  function go(id) { if (location.hash !== '#' + id) location.hash = id; else show(id); }
  function show(id) {
    var idx = screens.findIndex(function (s) { return s.id === id; });
    if (idx < 0) idx = screens.findIndex(function (s) { return s.id === 'map'; });
    current = screens[idx];
    screens.forEach(function (s) { s.el.classList.toggle('active', s === current); });
    document.querySelectorAll('#progress button').forEach(function (b) { b.classList.toggle('here', 'd' + b.dataset.pday === current.id); });
    var prev = screens[idx - 1], next = screens[idx + 1];
    var pb = document.getElementById('prevBtn'), nb = document.getElementById('nextBtn');
    pb.hidden = !prev; nb.hidden = !next;
    if (prev) pb.textContent = '→ ' + prev.title;
    if (next) nb.textContent = next.title + ' ←';
    pb.onclick = function () { if (prev) go(prev.id); };
    nb.onclick = function () { if (next) go(next.id); };
    window.scrollTo(0, 0);
    current.el.querySelectorAll('textarea').forEach(autosize);
    document.title = current.title + ' | ' + PRODUCT.title;
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });
  /* where to open: the first day that isn't finished yet */
  function resumeId() {
    for (var d = 1; d <= DAYS; d++) if (!dayDone(d)) return 'd' + d;
    return 'end';
  }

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
      navigator.share({ files: [file], title: 'גיבוי: ' + PRODUCT.title }).then(afterBackup, function (e) {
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
        h('li', { text: 'בכל יום: בבוקר כותבים את משפט הכוונה 3 פעמים, בצהריים 6 פעמים ובערב 9 פעמים. Enter עובר לשורה הבאה.' }),
        h('li', { text: 'כשכל השורות של בוקר, צהריים או ערב מלאות, הסימון "השלמתי" נדלק לבד. יום שהושלם נצבע בפס למעלה.' }),
        h('li', { text: 'הכפתור "30 ימים" למעלה פותח את כל הימים, המחזורים והסיכומים.' }),
        h('li', { text: 'כדי לעבור למכשיר אחר: "שמירת גיבוי לקובץ" כאן. במכשיר החדש פותחים את הקישור האישי, מקלידים את הקוד, ואז "טעינת גיבוי".' }),
        h('li', { text: 'מומלץ לשמור גיבוי מדי פעם, למשל בסוף כל מחזור. אם מוחקים את נתוני הדפדפן, מה שלא גובה ילך לאיבוד.' })),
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
    show(start || (hasData ? resumeId() : 'cover'));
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
    var codeLen = ticket.cl || 4;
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
  var ge = document.getElementById('gateEmblem'); if (ge) ge.innerHTML = EMBLEM;
  gate();

  var tip = document.getElementById('installTip');
  var tipSeen = false; try { tipSeen = !!localStorage.getItem(TIP_KEY); } catch (e) {}
  if (!isStandalone && (isIOS || isAndroid) && !tipSeen) tip.hidden = false;
  document.getElementById('tipClose').onclick = function () { tip.hidden = true; try { localStorage.setItem(TIP_KEY, '1'); } catch (e) {} };
  document.getElementById('tipHow').onclick = installHelp;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
