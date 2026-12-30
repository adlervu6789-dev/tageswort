// Mục Động từ: tổng quan, học (danh sách + chi tiết theo khối), ôn theo lịch SM-2, luyện tự do, ghi thời gian học.
// Độc lập với Kho từ: dữ liệu riêng ở verb_progress / verb_reviews / verb_time.
(function () {
  'use strict';
  var A = window.TWApp, S = window.TWSrs, C = window.TWVerb, VERBS = window.TW_VERBS || [];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return A.esc(s); };
  var BY_ID = {}; VERBS.forEach(function (v) { BY_ID[v.id] = v; });
  var LEVELS = ['A1', 'A2', 'B1', 'B2'];
  var PAGE = 60, ROUND = 20;

  var st = { prog: {}, reviews: [], time: [], bank: {}, loaded: false, tab: 'dash', shown: PAGE, list: [], cur: null, freeLevel: 1 };
  function db() { return A.db(); }
  function uid() { var s = A.session(); return s && s.user.id; }
  function say(t, ok) { A.say('vb-msg', t, ok); }
  function today() { return S.localDate(0); }

  // ================= Thời gian học (chỉ tính khi đang ở mục Động từ, trang đang mở, có thao tác trong 2 phút) =================
  var T = { lastInput: Date.now(), busy: false };
  function timeKey() { return 'tw_verb_time_' + (uid() || 'x'); }
  function pending() { try { return JSON.parse(localStorage.getItem(timeKey()) || '{}') || {}; } catch (e) { return {}; } }
  function savePending(p) { try { localStorage.setItem(timeKey(), JSON.stringify(p)); } catch (e) {} }
  function activeKind() {
    if (document.visibilityState !== 'visible') return null;
    if (!$('vrv-view').classList.contains('hidden')) return 'on';
    if (!$('verbs-view').classList.contains('hidden') || !$('verb-view').classList.contains('hidden')) return 'hoc';
    return null;
  }
  ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, function () { T.lastInput = Date.now(); }, { passive: true, capture: true });
  });
  setInterval(function () {
    var k = activeKind();
    if (!k || !uid() || A.isOwner() || Date.now() - T.lastInput > 120000) return;
    var p = pending(), key = today() + '|' + k;
    p[key] = (p[key] || 0) + 1;
    savePending(p);
  }, 1000);
  async function flushTime() {
    if (T.busy || !uid() || !db() || A.isOwner()) return;
    var p = pending(), keys = Object.keys(p).filter(function (k) { return p[k] > 0; });
    if (!keys.length) return;
    T.busy = true;
    try {
      for (var i = 0; i < keys.length; i++) {
        var parts = keys[i].split('|'), n = Math.min(3600, p[keys[i]]);
        var r = await db().rpc('add_verb_time', { p_day: parts[0], p_kind: parts[1], p_seconds: n });
        if (r.error) break;
        var now = pending(); now[keys[i]] = Math.max(0, (now[keys[i]] || 0) - n);
        if (!now[keys[i]]) delete now[keys[i]];
        savePending(now);
        var row = st.time.find(function (t) { return t.day === parts[0] && t.kind === parts[1]; });
        if (row) row.seconds += n; else st.time.push({ day: parts[0], kind: parts[1], seconds: n });
      }
    } catch (e) { /* mạng lỗi: giữ lại, lần sau gửi tiếp */ }
    T.busy = false;
  }
  setInterval(flushTime, 30000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushTime(); });
  function secondsFor(filter) {
    var n = 0;
    st.time.forEach(function (t) { if (filter(t.day, t.kind)) n += t.seconds; });
    var p = pending();
    Object.keys(p).forEach(function (k) { var a = k.split('|'); if (filter(a[0], a[1])) n += p[k]; });
    return n;
  }
  function fmtTime(s) {
    s = Math.round(s || 0);
    if (s < 60) return s + 's';
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? h + 'h' + (m ? String(m).padStart(2, '0') : '') : m + ' phút';
  }

  // ================= Tải dữ liệu =================
  async function load() {
    var since = new Date(); since.setDate(since.getDate() - 30);
    var res = await Promise.all([
      db().from('verb_progress').select('*'),
      db().from('verb_reviews').select('verb_id, mode, question_type, tense, person, correct, error_code, answer, expected, reviewed_at')
        .gte('reviewed_at', since.toISOString()).order('reviewed_at', { ascending: false }).limit(5000),
      db().from('verb_time').select('day, kind, seconds'),
      db().from('words').select('word, status')
    ]);
    res.forEach(function (r) { if (r.error) throw r.error; });
    st.prog = {}; res[0].data.forEach(function (p) { st.prog[p.verb_id] = p; });
    st.reviews = res[1].data;
    st.time = res[2].data;
    // Kho từ: 'kho' = đã đặt câu (đang học/đã thuộc), 'cho' = còn ở túi hạt giống. Ghi cả khoá đã bỏ giới từ/tân ngữ.
    st.bank = {};
    res[3].data.forEach(function (w) {
      var val = w.status === 'moi' ? 'cho' : 'kho';
      bankKeys(w.word).forEach(function (k) { if (k && st.bank[k] !== 'kho') st.bank[k] = val; });
    });
    st.loaded = true;
  }

  // "warten auf + Akk", "sich kümmern um (A)", "jdm etw. geben" → cũng khớp với "warten", "kümmern", "geben".
  var STOP = { auf: 1, an: 1, 'für': 1, mit: 1, 'über': 1, um: 1, von: 1, zu: 1, nach: 1, bei: 1, aus: 1, in: 1, vor: 1, gegen: 1, unter: 1, durch: 1,
    jdn: 1, jdm: 1, jds: 1, etw: 1, akk: 1, dat: 1, a: 1, d: 1, sich: 1, mich: 1, dich: 1, mir: 1, dir: 1 };
  function bankKeys(word) {
    var k = window.TWPrompts.wordKey(word);
    var core = k.replace(/\(.*?\)/g, ' ').replace(/\+.*$/, ' ').replace(/[.;:]/g, ' ').trim();
    var toks = core.split(/\s+/).filter(function (t) { return t && !STOP[t]; });
    return [k, core, toks.join(' ')];
  }
  function bankState(v) {
    var I = C.info(v), WK = window.TWPrompts.wordKey;
    var keys = [WK((I.inf.refl ? 'sich ' : '') + I.inf.verb), WK(I.inf.plain), WK(I.inf.verb)];
    var r = null;
    keys.forEach(function (k) { if (st.bank[k] === 'kho') r = 'kho'; else if (st.bank[k] === 'cho' && !r) r = 'cho'; });
    return r;
  }
  var BANK_TAG = { kho: '<span class="tag c-blue">Kho từ</span>', cho: '<span class="tag c-slate">Chờ gieo</span>' };
  var BANK_NOTE = {
    kho: 'Động từ này đã có trong Kho từ.',
    cho: 'Động từ này đang ở túi hạt giống (chưa đặt câu). Học trong phiên và đặt câu để đưa vào Kho từ.'
  };

  function statusOf(v) {
    var p = st.prog[v.id];
    if (!p) return 'moi';
    return p.status;
  }
  function isDue(v) { var p = st.prog[v.id]; return !!(p && p.due_date && p.due_date <= today()); }
  function dueList() { return VERBS.filter(isDue); }

  // ================= Mở mục, chuyển tab =================
  async function open(tab) {
    A.show('verbs-view');
    say('');
    setTab(tab || st.tab);
    try {
      await load();
      flushTime();
      setTab(tab || st.tab);
    } catch (e) { say(A.err(e)); }
  }
  function setTab(t) {
    st.tab = t;
    document.querySelectorAll('[data-vtab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-vtab') === t); });
    ['dash', 'learn', 'review'].forEach(function (k) { $('vtab-' + k).hidden = k !== t; });
    if (t === 'dash') renderDash();
    if (t === 'learn') renderList();
    if (t === 'review') renderReviewTab();
  }
  document.querySelector('.vb-tabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-vtab]'); if (b) setTab(b.getAttribute('data-vtab'));
  });
  $('vb-back').onclick = function () { flushTime(); A.home(); };
  $('open-verbs').onclick = function () { open('learn'); };

  // ================= Tổng quan =================
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function bar(p, cls) { return '<div class="vbar"><div class="' + (cls || '') + '" style="width:' + Math.max(0, Math.min(100, p)) + '%"></div></div>'; }
  function renderDash() {
    if (!st.loaded) { $('vtab-dash').innerHTML = '<p class="muted">Đang tải…</p>'; return; }
    var learned = VERBS.filter(function (v) { return st.prog[v.id]; });
    var mastered = learned.filter(function (v) { return st.prog[v.id].status === 'da_thuoc'; }).length;
    var due = dueList().length;
    var t = today(), d7 = S.localDate(-6);
    var tHoc = secondsFor(function (d, k) { return d === t && k === 'hoc'; });
    var tOn = secondsFor(function (d, k) { return d === t && k === 'on'; });
    var t7 = secondsFor(function (d) { return d >= d7; });
    var tAll = secondsFor(function () { return true; });

    var since7 = new Date(); since7.setDate(since7.getDate() - 7);
    var r7 = st.reviews.filter(function (r) { return new Date(r.reviewed_at) >= since7; });
    var ok7 = r7.filter(function (r) { return r.correct; }).length;
    var ngoi = r7.filter(function (r) { return r.tense === 'praesens'; }), thi = r7.filter(function (r) { return r.tense && r.tense !== 'praesens'; });
    var okN = ngoi.filter(function (r) { return r.correct; }).length, okT = thi.filter(function (r) { return r.correct; }).length;

    var h = '<div class="stats three">' +
      '<div class="stat"><b>' + learned.length + '</b><span>đã học / ' + VERBS.length + '</span></div>' +
      '<div class="stat"><b>' + due + '</b><span>cần ôn hôm nay</span></div>' +
      '<div class="stat"><b>' + mastered + '</b><span>đã thuộc</span></div></div>';
    h += '<div class="vrow">' + (due ? '<button class="btn" data-go="due">' + window.TWIcon('play') + 'Ôn ' + Math.min(due, ROUND) + ' động từ đến hạn</button>' : '') +
      '<button class="btn' + (due ? ' sec' : '') + '" data-go="learn">' + window.TWIcon('book-open') + 'Học động từ</button></div>';

    h += '<div class="vbox"><div class="vbox-h">Thời gian học phần Động từ</div>' +
      '<div class="vgrid4"><div><b>' + fmtTime(tHoc) + '</b><span>học hôm nay</span></div><div><b>' + fmtTime(tOn) + '</b><span>ôn hôm nay</span></div>' +
      '<div><b>' + fmtTime(t7) + '</b><span>7 ngày</span></div><div><b>' + fmtTime(tAll) + '</b><span>tổng</span></div></div>' +
      '<p class="muted vnote">Chỉ tính khi đang mở mục Động từ và có thao tác (dừng sau 2 phút không chạm).</p></div>';

    h += '<div class="vbox"><div class="vbox-h">Hai mục tiêu · 7 ngày qua</div>' +
      (r7.length ? '<div class="vgoal"><span>Chia đúng ngôi <small>(Präsens)</small></span><b>' + pct(okN, ngoi.length) + '%</b></div>' + bar(pct(okN, ngoi.length), 'g') +
        '<p class="muted vnote">' + okN + '/' + ngoi.length + ' câu đúng</p>' +
        '<div class="vgoal"><span>Dùng đúng thì <small>(Präteritum, Perfekt)</small></span><b>' + pct(okT, thi.length) + '%</b></div>' + bar(pct(okT, thi.length), 'g') +
        '<p class="muted vnote">' + okT + '/' + thi.length + ' câu đúng · tổng ' + ok7 + '/' + r7.length + ' (' + pct(ok7, r7.length) + '%)</p>'
        : '<p class="muted">Chưa có lượt ôn nào trong 7 ngày.</p>') + '</div>';

    h += '<div class="vbox"><div class="vbox-h">Tiến độ theo trình độ</div>' + LEVELS.map(function (lv) {
      var all = VERBS.filter(function (v) { return v.lv === lv; }), n = all.filter(function (v) { return st.prog[v.id]; }).length;
      return '<div class="vgoal"><span>' + lv + '</span><span class="muted">' + n + '/' + all.length + '</span></div>' + bar(pct(n, all.length));
    }).join('') + '</div>';

    // Lỗi 30 ngày
    var wrong = st.reviews.filter(function (r) { return !r.correct && r.error_code; });
    var byCode = {}; wrong.forEach(function (r) { byCode[r.error_code] = (byCode[r.error_code] || 0) + 1; });
    var codes = Object.keys(byCode).sort(function (a, b) { return byCode[b] - byCode[a]; });
    h += '<div class="vbox"><div class="vbox-h">Lỗi hay gặp · 30 ngày</div>' + (codes.length
      ? '<table class="etable"><tr><th>Loại lỗi</th><th class="n">Số lần</th></tr>' + codes.map(function (c) {
          return '<tr><td>' + esc(C.ERRORS[c] || c) + '</td><td class="n">' + byCode[c] + '</td></tr>';
        }).join('') + '</table>'
      : '<p class="muted">Chưa có lỗi nào được ghi.</p>');
    // Theo ngôi
    var per = C.PERSONS.map(function (p, i) {
      var all = st.reviews.filter(function (r) { return r.person === i; }), bad = all.filter(function (r) { return !r.correct; }).length;
      return { p: p, n: all.length, bad: bad };
    }).filter(function (x) { return x.n; });
    if (per.length) h += '<div class="muted vnote" style="margin-top:10px">Tỉ lệ sai theo ngôi:</div>' + per.map(function (x) {
      return '<div class="vgoal"><span>' + esc(x.p) + '</span><span class="muted">' + x.bad + '/' + x.n + ' sai</span></div>' + bar(pct(x.bad, x.n), 'r');
    }).join('');
    h += '</div>';

    // Hay sai nhất
    var weak = learned.filter(function (v) { return st.prog[v.id].wrong_count > 0; })
      .sort(function (a, b) { return st.prog[b.id].wrong_count - st.prog[a.id].wrong_count; }).slice(0, 8);
    if (weak.length) h += '<div class="vbox"><div class="vbox-h">Động từ hay sai</div>' + weak.map(function (v) {
      var p = st.prog[v.id];
      return '<button type="button" class="vitem" data-verb="' + v.id + '"><b>' + esc(v.v) + '</b><span class="muted">' + esc(v.m) + '</span>' +
        '<span class="tag st">' + p.wrong_count + ' sai · ' + p.correct_count + ' đúng</span></button>';
    }).join('') + '</div>';
    $('vtab-dash').innerHTML = h;
  }
  $('vtab-dash').addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]');
    if (g) { if (g.getAttribute('data-go') === 'due') return startReview('lich'); return setTab('learn'); }
    var vb = e.target.closest('[data-verb]'); if (vb) openVerb(vb.getAttribute('data-verb'), [vb.getAttribute('data-verb')]);
  });

  // ================= Học: danh sách =================
  $('vb-group').innerHTML = '<option value="">Mọi loại động từ</option>' + Object.keys(C.GROUPS).map(function (k) {
    return '<option value="' + k + '">' + esc(C.GROUPS[k]) + '</option>';
  }).join('');
  function prefsLoad() {
    try { var f = JSON.parse(localStorage.getItem('tw_verb_filter') || '{}'); ['level', 'group', 'status'].forEach(function (k) { if (f[k] != null) $('vb-' + k).value = f[k]; }); } catch (e) {}
  }
  function prefsSave() {
    try { localStorage.setItem('tw_verb_filter', JSON.stringify({ level: $('vb-level').value, group: $('vb-group').value, status: $('vb-status').value })); } catch (e) {}
  }
  prefsLoad();
  function filtered(noSearch) {
    var q = noSearch ? '' : C.fold($('vb-q').value.trim()), lv = $('vb-level').value, g = $('vb-group').value, s = $('vb-status').value;
    return VERBS.filter(function (v) {
      if (lv && v.lv !== lv) return false;
      if (g && v.g.indexOf(g) < 0) return false;
      if (s === 'den_han' && !isDue(v)) return false;
      if (s === 'yeu' && !(st.prog[v.id] && st.prog[v.id].wrong_count > 0)) return false;
      if (s && s !== 'den_han' && s !== 'yeu' && statusOf(v) !== s) return false;
      if (q && C.fold(v.v + ' ' + v.m + ' ' + v.p.join(' ') + ' ' + v.pt + ' ' + v.pf).replace(/\|/g, '').indexOf(q.replace(/\|/g, '')) < 0) return false;
      return true;
    });
  }
  function scopeText() {
    var parts = [$('vb-level').value || 'A1–B2', $('vb-group').value ? C.GROUPS[$('vb-group').value] : 'mọi loại'];
    var s = $('vb-status'); if (s.value) parts.push(s.options[s.selectedIndex].text.toLowerCase());
    return parts.join(' · ');
  }
  var ST_LABEL = { moi: '', dang_hoc: '<span class="tag st mid">đang học</span>', da_thuoc: '<span class="tag st ok">đã thuộc</span>' };
  function renderList() {
    st.list = filtered();
    var shown = st.list.slice(0, st.shown);
    $('vb-count').textContent = st.list.length + ' động từ' + (st.list.length > shown.length ? ' · đang hiện ' + shown.length : '');
    $('vb-list').innerHTML = shown.length ? shown.map(function (v) {
      return '<button type="button" class="vitem" data-verb="' + v.id + '">' + window.TWUi.tag(v.lv) + '<b>' + esc(v.v) + '</b>' +
        '<span class="muted">' + esc(v.m) + '</span>' + ST_LABEL[statusOf(v)] + (BANK_TAG[bankState(v)] || '') + (isDue(v) ? '<span class="tag st due">ôn</span>' : '') + '</button>';
    }).join('') : '<p class="muted">Không có động từ nào khớp bộ lọc.</p>';
    $('vb-more').hidden = st.list.length <= st.shown;
  }
  ['vb-level', 'vb-group', 'vb-status'].forEach(function (id) { $(id).addEventListener('change', function () { st.shown = PAGE; prefsSave(); renderList(); }); });
  $('vb-q').addEventListener('input', function () { st.shown = PAGE; renderList(); });
  $('vb-more').onclick = function () { st.shown += PAGE; renderList(); };
  $('vb-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-verb]'); if (b) openVerb(b.getAttribute('data-verb'), st.list.map(function (v) { return v.id; }));
  });

  // ================= Học: chi tiết 1 động từ, chia theo khối =================
  var nav = { ids: [], i: 0, from: 'learn' };
  function openVerb(id, ids) {
    Q = null;
    nav.ids = ids && ids.length ? ids : [id];
    nav.i = Math.max(0, nav.ids.indexOf(id));
    nav.from = st.tab;
    A.show('verb-view');
    backLabel();
    renderVerb();
  }
  function backLabel() {
    $('vd-back').innerHTML = window.TWIcon('chevron-left') + (nav.from === 'search' ? 'Kết quả tra cứu' : nav.from === 'vrv' ? 'Quay lại câu đang ôn' : nav.from === 'realm' ? A.backName() : 'Danh sách');
  }
  // Động từ chưa đưa vào lịch ôn, theo thứ tự A1 → B2.
  function unlearned(prog) {
    var out = [];
    LEVELS.forEach(function (lv) { VERBS.forEach(function (v) { if (v.lv === lv && !prog[v.id]) out.push(v); }); });
    return out;
  }
  // Mở thẳng từ Jötunheim: động từ kế tiếp chưa học; ‹ › đi qua các động từ chưa học khác.
  async function learnNext() {
    A.say('realm-msg', '');
    try { await load(); } catch (e) { return A.say('realm-msg', A.err(e)); }
    var ids = unlearned(st.prog).map(function (v) { return v.id; });
    if (!ids.length) return open('review');
    openVerb(ids[0], ids);
    nav.from = 'realm'; backLabel();
  }
  async function reviewDue() {
    A.say('realm-msg', '');
    try { await load(); } catch (e) { return A.say('realm-msg', A.err(e)); }
    startReview('lich');
  }
  // Mở chi tiết động từ từ ô tra cứu (ở bất kỳ màn hình nào); ‹ › đi qua các động từ trong kết quả.
  async function showFromSearch(id, ids) {
    Q = null;
    nav.ids = ids && ids.length ? ids : [id];
    nav.i = Math.max(0, nav.ids.indexOf(id));
    nav.from = 'search';
    A.show('verb-view');
    backLabel();
    A.say('vd-msg', '');
    if (!st.loaded) {
      $('vd-body').innerHTML = '<p class="muted">Đang tải…</p>';
      try { await load(); } catch (e) { $('vd-body').innerHTML = ''; return A.say('vd-msg', A.err(e)); }
    }
    renderVerb();
  }
  function personCells(list, opts) {
    return '<div class="cgrid">' + C.PERSONS.map(function (p, i) {
      var f = list[i] || '', hl = opts && opts.hl && opts.hl(i);
      var body = opts && opts.fmt ? opts.fmt(f, i) : esc(f);
      var speak = (p === 'er/sie/es' ? 'er' : p === 'sie/Sie' ? 'sie' : p) + ' ' + String(f).replace(/\.\.\./g, '');
      return '<button type="button" class="cell' + (hl ? ' hl' : '') + '" data-say="' + esc(speak) + '"><span class="pr">' + esc(p) + '</span><span class="fm">' + body + '</span></button>';
    }).join('') + '</div>';
  }
  function renderVerb() {
    var v = BY_ID[nav.ids[nav.i]], I = C.info(v), p = st.prog[v.id];
    st.cur = v;
    $('vd-prev').disabled = nav.i <= 0; $('vd-next').disabled = nav.i >= nav.ids.length - 1;
    A.say('vd-msg', '');
    var auxName = { haben: 'đi với <b class="aux-h">haben</b>', sein: 'đi với <b class="aux-s">sein</b>', ca_hai: 'đi với <b class="aux-h">haben</b> hoặc <b class="aux-s">sein</b> (tuỳ nghĩa)' }[I.aux] || '';
    var hasIrr = [0, 1, 2, 3, 4, 5].some(function (i) { return C.irregular(v, i); });
    var h = '<div class="vhead">' +
      '<div class="vchips">' + window.TWUi.tag(v.lv) + v.g.map(function (g) { return window.TWUi.tag(C.GROUPS[g], g); }).join('') + '</div>' +
      '<div class="vinf">' + esc((I.inf.refl ? 'sich ' : '') + I.inf.verb) + ' <button type="button" class="icon-btn" data-say="' + esc(I.inf.plain) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button></div>' +
      (I.inf.extra || I.note ? '<div class="vextra">' + esc([I.inf.extra, I.note].filter(Boolean).join(' · ')) + '</div>' : '') +
      '<div class="vmean">' + esc(v.m) + '</div></div>';
    if (v.r) h += '<div class="vblock note"><div class="vb-h">Quy tắc · giới từ · Kasus</div><div>' + esc(v.r).replace(/\s\|\s/g, '<br>') + '</div></div>';
    h += '<div class="vblock pres"><div class="vb-h">Präsens <span>hiện tại</span></div>' +
      personCells(v.p, { hl: function (i) { return C.irregular(v, i); } }) +
      (hasIrr ? '<div class="vb-f"><span class="dot"></span> ngôi đổi nguyên âm / bất quy tắc, cần nhớ riêng</div>' : '') + '</div>';
    h += '<div class="vblock praet"><div class="vb-h">Präteritum <span>quá khứ · văn viết, kể chuyện</span></div>' +
      personCells(I.praet.map(function (a) { return a.join(' / '); })) +
      '<div class="vb-f">Dạng gốc: <b>' + esc(v.pt) + '</b> (ich và er giống nhau). Các ngôi còn lại thêm đuôi: ' + esc(C.praetNote(v)) + '.</div></div>';
    h += '<div class="vblock perf"><div class="vb-h">Perfekt <span>quá khứ · văn nói, hằng ngày</span></div>' +
      personCells(I.perf.map(function (a) { return a.join(' / '); }), {
        fmt: function (f) {
          return esc(f).replace(/(^|\/ )(habe|hast|hat|haben|habt)\b/g, '$1<b class="aux-h">$2</b>').replace(/(^|\/ )(bin|bist|ist|sind|seid)\b/g, '$1<b class="aux-s">$2</b>');
        }
      }) +
      '<div class="vb-f">' + auxName + ' · Partizip II: <b>' + esc(I.pii) + '</b>' + (/\//.test(v.pf) && /\.\.\./.test(v.pf) ? '<br>Gốc: ' + esc(v.pf) : '') + '</div></div>';
    if (v.ex) h += '<div class="vblock ex"><div class="vb-h">Ví dụ</div>' + v.ex.split(' / ').map(function (e) {
      return '<div class="vex">' + esc(e) + ' <button type="button" class="icon-btn" data-say="' + esc(e) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button></div>';
    }).join('') + (v.src ? '<div class="vb-f">Nguồn: ' + esc(v.src) + '</div>' : '') + '</div>';

    // Hành động: lịch ôn của phần Động từ + (tuỳ chọn) đưa vào Kho từ
    h += '<div class="vblock act">';
    if (!p) h += '<button class="btn" id="vd-learned" type="button">' + window.TWIcon('check') + 'Đã học xong, đưa vào lịch ôn</button>' +
      '<p class="muted vnote">Ngày mai bắt đầu ôn: trắc nghiệm trước, rồi gõ, rồi chia mọi ngôi và điền câu.</p>';
    else h += '<div class="vstatus">' + (p.status === 'da_thuoc' ? '<span class="tag green">Đã thuộc</span>' : '<span class="tag gold">Đang học</span>') + ' ôn lại ' + esc(p.due_date || '') +
      ' · <span class="ok">' + p.correct_count + ' đúng</span> · <span class="bad">' + p.wrong_count + ' sai</span></div>' +
      '<button type="button" class="link" id="vd-unlearn">Bỏ khỏi lịch ôn</button>';
    var inBank = bankState(v);
    h += inBank ? '<p class="muted vnote">' + BANK_TAG[inBank] + ' ' + esc(BANK_NOTE[inBank]) + '</p>'
      : '<div class="add-prep" data-add-box><div class="muted" style="font-size:.85rem">Muốn đặt câu riêng và theo dõi trong Kho từ? (không bắt buộc)</div>' +
        '<button type="button" class="btn sm" data-add-prep="' + esc((I.inf.refl ? 'sich ' : '') + I.inf.verb) + '">' + window.TWIcon('plus') + 'Đưa vào Kho từ (danh sách chuẩn bị)</button></div>';
    h += '</div>';
    h += footRow();

    // Lịch sử gần đây
    var hist = st.reviews.filter(function (r) { return r.verb_id === v.id; }).slice(0, 8);
    if (hist.length) h += '<div class="vblock"><div class="vb-h">Lần trả lời gần đây</div><ul class="sum-list">' + hist.map(function (r) {
      return '<li>' + (r.correct ? window.TWIcon('circle-check', 'ok') : window.TWIcon('circle-x', 'bad')) + ' ' + esc(C.KINDS[r.question_type] || r.question_type) +
        (r.person != null ? ' · ' + esc(C.PERSONS[r.person]) : '') +
        (!r.correct ? ' · gõ <s>' + esc(r.answer || '–') + '</s> → <b>' + esc(r.expected || '') + '</b>' + (r.error_code ? ' <span class="muted">(' + esc(C.ERRORS[r.error_code]) + ')</span>' : '') : '') + '</li>';
    }).join('') + '</ul></div>';
    $('vd-body').innerHTML = h;
    window.scrollTo(0, 0);
  }
  // Hàng dưới cùng: Học nhanh (trái) + động từ trước/sau (phải), để khỏi phải cuộn lên đầu trang.
  function footRow() {
    var n = nav.ids.length;
    return '<div class="vd-foot"><button type="button" class="vd-quick" id="vd-quick">' + window.TWIcon('zap') + '<span>Học nhanh</span></button>' +
      '<div class="vd-seg" role="group" aria-label="Chuyển động từ">' +
      '<button type="button" data-vnav="-1" aria-label="Động từ trước"' + (nav.i <= 0 ? ' disabled' : '') + '>' + window.TWIcon('chevron-left') + '</button>' +
      (n > 1 ? '<span class="vd-pos" aria-live="polite">' + (nav.i + 1) + '/' + n + '</span>' : '<span class="vd-sep"></span>') +
      '<button type="button" data-vnav="1" aria-label="Động từ sau"' + (nav.i >= n - 1 ? ' disabled' : '') + '>' + window.TWIcon('chevron-right') + '</button></div></div>';
  }
  function go(step) {
    var n = nav.i + step;
    if (n < 0 || n >= nav.ids.length) return;
    Q = null; nav.i = n; renderVerb();
  }
  $('vd-prev').onclick = function () { go(-1); };
  $('vd-next').onclick = function () { go(1); };
  $('vd-back').onclick = function () {
    Q = null;
    if (nav.from === 'realm') { flushTime(); return A.home(); }
    if (nav.from === 'search' && window.TWSearch && window.TWSearch.back()) return;
    if (nav.from === 'vrv' && R) return A.show('vrv-view'); // quay lại đúng câu đang làm
    A.show('verbs-view'); setTab(nav.from === 'vrv' ? 'review' : nav.from || 'learn');
  };
  $('vd-body').addEventListener('click', async function (e) {
    var sp = e.target.closest('[data-say]');
    if (sp) return window.twSpeak(sp.getAttribute('data-say'), true);
    var nv = e.target.closest('[data-vnav]');
    if (nv) return go(+nv.getAttribute('data-vnav'));
    if (e.target.closest('#vd-quick')) return startQuick();
    if (e.target.closest('#qz-quit') || e.target.closest('#qz-table')) { Q = null; return renderVerb(); }
    if (Q) return quickClick(e);
    var v = st.cur;
    if (e.target.closest('#vd-learned')) return addToPlan(v, e.target.closest('#vd-learned'), renderVerb);
    if (e.target.id === 'vd-unlearn') {
      if (!window.confirm('Bỏ "' + v.v + '" khỏi lịch ôn? Lịch sử trả lời vẫn được giữ.')) return;
      var d = await db().from('verb_progress').delete().eq('verb_id', v.id);
      if (d.error) return A.say('vd-msg', A.err(d.error));
      delete st.prog[v.id];
      renderVerb();
    }
  });

  // Đưa động từ vào lịch ôn (từ bảng chia hoặc màn kết quả Học nhanh).
  async function addToPlan(v, btn, done) {
    btn.disabled = true;
    var row = { verb_id: v.id, due_date: S.localDate(1), status: 'dang_hoc' };
    var r = await db().from('verb_progress').upsert(row, { onConflict: 'user_id,verb_id' }).select().maybeSingle();
    if (r.error) { btn.disabled = false; return A.say('vd-msg', A.err(r.error)); }
    st.prog[v.id] = r.data || Object.assign({ correct_count: 0, wrong_count: 0, interval_days: 0, ease: 2.5, reps: 0, lapses: 0 }, row);
    done();
    A.say('vd-msg', 'Đã đưa "' + v.v + '" vào lịch ôn, bắt đầu từ ngày mai.', true);
  }

  // ================= Học nhanh: bài tập ngắn chia ngôi + thì cho 1 động từ =================
  // Chỉ để ghi nhớ nhanh: không lưu vào lịch ôn. Sai thì hỏi lại 1 lần ở cuối.
  var Q = null;
  function quickQueue(v) {
    var I = C.info(v), plan = ['ngoi_tn', 'ngoi_tn', 'ngoi_go', 'ngoi_go'];
    if (I.praet[0].length) plan.push('thi_praet', 'thi_praet');
    if (I.perf[0].length && !/\.\.\./.test(v.pf)) {
      if (I.aux === 'haben' || I.aux === 'sein') plan.push('thi_tro');
      plan.push('thi_perfekt', 'thi_perfekt');
    }
    var used = {}, out = [];
    plan.forEach(function (t) {
      var q, k, tries = 0;
      do { q = C.build(v, t, 3); k = q.tense + q.person; tries++; } while (used[k] && tries < 10);
      used[k] = 1; out.push({ q: q });
    });
    return out;
  }
  function startQuick() {
    var v = st.cur;
    Q = { v: v, queue: quickQueue(v), i: 0, log: [], answered: false };
    renderQuick();
  }
  function quickHead() {
    var v = Q.v, I = C.info(v);
    return '<div class="qz-top"><div><span class="qz-inf">' + esc((I.inf.refl ? 'sich ' : '') + I.inf.verb) + '</span> <span class="muted">' + esc(v.m) + '</span></div>' +
      '<button type="button" class="link" id="qz-quit">' + window.TWIcon('x') + 'Thoát</button></div>';
  }
  function renderQuick() {
    var it = Q.queue[Q.i], v = Q.v, q = it.q, I = C.info(v), pr = C.PERSONS[q.person];
    Q.answered = false;
    var tn = { praesens: 'Präsens · hiện tại', praeteritum: 'Präteritum · quá khứ viết', perfekt: 'Perfekt · quá khứ nói' }[q.tense];
    var tip = C.tips(v, q);
    var body;
    if (q.type === 'ngoi_tn' || q.type === 'thi_tro') {
      body = '<div class="opts' + (q.type === 'thi_tro' ? ' two' : '') + '">' + q.options.map(function (o, i) {
        return '<button type="button" class="opt" data-qopt="' + esc(o) + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>';
      }).join('') + '</div>';
    } else {
      body = '<input id="qz-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nói to, rồi gõ…">' +
        '<div class="choice" style="margin-top:8px"><button type="button" class="btn" id="qz-check">Kiểm tra</button>' +
        '<button type="button" class="btn ghost" id="qz-dunno">Không nhớ</button></div>';
    }
    $('vd-body').innerHTML = quickHead() +
      '<div class="qz-prog"><span>Câu ' + (Q.i + 1) + '/' + Q.queue.length + (it.retry ? ' · làm lại' : '') + '</span><div class="vbar"><div style="width:' + (Q.i / Q.queue.length * 100) + '%"></div></div></div>' +
      '<div class="vblock qz-card"><div class="qz-tense">' + esc(tn) + (q.type === 'thi_tro' ? ' · haben hay sein?' : '') + '</div>' +
      '<div class="qz-q">' + esc(pr) + ' <span class="gap">?</span>' + (q.type === 'thi_tro' ? ' ' + esc(q.rest) : '') + '</div>' +
      (tip.length ? '<div class="qz-tip">' + esc(tip.join(' · ')) + '</div>' : '') +
      '<div class="qz-ans">' + body + '</div><div id="qz-fb" class="rv-feedback" hidden></div>' +
      '<button type="button" class="btn" id="qz-next" hidden>' + (Q.i + 1 >= Q.queue.length ? 'Xem kết quả' : 'Câu tiếp') + window.TWIcon('chevron-right') + '</button></div>';
    var inp = $('qz-input'); if (inp) inp.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function quickClick(e) {
    var b = e.target.closest('[data-qopt]');
    if (b && !Q.answered) return quickJudge(b.getAttribute('data-qopt'), b);
    if (e.target.closest('#qz-check') && !Q.answered) { var val = ($('qz-input').value || '').trim(); if (val) quickJudge(val); return; }
    if (e.target.closest('#qz-dunno') && !Q.answered) return quickJudge('');
    if (e.target.closest('#qz-next')) return quickNext();
    if (e.target.closest('#qz-plan')) return addToPlan(Q.v, e.target.closest('#qz-plan'), quickSummary);
  }
  function quickJudge(given, btn) {
    Q.answered = true;
    var it = Q.queue[Q.i], v = Q.v, q = it.q, I = C.info(v), i = q.person, pr = C.PERSONS[i];
    var res = C.check(v, q, given);
    document.querySelectorAll('#vd-body .opt').forEach(function (o) {
      o.disabled = true;
      if (o.getAttribute('data-qopt') === q.answer) o.classList.add('right');
      else if (o === btn) o.classList.add('wrong');
    });
    if ($('qz-input')) $('qz-input').disabled = true;
    var expected = q.type === 'thi_tro' ? q.answer + ' ' + q.rest : q.answer;
    Q.log.push({ q: q, ok: res.ok, code: res.code, given: given, expected: pr + ' ' + expected, retry: it.retry });
    if (!res.ok && !it.retry) Q.queue.push({ q: C.again(v, q), retry: true });
    var fb = $('qz-fb');
    fb.innerHTML = '<b>' + (res.ok ? '<span class="ok">' + window.TWIcon('circle-check') + ' Đúng</span>' : '<span class="bad">' + window.TWIcon('circle-x') + ' Chưa đúng</span>') + '</b>' +
      (!res.ok ? '<br>Đáp án: <b>' + esc(pr + ' ' + expected) + '</b>' + (res.code ? '<br><span class="up">Lỗi: ' + esc(C.ERRORS[res.code]) + '</span>' : '') : '') +
      '<div class="tense3"><div><span>Präsens</span>' + esc(pr + ' ' + I.praes[i][0]) + '</div>' +
      '<div><span>Präteritum</span>' + esc(pr + ' ' + (I.praet[i][0] || '–')) + '</div>' +
      '<div><span>Perfekt</span>' + esc(pr + ' ' + (I.perf[i][0] || v.pf)) + '</div></div>' +
      (!res.ok && !it.retry ? '<span class="muted">Câu này sẽ được hỏi lại ở cuối.</span>' : '');
    fb.className = 'rv-feedback ' + (res.ok ? 'ok' : 'bad');
    fb.hidden = false;
    window.TWUi.haptic(res.ok ? 'ok' : 'bad');
    window.twSpeak((pr.split('/')[0] + ' ' + expected).replace(/\.\.\./g, ''));
    $('qz-next').hidden = false;
    $('qz-next').focus({ preventScroll: true });
    $('qz-next').scrollIntoView({ behavior: window.TWUi.reduceMotion ? 'auto' : 'smooth', block: 'nearest' }); // không để nút nằm dưới thanh tab
  }
  function quickNext() {
    if (!Q || !Q.answered) return;
    Q.i += 1;
    if (Q.i >= Q.queue.length) return quickSummary();
    renderQuick();
  }
  function quickSummary() {
    var v = Q.v, I = C.info(v), first = Q.log.filter(function (l) { return !l.retry; });
    var ok = first.filter(function (l) { return l.ok; }).length, wrong = first.filter(function (l) { return !l.ok; });
    var name = (I.inf.refl ? 'sich ' : '') + I.inf.verb, inBank = bankState(v);
    var h = quickHead() + '<div class="vblock qz-card"><div class="qz-score"><b>' + ok + '/' + first.length + '</b> đúng ngay lần đầu</div>' +
      (wrong.length ? '<div class="vb-h" style="margin-top:12px">Cần nhớ lại</div><ul class="sum-list">' + wrong.map(function (l) {
        return '<li>' + window.TWIcon('circle-x', 'bad') + ' ' + (l.given ? '<s>' + esc(l.given) + '</s> → ' : '') + '<b>' + esc(l.expected) + '</b>' +
          (l.code ? ' <span class="muted">(' + esc(C.ERRORS[l.code]) + ')</span>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="ok" style="margin:8px 0 0">' + window.TWIcon('circle-check') + ' Không sai câu nào.</p>') +
      '</div><div class="vblock act">' +
      (st.prog[v.id] ? '<p class="muted vnote">' + window.TWIcon('circle-check', 'ok') + ' Động từ này đang có trong lịch ôn.</p>'
        : '<button type="button" class="btn" id="qz-plan">' + window.TWIcon('check') + 'Đưa vào lịch ôn</button>') +
      '<p class="muted vnote">Học nhanh là để thử trí nhớ: kết quả này không tính vào Tổng quan.</p>' +
      (inBank ? '<p class="muted vnote">' + BANK_TAG[inBank] + ' ' + esc(BANK_NOTE[inBank]) + '</p>'
        : '<div class="add-prep" data-add-box><div class="muted" style="font-size:.85rem">Đưa vào danh sách chuẩn bị để đặt câu riêng và cho vào Kho từ.</div>' +
          '<button type="button" class="btn sm" data-add-prep="' + esc(name) + '">' + window.TWIcon('plus') + 'Đưa vào danh sách chuẩn bị</button></div>') +
      '<button type="button" class="btn ghost" id="qz-table">' + window.TWIcon('book-open') + 'Xem bảng chia</button></div>' + footRow();
    Q.answered = false; Q.done = true;
    $('vd-body').innerHTML = h;
    window.scrollTo(0, 0);
  }
  document.addEventListener('keydown', function (e) {
    if (!Q || Q.done || $('verb-view').classList.contains('hidden') || !$('search-modal').hidden) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (Q.answered) return quickNext();
      var inp = $('qz-input'); if (inp && inp.value.trim()) return quickJudge(inp.value.trim());
    }
    if (!Q.answered && /^[1-4a-d]$/i.test(e.key) && !$('qz-input')) {
      var b = document.querySelectorAll('#vd-body .opt')['1234abcd'.indexOf(e.key.toLowerCase()) % 4]; if (b) b.click();
    }
  });

  // ================= Ôn tập =================
  function renderReviewTab() {
    var due = dueList().length, learned = Object.keys(st.prog).length;
    $('vr-info').textContent = !learned ? 'Chưa có động từ nào trong lịch ôn. Vào tab Học, mở một động từ và bấm "Đã học xong".'
      : due ? 'Có ' + due + ' động từ đến hạn hôm nay.' : 'Hôm nay không có động từ nào đến hạn. Có thể luyện tự do bên dưới.';
    $('vr-start').disabled = !due;
    var n = filtered(true).length;
    $('vf-scope').textContent = scopeText() + ' (' + n + ' động từ)';
    $('vf-start').textContent = n ? 'Luyện ' + Math.min(ROUND, n) + ' câu' : 'Không có động từ nào';
    $('vf-start').disabled = !n;
  }
  document.querySelector('#vtab-review .timer-pick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-vlevel]'); if (!b) return;
    st.freeLevel = +b.getAttribute('data-vlevel');
    this.querySelectorAll('[data-vlevel]').forEach(function (x) { x.classList.toggle('on', x === b); });
  });
  $('vr-start').onclick = function () { startReview('lich'); };
  $('vf-start').onclick = function () { startReview('tu_do'); };

  var R = null;
  function startReview(mode) {
    var pool;
    if (mode === 'lich') {
      pool = dueList().sort(function (a, b) { return st.prog[a.id].due_date < st.prog[b.id].due_date ? -1 : 1; });
      pool = S.shuffle(pool.slice(0, ROUND * 2)).slice(0, ROUND);
      if (!pool.length) { open('review'); return say('Hôm nay không có động từ nào đến hạn.', true); }
    } else {
      pool = S.shuffle(filtered(true)).slice(0, ROUND);
      if (!pool.length) return say('Bộ lọc ở tab Học không có động từ nào.');
    }
    begin(mode, pool, false);
  }
  // Bắt đầu một lượt ôn. farm = luyện tiếp sau khi hết Kho từ.
  function begin(mode, pool, farm) {
    R = { mode: mode, farm: farm, queue: [], i: 0, log: [], retried: {}, t0: 0, start: Date.now(), timer: null, answered: false };
    var last = '';
    pool.forEach(function (v) {
      var p = st.prog[v.id];
      var q = mode === 'lich' || (farm && p) ? C.question(v, p.interval_days, last) : C.question(v, 0, last, null, st.freeLevel);
      last = q.type;
      R.queue.push({ v: v, q: q, retry: false });
    });
    A.show('vrv-view');
    $('vrv-mode').textContent = farm ? 'Luyện Kho từ · Động từ' : mode === 'lich' ? 'Ôn theo lịch' : 'Luyện tự do';
    renderQ();
  }

  // Luyện tiếp sau khi hết Kho từ: động từ đã học trước, rồi theo trình độ A1 → B2.
  // Bỏ qua động từ đã được hỏi đủ 3 lần hôm nay.
  async function farmVerbs() {
    try { await load(); }
    catch (e) { window.TWUi.toast(A.err(e)); return A.say('home-msg', A.err(e)); }
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var seen = {};
    st.reviews.forEach(function (r) { if (r.mode !== 'lam_lai' && new Date(r.reviewed_at) >= d0) seen[r.verb_id] = (seen[r.verb_id] || 0) + 1; });
    var LV = { A1: 0, A2: 1, B1: 2, B2: 3 };
    var pool = VERBS.filter(function (v) { return (seen[v.id] || 0) < 3; }).map(function (v, i) { return { v: v, i: i }; });
    pool.sort(function (a, b) {
      var pa = st.prog[a.v.id] ? 0 : 1, pb = st.prog[b.v.id] ? 0 : 1;
      return pa - pb || (seen[a.v.id] || 0) - (seen[b.v.id] || 0) || (LV[a.v.lv] || 0) - (LV[b.v.lv] || 0) || a.i - b.i;
    });
    pool = pool.slice(0, ROUND).map(function (x) { return x.v; });
    if (!pool.length && !A.msgId()) window.TWUi.toast('Hôm nay bạn đã luyện hết cả Kho từ và Động từ.');
    if (!pool.length) { A.say('home-msg', 'Hôm nay bạn đã luyện hết cả Kho từ và Động từ. Tuyệt vời!', true); if (window.TWNapUi) window.TWNapUi.offer(A.msgId() || 'home-msg', 'verb'); return; }
    pool = S.shuffle(pool);
    begin('tu_do', pool, true);
  }

  function inputBox(ph) {
    return '<input id="vrv-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(ph) + '">' +
      '<div class="choice" style="margin-top:8px"><button type="button" class="btn" id="vrv-check">Kiểm tra</button>' +
      '<button type="button" class="btn ghost" id="vrv-dunno">Không nhớ</button></div>';
  }
  function renderQ() {
    var it = R.queue[R.i], v = it.v, q = it.q, I = C.info(v);
    R.answered = false;
    $('vrv-pos').textContent = 'Câu ' + (R.i + 1) + '/' + R.queue.length;
    $('vrv-bar').style.width = (R.i / R.queue.length * 100) + '%';
    $('vrv-kind').textContent = C.KINDS[q.type] + (it.retry ? ' · làm lại' : '');
    $('vrv-feedback').hidden = true; $('vrv-next').hidden = true;
    var pr = C.PERSONS[q.person], infTxt = '<span class="vq-inf">' + esc(I.inf.plain) + '</span> <span class="muted">(' + esc(v.m) + ')</span>';
    var tip = C.tips(v, q);
    var qh = '', ah = '';
    if (q.type === 'ngoi_tn') {
      qh = '<span class="hint">Präsens · chọn dạng đúng</span><span class="big">' + esc(pr) + ' <span class="gap">?</span></span><span class="hint">' + infTxt + '</span>';
      ah = '<div class="opts">' + q.options.map(function (o, i) {
        return '<button type="button" class="opt" data-opt="' + esc(o) + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>';
      }).join('') + '</div>';
    } else if (q.type === 'thi_tro') {
      qh = '<span class="hint">Perfekt · haben hay sein?</span><span class="big">' + esc(pr) + ' <span class="gap">?</span> ' + esc(q.rest) + '</span><span class="hint">' + infTxt + '</span>';
      ah = '<div class="opts two">' + q.options.map(function (o, i) {
        return '<button type="button" class="opt" data-opt="' + esc(o) + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>';
      }).join('') + '</div>';
    } else if (q.type === 'dien_cau') {
      var c = q.cloze;
      qh = esc(c.before) + '<span class="gap">' + esc(c.answer[0]) + '…</span>' + esc(c.after) +
        '<span class="hint">' + infTxt + ' · chia đúng ngôi và thì trong câu</span>';
      ah = inputBox('Gõ dạng đúng của động từ');
    } else {
      var tn = { ngoi_go: 'Präsens', thi_praet: 'Präteritum', thi_perfekt: 'Perfekt' }[q.type];
      qh = '<span class="hint">' + tn + '</span><span class="big">' + esc(pr) + ' <span class="gap">?</span></span><span class="hint">' + infTxt + '</span>';
      ah = inputBox('Nói to, rồi gõ…');
    }
    if (tip.length) qh += '<span class="hint">' + esc(tip.join(' · ')) + '</span>';
    $('vrv-q').innerHTML = qh;
    $('vrv-answer').innerHTML = ah;
    var inp = $('vrv-input'); if (inp) inp.focus();
    R.t0 = Date.now();
    clearInterval(R.timer);
    R.timer = setInterval(function () { $('vrv-clock').textContent = Math.floor((Date.now() - R.t0) / 1000) + 's'; }, 500);
    $('vrv-clock').textContent = '0s';
  }

  $('vrv-answer').addEventListener('click', function (e) {
    if (!R || R.answered) return;
    var b = e.target.closest('.opt');
    if (b) return judge(b.getAttribute('data-opt'), b);
    if (e.target.id === 'vrv-check') { var val = ($('vrv-input').value || '').trim(); if (val) judge(val); return; }
    if (e.target.id === 'vrv-dunno') judge('');
  });

  async function judge(given, btn) {
    R.answered = true;
    clearInterval(R.timer);
    var it = R.queue[R.i], v = it.v, q = it.q, I = C.info(v);
    var secs = (Date.now() - R.t0) / 1000;
    var res = C.check(v, q, given);
    if (btn) document.querySelectorAll('#vrv-answer .opt').forEach(function (b) {
      b.disabled = true;
      if (b.getAttribute('data-opt') === q.answer) b.classList.add('right');
      else if (b === btn) b.classList.add('wrong');
    });
    if ($('vrv-input')) $('vrv-input').disabled = true;
    R.log.push({ v: v, q: q, ok: res.ok, code: res.code, retry: it.retry });

    // Phản hồi: đáp án + bảng 3 thì của đúng ngôi đó (để nối ngôi ↔ thì)
    var i = q.person, pr = C.PERSONS[i];
    var expected = q.type === 'thi_tro' ? q.answer + ' ' + q.rest : q.type === 'dien_cau' ? q.answer : q.answer;
    var fb = '<b>' + (res.ok ? '<span class="ok">' + window.TWIcon('circle-check') + ' Đúng</span>' : '<span class="bad">' + window.TWIcon('circle-x') + ' Chưa đúng</span>') + '</b> <span class="muted">(' + Math.round(secs) + 's)</span>' +
      (!res.ok ? '<br>Đáp án: <b>' + esc(q.type === 'dien_cau' ? expected : pr + ' ' + expected) + '</b>' +
        (res.code ? '<br><span class="up">Lỗi: ' + esc(C.ERRORS[res.code]) + '</span>' : '') : '') +
      (q.type === 'dien_cau' ? '<br>' + esc(q.cloze.before + q.cloze.answer + q.cloze.after) : '') +
      '<div class="tense3"><div><span>Präsens</span>' + esc(pr + ' ' + I.praes[i][0]) + '</div>' +
      '<div><span>Präteritum</span>' + esc(pr + ' ' + (I.praet[i][0] || '')) + '</div>' +
      '<div><span>Perfekt</span>' + esc(pr + ' ' + (I.perf[i][0] || v.pf)) + '</div></div>' +
      '<button type="button" class="link" data-open-verb="' + v.id + '">Xem bảng chia đầy đủ</button>' +
      (!res.ok && !it.retry && R.mode === 'lich' ? '<br><span class="muted">Động từ này sẽ được hỏi lại ở cuối lượt.</span>' : '');
    $('vrv-feedback').innerHTML = fb;
    $('vrv-feedback').className = 'rv-feedback ' + (res.ok ? 'ok' : 'bad');
    $('vrv-feedback').hidden = false;
    window.TWUi.haptic(res.ok ? 'ok' : 'bad');
    $('vrv-next').hidden = false;
    $('vrv-next').focus();
    var sayTxt = q.type === 'dien_cau' ? q.cloze.before + q.cloze.answer + q.cloze.after : (pr.split('/')[0] + ' ' + expected).replace(/\.\.\./g, '');
    window.twSpeak(sayTxt);

    if (!res.ok && !it.retry && !R.retried[v.id]) {
      R.retried[v.id] = 1;
      R.queue.push({ v: v, q: C.again(v, q), retry: true });
    }

    // Lưu: lượt trả lời; SM-2 chỉ khi ôn theo lịch (lần đầu); đếm đúng/sai cho động từ đã có trong lịch.
    try {
      var p = st.prog[v.id], upd = null;
      if (p) {
        upd = { correct_count: p.correct_count + (res.ok ? 1 : 0), wrong_count: p.wrong_count + (res.ok ? 0 : 1) };
        if (R.mode === 'lich' && !it.retry) Object.assign(upd, S.sm2(p, S.quality(res.ok, secs, C.FAST[q.type], false)));
        var u = await db().from('verb_progress').update(upd).eq('verb_id', v.id);
        if (u.error) throw u.error;
      }
      var ins = await db().from('verb_reviews').insert({
        verb_id: v.id, mode: it.retry ? 'lam_lai' : R.mode, question_type: q.type, tense: q.tense || null,
        person: q.person == null ? null : q.person, correct: res.ok, answer: String(given || '').slice(0, 200),
        expected: String(expected).slice(0, 200), error_code: res.code, seconds: Math.round(secs * 10) / 10,
        interval_before: p ? p.interval_days : null, interval_after: upd && upd.interval_days != null ? upd.interval_days : (p ? p.interval_days : null)
      });
      if (ins.error) throw ins.error;
      if (p && upd) Object.assign(p, upd);
      st.reviews.unshift({ verb_id: v.id, mode: R.mode, question_type: q.type, tense: q.tense, person: q.person, correct: res.ok,
        error_code: res.code, answer: given, expected: expected, reviewed_at: new Date().toISOString() });
    } catch (e) {
      $('vrv-feedback').innerHTML += '<br><span class="up">Lỗi lưu: ' + esc(A.err(e)) + '</span>';
    }
  }

  function nextQ() {
    if (!R || !R.answered) return;
    R.i += 1;
    if (R.i >= R.queue.length) return summary();
    renderQ();
  }
  $('vrv-next').onclick = nextQ;
  window.TWUi.swipeCard($('vrv-card'), function () { return R && R.answered; }, nextQ);
  document.addEventListener('keydown', function (e) {
    if (!R || $('vrv-view').classList.contains('hidden') || !$('search-modal').hidden) return; // đang gõ trong ô tra cứu
    if (e.key === 'Enter') {
      e.preventDefault();
      if (R.answered) return nextQ();
      var inp = $('vrv-input'); if (inp && inp.value.trim()) return judge(inp.value.trim());
    }
    if (!R.answered && /^[1-4a-d]$/i.test(e.key) && !$('vrv-input')) {
      var b = document.querySelectorAll('#vrv-answer .opt')['1234abcd'.indexOf(e.key.toLowerCase()) % 4]; if (b) b.click();
    }
  });
  $('vrv-feedback').addEventListener('click', function (e) {
    var b = e.target.closest('[data-open-verb]');
    if (b) { openVerb(b.getAttribute('data-open-verb')); nav.from = 'vrv'; backLabel(); }
  });

  function summary() {
    clearInterval(R.timer);
    var first = R.log.filter(function (l) { return !l.retry; }), ok = first.filter(function (l) { return l.ok; }).length;
    $('vs-title').textContent = R.farm ? 'Xong lượt luyện Động từ' : R.mode === 'lich' ? 'Xong lượt ôn động từ' : 'Xong lượt luyện tự do';
    $('vs-ok').textContent = ok; $('vs-bad').textContent = first.length - ok;
    $('vs-time').textContent = fmtTime((Date.now() - R.start) / 1000);
    var codes = {}; R.log.forEach(function (l) { if (l.code) codes[l.code] = (codes[l.code] || 0) + 1; });
    $('vs-errors').innerHTML = Object.keys(codes).length ? 'Lỗi lượt này: ' + Object.keys(codes).map(function (c) { return esc(C.ERRORS[c]) + ' ×' + codes[c]; }).join(' · ') : '🎉 Không có lỗi nào.';
    $('vs-list').innerHTML = first.map(function (l) {
      var p = st.prog[l.v.id];
      return '<li>' + (l.ok ? window.TWIcon('circle-check', 'ok') : window.TWIcon('circle-x', 'bad')) + ' <b>' + esc(l.v.v) + '</b> – ' + esc(C.KINDS[l.q.type]) +
        (R.mode === 'lich' && p ? ' <span class="muted">· ôn lại ' + esc(p.due_date || '') + '</span>' : '') + '</li>';
    }).join('');
    A.show('vrv-summary-view');
    flushTime();
  }
  $('vs-more').onclick = function () { if (R && R.farm) return farmVerbs(); startReview(R ? R.mode : 'lich'); };
  $('vs-back').onclick = function () { open('dash'); };
  $('vrv-quit').onclick = function () { clearInterval(R && R.timer); R = null; open('review'); };

  // Trang chủ và Jötunheim: số động từ cần ôn, động từ nên học tiếp
  async function homeInfo() {
    flushTime();
    try {
      var r = await db().from('verb_progress').select('verb_id, due_date');
      if (r.error) return;
      var t = today(), prog = {}, n = r.data.filter(function (p) { prog[p.verb_id] = p; return p.due_date && p.due_date <= t; }).length;
      var left = unlearned(prog), nx = left[0], name = nx && (C.info(nx).inf.refl ? 'sich ' : '') + C.info(nx).inf.verb;
      $('rl-due-3').textContent = n ? n + ' động từ cần ôn hôm nay' : 'Chia và ôn 461 động từ, A1 đến B2';
      $('rl-due-3').classList.toggle('due', !!n);
      $('verb-entry-info').textContent = n ? n + ' động từ cần ôn' : 'Chia ngôi, dùng thì';
      $('verb-next-info').textContent = nx ? 'Tiếp theo: ' + name + ' · còn ' + left.length + ' động từ' : 'Bạn đã học hết 461 động từ';
      window.TWRealm.paint(3, { due: n, next: nx ? { v: name, m: nx.m, lv: nx.lv } : null });
    } catch (e) {}
  }

  window.TWVerbs = { open: open, showFromSearch: showFromSearch, homeInfo: homeInfo, learnNext: learnNext, reviewDue: reviewDue, farm: farmVerbs, leave: function () { return flushTime(); } };
})();
