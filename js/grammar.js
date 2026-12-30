// Ngữ Pháp 3.0: 14 ngày A1–B1. Mục tiêu → lý thuyết → tự kiểm → bài tập → vận dụng → ôn ngắt quãng → hồ sơ năng lực.
// Dữ liệu riêng: grammar_attempts, grammar_errors, grammar_time, grammar_progress.
(function () {
  'use strict';
  var G = window.TWGrammar;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s == null ? '' : String(s)); }
  function db() { return A().db(); }
  function toast(t) { window.TWUi.toast(t); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>'); }
  function say(t) { return '<button type="button" class="sp-say" data-gr="say" data-t="' + esc(t) + '" aria-label="Nghe câu tiếng Đức">' + ic('volume-2') + '</button>'; }
  function btn(act, html, cls) { return '<button type="button" class="' + (cls == null ? 'btn' : cls) + '" data-gr="' + act + '">' + html + '</button>'; }
  function msg(id, cls, text) { var m = $(id); if (!m) return; m.className = 'msg' + (cls ? ' ' + cls : ''); m.textContent = text || ''; }
  function count(o) { return Object.keys(o).length; }

  // ---------- Bản nháp trên máy (tách theo tài khoản) ----------
  function uid() { return A().session().user.id; }
  function key(k) { return 'tw_gr_' + k + '_' + uid(); }
  function read(k, d) { try { return JSON.parse(localStorage.getItem(key(k)) || 'null') || d; } catch (e) { return d; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(key(k)); else localStorage.setItem(key(k), JSON.stringify(v)); return true; } catch (e) { return false; } }
  function draft(slot) { return read('draft', {})[slot] || {}; }
  function setDraft(slot, o) { var d = read('draft', {}); d[slot] = Object.assign(d[slot] || {}, o); write('draft', d); }

  // ---------- Dữ liệu tài khoản ----------
  var attempts = [], times = [], errs = [], prog = {}, loadErr = '';
  var COLS = 'id, day, kind, source, correct, total, score, seconds, error_count, created_at, v:feedback->>v, mode:feedback->>mode, tr:feedback->tr, pend:feedback->pend, rq:feedback->rq';
  // Dòng vừa ghi trả về cả feedback: rút gọn về đúng dạng của danh sách.
  var ROW = 'id, day, kind, source, correct, total, score, seconds, error_count, created_at, feedback';
  function brief(d) { var f = d.feedback || {}, o = Object.assign({}, d, { v: f.v, mode: f.mode, tr: f.tr, pend: f.pend, rq: f.rq }); delete o.feedback; return o; }
  async function pages(make) {
    var out = [], size = 1000;
    for (var from = 0; ; from += size) {
      var r = await make().range(from, from + size - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < size) return out;
    }
  }
  async function load() {
    var r = await Promise.all([
      pages(function () { return db().from('grammar_attempts').select(COLS).order('created_at', { ascending: true }).order('id', { ascending: true }); }),
      pages(function () { return db().from('grammar_time').select('day, lesson, seconds').order('day', { ascending: true }).order('lesson', { ascending: true }); }),
      pages(function () { return db().from('grammar_errors').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }); }),
      pages(function () { return db().from('grammar_progress').select('day, sections, confirmed_at, content_version, first_started_at, updated_at').order('day', { ascending: true }); })
    ]);
    // Bài làm trước bản 3.0: chưa có dấu vết theo chủ điểm, suy ra từ câu đã lưu (không chấm lại).
    var old = r[0].filter(function (a) { return !a.v && (a.kind === 'ueben' || a.kind === 'loi'); }), items = {};
    for (var i = 0; i < old.length; i += 100) {
      var q = await db().from('grammar_attempts').select('id, items').in('id', old.slice(i, i + 100).map(function (a) { return a.id; }));
      if (q.error) throw q.error;
      q.data.forEach(function (x) { items[x.id] = x.items; });
    }
    var seen = {};
    r[0].forEach(function (a) { if (items[a.id]) a.tr = G.trace(items[a.id], seen); (a.tr || []).forEach(function (t) { seen[t[0]] = 1; }); });
    attempts = r[0]; times = r[1]; errs = r[2]; loadErr = '';
    var srv = {}; r[3].forEach(function (p) { srv[p.day] = p; });
    var loc = read('prog', {}); prog = {};
    for (var n = 1; n <= G.N; n++) { var m = merge(srv[n], loc[n]); if (m) prog[n] = m; }
    write('prog', prog); pushProg();
  }
  // Hai nơi cùng cần tiến độ một lúc thì dùng chung một lần tải.
  var loading = null;
  function reload() {
    loading = loading || load().catch(function (e) { loadErr = A().err(e); if (!count(prog)) prog = read('prog', {}); }).then(function () { loading = null; });
    return loading;
  }
  function stats() { return G.stats(attempts, times, null, prog); }
  function tops() { return G.topics(attempts); }
  function openErrs() { return errs.filter(function (e) { return !e.fixed; }); }
  // Kho câu hỏi AI dùng chung (js/nap.js): câu ngữ pháp đã nạp được trộn vào ôn tập và luyện tập.
  function nap() { return window.TWNapUi; }
  function banked() { return nap() ? nap().items('gram') : []; }
  function doneDays() { var o = {}; attempts.forEach(function (a) { if (a.kind === 'ueben') o[a.day] = 1; }); return o; }

  // ---------- Trạng thái từng phần của ngày (lưu trên máy trước, rồi đồng bộ tài khoản) ----------
  function merge(a, b) {
    if (!a || !b) return a || b || null;
    var o = { day: a.day, sections: {}, confirmed_at: a.confirmed_at || b.confirmed_at || null, first_started_at: a.first_started_at || b.first_started_at, dirty: b.dirty };
    [a, b].forEach(function (p) { Object.keys(p.sections || {}).forEach(function (k) { var x = p.sections[k], y = o.sections[k]; if (!y || String(x.at) > String(y.at)) o.sections[k] = x; }); });
    return o;
  }
  function setSec(n, k, s, extra) {
    if (!n) return;
    var p = prog[n] = prog[n] || { day: n, sections: {}, confirmed_at: null, first_started_at: new Date().toISOString() }, c = p.sections[k];
    if (c && !extra && (c.s === s || (c.s === 'submitted' && s !== 'submitted'))) return; // đã nộp thì không lùi trạng thái
    p.sections[k] = Object.assign({ s: s, at: new Date().toISOString() }, extra || {});
    p.dirty = true; write('prog', prog); pushProg();
  }
  var pushing = false;
  async function pushProg() {
    if (pushing) return; pushing = true;
    try {
      for (var n in prog) {
        var p = prog[n]; if (!p.dirty) continue;
        var snap = JSON.stringify(p.sections) + p.confirmed_at;
        var r = await db().from('grammar_progress').upsert({ user_id: uid(), day: +n, sections: p.sections, confirmed_at: p.confirmed_at, content_version: G.VERSION, first_started_at: p.first_started_at || new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' });
        if (r.error) continue; // mất mạng: vẫn còn trên máy, lần sau gửi tiếp
        if (JSON.stringify(p.sections) + p.confirmed_at === snap) p.dirty = false;
        write('prog', prog);
      }
    } catch (e) { /* mất mạng: vẫn còn trên máy, lần sau gửi tiếp */ }
    pushing = false;
  }

  // ---------- Đo thời gian học thật (chỉ khi đang mở màn Ngữ Pháp và có thao tác) ----------
  var cur = { n: 1, pane: 'goal', att: null, code: null, ctx: null }, TICK = 5, sinceFlush = 0, flushing = false;
  function visibleView() { var v = document.querySelector('section[id^="gr-"]:not(.hidden)'); return v ? v.id : ''; }
  function lessonNow(v) { return v === 'gr-day-view' ? cur.n : v === 'gr-run-view' && run ? run.n || 0 : v === 'gr-result-view' && cur.att ? cur.att.day || 0 : 0; }
  setInterval(function () {
    if (!A() || !A().session()) return;
    var v = visibleView();
    if (v && window.TWActive.isActive()) {
      if (!A().isOwner() && !(v === 'gr-run-view' && run && run.ext)) { // bài của Kho từ, Động từ, Sổ lỗi không tính vào giờ học Ngữ Pháp
        var p = read('time', {}), k = G.dateKey(new Date()) + '|' + lessonNow(v);
        p[k] = (p[k] || 0) + TICK; write('time', p);
      }
      if (v === 'gr-run-view' && run) { run.sec += TICK; saveRun(); clock(); }
      sinceFlush += TICK;
      if (sinceFlush >= 60) flush();
    } else if (!v && sinceFlush) flush();
  }, TICK * 1000);
  async function flush() {
    if (flushing || A().isOwner()) return;
    flushing = true; sinceFlush = 0;
    try {
      var p = read('time', {}), ks = Object.keys(p);
      for (var i = 0; i < ks.length; i++) {
        var f = ks[i].split('|'), s = Math.min(3600, p[ks[i]]);
        var r = await db().rpc('add_grammar_time', { p_day: f[0], p_lesson: +f[1], p_seconds: s });
        if (r.error) break; // mất mạng: giữ lại, lần sau gửi tiếp
        var q = read('time', {}); q[ks[i]] = (q[ks[i]] || 0) - s; if (q[ks[i]] <= 0) delete q[ks[i]];
        write('time', q);
        var row = times.filter(function (t) { return t.day === f[0] && t.lesson === +f[1]; })[0];
        if (row) row.seconds += s; else times.push({ day: f[0], lesson: +f[1], seconds: s });
      }
    } catch (e) { /* mất mạng: giữ lại, lần sau gửi tiếp */ }
    flushing = false;
  }
  function fmtMin(s) { var m = Math.round(s / 60); return m < 60 ? m + 'p' : Math.floor(m / 60) + 'g' + (m % 60 ? ' ' + m % 60 + 'p' : ''); }
  function two(x) { return ('0' + x).slice(-2); }
  function fmtDate(iso) { var d = new Date(iso); return two(d.getDate()) + '/' + two(d.getMonth() + 1) + ' · ' + two(d.getHours()) + ':' + two(d.getMinutes()); }
  function fmtKey(k) { return k ? k.slice(8) + '/' + k.slice(5, 7) : '–'; }
  function dueText(t) { return !t.due ? '–' : t.late > 0 ? 'trễ ' + t.late + ' ngày' : t.late === 0 ? 'hôm nay' : t.late === -1 ? 'ngày mai' : fmtKey(t.due); }
  function delta(a, b) {
    if (a == null || b == null) return '';
    var d = a - b;
    return d === 0 ? '<span class="sp-d">±0</span>' : '<span class="sp-d ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '▲ +' : '▼ ') + d + '</span>';
  }
  // Mở một màn; xoá nội dung các màn khác để không trùng id ô nhập.
  var BODY = { 'gr-day-view': 'gd-body', 'gr-prac-view': 'gc-body', 'gr-topic-view': 'gt-body', 'gr-run-view': 'gq-body' };
  function show(v) { Object.keys(BODY).forEach(function (k) { if (k !== v) $(BODY[k]).innerHTML = ''; }); A().show(v); }

  // ---------- Màn lộ trình ----------
  async function open() {
    show('gr-view'); run = null; direct = '';
    $('gr-dash').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tải tiến độ…</p>'; $('gr-map').innerHTML = '';
    await flush(); await Promise.all([reload(), nap() ? nap().load() : null]);
    if (visibleView() === 'gr-view') renderMap();
  }
  function showMap() { show('gr-view'); renderMap(); }

  // ---------- Mở thẳng từ Svartalfheim, không qua lộ trình ----------
  var direct = ''; // màn được mở thẳng: nút quay lại của màn đó về giới, không về lộ trình
  async function go(where, n) {
    if (where === 'look') return openLook();
    await Promise.all([reload(), nap() ? nap().load() : null]);
    run = null;
    if (where === 'day') { openDay(n); direct = 'gr-day-view'; }
    else if (where === 'err') { openErrors(); direct = 'gr-err-view'; }
    else { openPrac(); direct = 'gr-prac-view'; }
  }
  function toMap() {
    if (direct && direct === visibleView()) { direct = ''; flush(); return A().home(); }
    direct = ''; showMap();
  }
  async function homeInfo() {
    var user = uid(); await reload();
    if (!A().session() || uid() !== user) return;
    if (loadErr) return window.TWRealm.paint(2, { err: loadErr });
    var st = stats(), nd = G.due(tops()).length, ne = openErrs().length, d = st.next && st.days[st.next];
    $('gram-info').textContent = st.learned ? 'Đã học ' + st.learned + '/14 ngày' : 'Hệ thống lại ngữ pháp A1 đến B1';
    $('gram-due').textContent = nd ? nd + ' chủ điểm đến hạn ôn' : 'Ôn chủ điểm đến hạn, luyện chỗ yếu';
    $('gram-err').textContent = ne ? ne + ' lỗi chưa sửa' : 'Làm lại những câu đã sai';
    window.TWRealm.paint(2, { due: nd, next: d ? { n: st.next, vi: G.day(st.next).vi, going: d.state !== 'new' } : null });
  }

  // ---------- Tra cứu: 62 bài, mở ra đọc ngay tại chỗ ----------
  var lk = { q: '', lv: '' }, lookText = null;
  function openLook(found) { cur.view = 'gr-look-view'; lk.found = found === true; show('gr-look-view'); renderLook(); document.querySelector('#gr-look-view [data-back]').textContent = lk.found ? 'Kết quả tra cứu' : A().backName(); }
  function lookIndex() {
    if (!lookText) { lookText = {}; Object.keys(G.TOPICS).forEach(function (c) { var t = G.topic(c); lookText[c] = [G.findText(t.vi + ' ' + t.de), G.findText(JSON.stringify(t.sec.map(function (i) { return G.day(t.day).sec[i]; })))]; }); }
    return lookText;
  }
  // Bài khớp với chữ cần tìm: khớp tên trước, nhắc đến trong bài sau.
  function find(q, lv) {
    var ix = lookIndex(), all = Object.keys(G.TOPICS).filter(function (c) { return !lv || G.level(c) === lv; }); q = G.strict(q);
    var hit = all.filter(function (c) { return !q || G.finds(ix[c][0], q); });
    return { hit: hit, more: q ? all.filter(function (c) { return hit.indexOf(c) < 0 && G.finds(ix[c][1], q); }) : [] };
  }
  // Mở màn tra cứu đúng một bài (từ nút kính lúp).
  function lookAt(c) {
    lk = { q: G.TOPICS[c][1], lv: '' }; $('gk-q').value = lk.q; openLook(true);
    var d = document.querySelector('#gk-body [data-look="' + c + '"]'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); }
  }
  function renderLook() {
    var r = find(lk.q, lk.lv), hit = r.hit, more = r.more;
    mark('klv', lk.lv);
    var li = function (c) { var t = G.topic(c); return '<details class="gr-th gr-lk" data-look="' + c + '"><summary><b>' + esc(t.vi) + '<small lang="de">' + esc(t.de) + '</small></b><span class="tag c-blue">' + t.lv + '</span></summary><div></div></details>'; };
    $('gk-count').textContent = hit.length + more.length + ' bài';
    $('gk-body').innerHTML = hit.map(li).join('') + (more.length ? '<div class="sec-h">Có nhắc đến trong bài</div>' + more.map(li).join('') : '') +
      (hit.length || more.length ? '' : '<p class="muted" style="margin:12px 6px">Không có bài nào khớp. Thử một từ ngắn hơn, ví dụ “weil” hoặc “quá khứ” (gõ không dấu cũng được).</p>');
  }
  // Nội dung bài chỉ dựng khi người dùng mở ra.
  $('gk-body').addEventListener('toggle', function (e) {
    var d = e.target, c = d.getAttribute && d.getAttribute('data-look'), box = c && d.lastElementChild;
    if (!c || !d.open || box.firstChild) return;
    box.innerHTML = topicTheory(c) + '<div class="sp-prow">' + btn('ltopic:' + c, ic('zap') + 'Luyện bài này', 'btn soft sm') + btn('lday:' + c, 'Mở trong Ngày ' + G.topic(c).day, 'btn sec sm') + '</div>';
  }, true);
  async function lookTopic(c) { if (!attempts.length) await reload(); openTopic(c); direct = 'gr-topic-view'; }
  async function lookDay(c) { if (!attempts.length) await reload(); var t = G.topic(c); openDay(t.day, 'theory', t.sec[0]); direct = 'look'; }
  function kpis(st, nd) {
    return '<div class="sp-kpis">' +
      '<div class="sp-kpi"><b>' + st.learned + '<small>/14</small></b><span>ngày đã học</span></div>' +
      '<div class="sp-kpi"><b>' + st.target + '<small>/14</small></b><span>ngày đạt mục tiêu</span></div>' +
      '<div class="sp-kpi"><b>' + nd + '</b><span>chủ điểm cần ôn</span></div>' +
      '<div class="sp-kpi"><b>' + fmtMin(st.seconds) + '</b><span>thời gian học thật</span></div></div>';
  }
  function phaseBars(st) {
    return G.PHASES.map(function (p) {
      var t = p.to - p.from + 1, c = 0;
      for (var n = p.from; n <= p.to; n++) if (st.days[n].learned) c++;
      return '<div class="gr-ph"><span>' + (p.lv === '✓' ? 'Kiểm định' : p.lv) + '</span><i><u style="width:' + Math.round(c / t * 100) + '%"></u></i><b>' + c + '/' + t + '</b></div>';
    }).join('');
  }
  function renderMap() {
    var st = stats(), tp = tops(), nd = G.due(tp).length, ne = openErrs().length;
    if (loadErr) $('gr-dash').innerHTML = '<div class="msg err">Không tải được tiến độ: ' + esc(loadErr) + ' Bài đang làm dở vẫn còn trên máy.</div>';
    else $('gr-dash').innerHTML = '<div class="sp-dash"><div class="sp-dash-h">' + ic('trending-up') + '<b>Tiến độ của bạn</b></div>' + kpis(st, nd) +
      '<div style="margin-top:12px"><small class="muted">Đã học theo từng chặng</small>' + phaseBars(st) + '</div>' +
      (st.next ? btn('day:' + st.next, ic('play') + (st.learned || st.total ? 'Tiếp tục Ngày ' : 'Bắt đầu Ngày ') + st.next) : btn('prac', ic('play') + 'Luyện tập cá nhân')) +
      '<div class="gr-links">' + btn('prac', ic('repeat-2') + 'Ôn tập hôm nay' + (nd ? ' · ' + nd : ''), 'btn sec sm') + btn('prof', ic('list-filter') + 'Hồ sơ năng lực', 'btn sec sm') +
      btn('report', ic('chart-column') + 'Báo cáo', 'btn sec sm') + btn('errors', ic('notebook-pen') + 'Sổ lỗi' + (ne ? ' · ' + ne : ''), 'btn sec sm') + '</div>' +
      (st.total ? '' : '<p class="sp-hello">Mỗi ngày tối đa 120 phút: đọc lý thuyết, tự kiểm 4 câu, làm bài tập, rồi viết vài câu về chính bạn. Không ngày nào bị khoá, bạn mở ngày nào trước cũng được.</p>') + '</div>';
    $('gr-map').innerHTML = G.PHASES.map(function (w) {
      var rows = '';
      for (var n = w.from; n <= w.to; n++) rows += node(G.day(n), st, tp);
      return '<div class="sp-week w' + w.w + '"><div class="sp-week-h"><span class="sp-lv">' + w.lv + '</span><div><b>' + esc(w.title) + '</b><small>' + esc(w.sub) + '</small></div></div>' + rows + '</div>';
    }).join('') + (st.next ? btn('prac', ic('zap') + 'Luyện tập cá nhân', 'btn sec') : '') +
      '<p class="muted small" style="margin:14px 6px 24px">14 ngày giúp bạn hệ thống lại ngữ pháp A1–B1 và tìm ra chỗ hổng. Điểm ở đây là điểm nội bộ của app, không phải kết quả thi Goethe.</p>';
  }
  function node(d, st, tp) {
    var s = st.days[d.n], next = st.next === d.n;
    var weak = d.codes.filter(function (c) { return tp[c].state === 'weak'; }).length;
    var cls = s.state === 'target' ? 'ok' : s.state === 'new' ? 'new' : 'tried';
    return '<button type="button" class="sp-node ' + cls + (next ? ' next' : '') + (d.final ? ' final' : '') + '" data-gr="day:' + d.n + '">' +
      '<span class="sp-dot">' + (s.learned ? ic('check') : d.final ? ic('trophy') : d.n) + '</span>' +
      '<span class="sp-nt"><small>Ngày ' + d.n + ' · ' + G.STATE[s.state] + (next ? ' <em>Tiếp theo</em>' : '') + '</small><b>' + esc(d.vi) + '</b><small>' + esc(d.de) + '</small>' +
      (weak ? '<small class="gr-weak">' + ic('triangle-alert') + weak + ' chủ điểm cần củng cố</small>' : '') + '</span>' +
      '<span class="sp-nr">' + (s.best == null ? '' : '<span class="sp-best ' + (s.ex ? 'ok' : '') + '">' + s.best + '%</span>') + '<small>' + (s.sec >= 60 ? fmtMin(s.sec) : '≤ 120p') + '</small></span></button>';
  }

  // ---------- Màn một ngày ----------
  function panes(d) { return d.final ? [['goal', 'Mục tiêu'], ['main', 'Đề 40 câu'], ['use', 'Viết & nói'], ['theory', 'Chẩn đoán']] : [['goal', 'Mục tiêu'], ['theory', 'Lý thuyết'], ['check', 'Tự kiểm'], ['main', 'Bài tập'], ['use', 'Vận dụng']]; }
  function openDay(n, pane, sec) {
    cur.n = n; cur.pane = pane || draft(n).pane || 'goal';
    if (!panes(G.day(n)).some(function (p) { return p[0] === cur.pane; })) cur.pane = 'goal';
    setDraft(n, { pane: cur.pane });
    show('gr-day-view'); renderDay();
    if (sec != null) { var el = $('gs-' + sec); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); } }
  }
  function secState(s, k) {
    if (k === 'theory' && s.confirmed) return 'submitted';
    if (k === 'main' && s.exSub) return 'submitted';
    if (k === 'use') { var fin = cur.n === G.N; if (s.wrSub && (!fin || s.spSub)) return 'submitted'; if (s.wrSub || s.spSub) return 'in_progress'; k = 'write'; }
    return s.sections[k] ? s.sections[k].s : '';
  }
  var SICON = { submitted: 'check', in_progress: 'pencil', skipped: 'x' }, SNAME = { submitted: 'đã nộp', in_progress: 'đang làm', skipped: 'đã bỏ qua, chưa kiểm chứng' };
  function goal(ok, t) { return '<li class="' + (ok ? 'ok' : '') + '">' + ic(ok ? 'circle-check' : 'chevron-right') + '<span>' + t + '</span></li>'; }
  function renderDay(keep) {
    var n = cur.n, d = G.day(n), st = stats(), s = st.days[n], ps = panes(d), i = ps.findIndex(function (p) { return p[0] === cur.pane; }), y = window.scrollY;
    $('gd-title').textContent = 'Ngày ' + n + ' · ' + d.vi;
    $('gd-sub').textContent = d.lv + ' · tối đa 120 phút · ' + G.STATE[s.state];
    var xs = ps.map(function (p) { return secState(s, p[0]); });
    if (xs.some(Boolean)) xs[0] = 'submitted'; // Mục tiêu chỉ để đọc: coi là xong khi đã bắt đầu bước sau
    var nx = xs.findIndex(function (x, j) { return j && (!x || x === 'in_progress'); });
    var nav = '<div class="gr-nav" role="group" aria-label="Các bước của ngày, làm lần lượt">' + ps.map(function (p, j) {
      var x = xs[j], on = p[0] === cur.pane, nm = x && (j ? SNAME[x] : 'đã xem');
      return '<button type="button" data-gr="pane:' + p[0] + '" class="' + [x, on ? 'on' : j === nx ? 'nx' : ''].filter(Boolean).join(' ') + '"' + (on ? ' aria-current="step"' : '') + (nm ? ' title="' + nm + '"' : '') + '>' +
        '<span class="gr-no"><span class="sr-only">Bước </span>' + (j + 1) + (x ? '<span class="gr-si">' + ic(SICON[x]) + '</span>' : '') + '</span><span class="gr-lb">' + p[1] + '</span>' + (nm ? '<span class="sr-only">, ' + nm + '</span>' : '') + '</button>';
    }).join('') + '</div>';
    var body = { goal: goalPane, theory: theoryPane, check: checkPane, main: mainPane, use: usePane }[cur.pane](d, s);
    $('gd-body').innerHTML = nav + body + '<div class="sp-prow gr-step">' +
      (i + 1 < ps.length ? btn('pane:' + ps[i + 1][0], 'Tiếp: ' + ps[i + 1][1] + ic('chevron-right'), 'btn' + (cur.pane === 'goal' ? '' : ' sec')) : n < G.N ? btn('day:' + (n + 1), 'Sang Ngày ' + (n + 1) + ic('chevron-right'), 'btn sec') : btn('prac', 'Luyện tập cá nhân' + ic('chevron-right'), 'btn sec')) + '</div>';
    paint();
    window.scrollTo(0, keep ? y : 0);
  }
  function missing(d, s) {
    var m = []; if (!s.confirmed) m.push('xác nhận đã học phần Cốt lõi'); if (!s.exSub) m.push(d.final ? 'nộp đề 40 câu' : 'nộp bài tập'); if (!s.wrSub) m.push(d.final ? 'nộp email' : 'nộp phần Vận dụng'); if (d.final && !s.spSub) m.push('nộp phần nói');
    return m;
  }
  function goalPane(d, s) {
    var n = d.n, need = Math.ceil(d.total * G.passOf(n) / 100), nd = G.due(tops()), warm = s.sections.warm || {}, m = missing(d, s);
    var html = '<div class="card gr-card"><small class="muted" lang="de">' + esc(d.de) + '</small><h3>Sau ngày này bạn có thể</h3><ul class="gr-ul">' + d.goals.map(function (g) { return '<li>' + md(g) + '</li>'; }).join('') + '</ul></div>';
    if (d.final) html += '<div class="card gr-card"><h3>Trước khi làm đề</h3><p>Làm một mạch, không mở lý thuyết, từ điển hay AI. Đáp án chỉ hiện sau khi nộp. Các chủ điểm đến hạn ôn sẽ chờ tới sau bài kiểm định.</p></div>';
    else if (n === 1) html += '<div class="card gr-card"><h3>Khởi động: khảo sát <small class="muted">15 phút · không tính điểm</small></h3><p>Viết 3 câu giới thiệu về bạn và 2 câu hỏi, không tra cứu. Sau 14 ngày bạn đọc lại sẽ thấy mình tiến bộ.</p>' +
      '<label class="sr-only" for="gd-warm">Bài khảo sát</label><textarea id="gd-warm" rows="4" maxlength="3000" placeholder="Ich heiße …">' + esc(draft(n).warm != null ? draft(n).warm : warm.text || '') + '</textarea>' + btn('warm', ic('check') + (warm.text ? 'Lưu lại' : 'Lưu khảo sát'), 'btn soft') + (warm.text ? '<p class="muted small">Đã lưu ' + fmtDate(warm.at) + '.</p>' : '') + '</div>';
    else html += '<div class="card gr-card"><h3>Khởi động: nhắc lại bài cũ <small class="muted">15 phút</small></h3>' + (nd.length ? '<p>' + nd.length + ' chủ điểm đến hạn ôn. Trả lời trước, không mở tài liệu.</p>' + btn('due', ic('repeat-2') + 'Ôn các chủ điểm đến hạn', 'btn soft') : '<p class="muted">Hôm nay chưa có chủ điểm nào đến hạn ôn. Vào thẳng phần lý thuyết nhé.</p>') + '</div>';
    html += '<div class="card gr-card"><h3>' + (s.learned ? ic('circle-check') + 'Đã học ngày này' : 'Để tính là Đã học') + '</h3>' + (s.kept && !s.confirmed ? '<p class="muted small">Bạn đã hoàn thành ngày này ở phiên bản trước, kết quả được giữ nguyên.</p>' : '<p>' + (s.learned ? 'Đủ phần cốt lõi và đã nộp các bài. Điểm thấp vẫn tính là đã học.' : 'Còn: ' + m.join(', ') + '. Điểm thấp vẫn tính là đã học.') + '</p>') +
      '<h3 style="margin-top:14px">Mục tiêu tham chiếu</h3><ul class="gr-goal">' +
      goal(s.ex, 'Bài tập: tự làm đúng từ ' + need + '/' + d.total + ' câu' + (s.first != null ? ' · lần đầu ' + s.first + '%, cao nhất ' + s.best + '%' : '')) +
      goal(s.wr, (d.final ? 'Email' : 'Viết') + ': đủ ý, từ ' + G.MIN_USES + ' lượt dùng cấu trúc thuộc ' + G.MIN_GROUPS + ' nhóm, đúng 80%' + (s.bestWr != null ? ' · cao nhất ' + s.bestWr + '%' : '')) +
      (d.final ? goal(s.sp, 'Nói 2 phút: cùng điều kiện như email' + (s.bestSp != null ? ' · cao nhất ' + s.bestSp + '%' : '')) : '') + '</ul></div>';
    html += '<details class="sp-help"><summary>' + ic('list-filter') + 'Cốt lõi, Củng cố, Nhận biết</summary><div class="gr-tiers">' + ['Cốt lõi', 'Củng cố', 'Nhận biết'].map(function (t, i) { return '<p><span class="tag ' + ['c-blue', 'gold', ''][i] + '">' + t + '</span> ' + md(d.tier[i] || '') + '</p>'; }).join('') + '</div></details>';
    html += '<details class="sp-help"><summary>' + ic('clock') + 'Gợi ý chia 120 phút</summary><ul class="gr-ul" style="margin-top:8px">' + d.plan.map(function (p) { return '<li>' + md(p) + '</li>'; }).join('') + '</ul><p class="muted small">Hết giờ thì dừng, phần chưa xong được lưu để làm tiếp buổi sau.</p></details>';
    var hist = attempts.filter(function (a) { return a.day === n; }).slice().reverse();
    return html + '<div class="sec-h">Lịch sử ngày này <small class="muted">' + (hist.length ? hist.length + ' lượt' : 'chưa có') + '</small></div>' + (hist.length ? '<div class="sp-hist">' + hist.slice(0, 30).map(row).join('') + '</div>' : '');
  }

  // ---------- Lý thuyết ----------
  var VN = /[ăâđêôơưàảãáạằẳẵắặầẩẫấậèẻẽéẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵ]/i;
  // Dòng "nhãn: câu Đức. — nghĩa" → nhãn + cặp Đức–Việt có nút nghe.
  function line(t) {
    var k = t.lastIndexOf(' — '), p = [t.slice(0, k), t.slice(k + 3)]; if (k < 0 || !VN.test(p[1])) return md(t);
    var m = p[0].match(/^(.*[^:]:\s)?(.*)$/), de = m[2], pre = m[1] || '';
    if (VN.test(de) || !/\s/.test(de.trim()) || !/[a-zäöü]/i.test(de)) return md(t);
    return (pre ? md(pre) : '') + '<span class="gr-ex"><span><b lang="de">' + md(de).replace(/<\/?b>/g, '') + '</b><small>' + md(p[1]) + '</small></span>' + say(de.replace(/\*+/g, '').replace(/\s*\([^)]*\)/g, '')) + '</span>';
  }
  function blocks(b) {
    var html = '', ul = false, num = false;
    b.forEach(function (x) {
      var li = x[0] === 'l';
      if (!li && ul) { html += num ? '</ol>' : '</ul>'; ul = false; }
      if (li) { var nr = /^\d+\. /.test(x[1]); if (!ul) { num = nr; html += nr ? '<ol class="gr-ul">' : '<ul class="gr-ul">'; ul = true; } html += '<li>' + line(x[1].replace(/^\d+\. /, '')) + '</li>'; }
      else if (x[0] === 'p') html += '<p' + (/^\*\*Nhận biết/.test(x[1]) ? ' class="gr-note"' : '') + '>' + line(x[1]) + '</p>';
      else html += '<div class="gr-tw" tabindex="0" role="region" aria-label="Bảng, cuộn ngang nếu rộng"><table class="gr-t">' + x[1].map(function (r, i) {
        return '<tr>' + r.map(function (c) { var t = i ? 'td' : 'th', p = c.split('§'); return '<' + t + (c.length > 26 ? ' class="w"' : '') + '>' + md(p[0]) + (p[1] ? '<small>' + md(p[1]) + '</small>' : '') + '</' + t + '>'; }).join('') + '</tr>';
      }).join('') + '</table></div>';
    });
    return html + (ul ? (num ? '</ol>' : '</ul>') : '');
  }
  var TIER = { k: ['Cốt lõi', 'c-blue'], c: ['Củng cố', 'gold'], n: ['Nhận biết', ''] };
  function theoryPane(d, s) {
    var html = d.final ? '<p class="muted small" style="margin:0 6px 10px">Dùng sau khi đã nộp đề, để tìm nguyên nhân của câu sai.</p>' : '<p class="muted small" style="margin:0 6px 10px">Đọc <b>Cốt lõi</b> trước. <b>Củng cố</b> đọc thêm nếu còn thời gian, <b>Nhận biết</b> chỉ cần hiểu khi gặp.</p>' +
      '<div class="gr-toc">' + d.sec.map(function (x, i) { return btn('toc:' + i, (i + 1) + '. ' + esc(x.h), ''); }).join('') + btn('allopen', d.sec.every(function (x) { return x.k === 'k'; }) ? 'Thu gọn tất cả' : 'Mở tất cả', 'alt') + '</div>';
    html += d.sec.map(function (x, i) {
      return '<details class="gr-th" id="gs-' + i + '"' + (x.k === 'k' ? ' open' : '') + '><summary><b>' + esc(x.h) + '</b><span class="tag ' + TIER[x.k][1] + '">' + TIER[x.k][0] + '</span></summary>' + blocks(x.b) + '</details>';
    }).join('');
    html += '<div class="sec-h">Bẫy thường gặp</div>' + (d.trap[0].length > 1 ? '<div class="gr-traps">' + d.trap.map(function (t) {
      return '<div><p class="bad">' + ic('x') + '<span><em>Sai</em> ' + md(t[0]) + '</span></p><p class="ok">' + ic('check') + '<span><em>Đúng</em> ' + md(t[1]) + '</span></p>' + (t[2] ? '<small>' + md(t[2]) + '</small>' : '') + '</div>';
    }).join('') + '</div>' : '<ul class="gr-ul card gr-card">' + d.trap.map(function (t) { return '<li>' + md(t[0]) + '</li>'; }).join('') + '</ul>');
    html += '<details class="sp-help"><summary>' + ic('library-big') + 'Nguồn đối chiếu</summary>' + sources(d) + '</details>';
    return html + (s.confirmed ? '<p class="gr-okline">' + ic('circle-check') + 'Bạn đã xác nhận học xong phần Cốt lõi.</p>' : btn('confirm', ic('check') + (d.final ? 'Tôi đã làm xong phần chính của ngày này' : 'Tôi đã học xong phần Cốt lõi'), 'btn soft'));
  }
  function sources(d) {
    var ids = (d.src.match(/\[[SW]\d+\]/g) || []).map(function (x) { return x.slice(1, -1); }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    return '<p class="small">' + esc(d.src) + '</p><ul class="gr-ul small">' + ids.map(function (k) {
      var v = G.SOURCES[k]; if (!v) return '';
      return '<li>[' + k + '] ' + (Array.isArray(v) ? esc(v[0]) + v[1].map(function (u, i) { return ' <a href="' + esc(u) + '" target="_blank" rel="noopener">mở nguồn' + (v[1].length > 1 ? ' ' + (i + 1) : '') + '</a>'; }).join('') : esc(v)) + '</li>';
    }).join('') + '</ul>';
  }
  function topicTheory(code) { var t = G.topic(code), d = G.day(t.day); return t.sec.map(function (i) { return '<h4>' + esc(d.sec[i].h) + '</h4>' + blocks(d.sec[i].b); }).join(''); }

  // Phần đề dùng chung: lời dặn, câu tiếng Đức, nghĩa và gợi ý, mỗi thứ một dòng. Đề kiểm định không hiện nghĩa.
  function qHtml(x, done, exam) {
    var k = G.ask(x), de = x.t === 'O' ? G.chips(x.q).parts.join(' / ') : k.de, h = '<p class="gr-do">' + md(k.do) + '</p>';
    if (x.t === 'M' || x.t === 'L') h += de ? '<p class="gr-qt" lang="de">' + gap(de, done ? x.a[0] : '') + '</p>' : '';
    else if (de && !(x.t === 'O' && x.c2)) h += '<div class="gr-src' + (x.t === 'E' ? ' bad' : '') + '"><small>' + (x.t === 'E' ? ic('x') + 'Câu sai' : x.t === 'U' && /[.?!]$/.test(de) ? 'Câu gốc' : 'Từ cho sẵn') + '</small><p lang="de">' + esc(de) + '</p></div>';
    if (k.vi && (!exam || !de)) h += '<p class="gr-vi"><b>' + (x.t === 'E' ? 'Ý muốn nói:' : de ? 'Nghĩa:' : 'Ý cần nói:') + '</b> ' + esc(k.vi) + '</p>';
    if (k.hint && !done) h += '<p class="gr-vi hint"><b>Gợi ý:</b> ' + md(k.hint) + '</p>';
    return h;
  }
  // Tô đậm những từ đã đổi hoặc đổi chỗ so với câu sai.
  function changed(from, to) {
    var w = function (s) { return s.split(/\s+/).filter(Boolean); }, k = function (s) { return s.replace(/[.,!?;:]/g, ''); }, a = w(from).map(k), b = w(to), c = b.map(k), t = [], i, j, out = [];
    for (i = a.length; i >= 0; i--) { t[i] = []; for (j = c.length; j >= 0; j--) t[i][j] = i === a.length || j === c.length ? 0 : a[i] === c[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]); }
    for (i = 0, j = 0; j < c.length;) { if (i < a.length && a[i] === c[j]) { out.push(esc(b[j])); i++; j++; } else if (i < a.length && t[i + 1][j] >= t[i][j + 1]) i++; else { out.push('<b>' + esc(b[j]) + '</b>'); j++; } }
    return out.join(' ');
  }

  // ---------- Tự kiểm 4 câu ----------
  function checkPane(d, s) {
    var st = draft(d.n).chk || {}, list = G.checks(d.n), done = list.every(function (x) { return st[x.id] && st[x.id].st != null && st[x.id].st !== 2; }), sent = (s.sections.check || {}).s === 'submitted';
    var html = '<p class="muted small" style="margin:0 6px 10px">4 câu nhanh, không tính điểm. Kết quả chỉ dùng để xếp lịch ôn.</p>' + list.map(function (x, i) {
      var r = st[x.id] || {}, a = r.st != null, h = '<div class="card gr-card gr-chk"><small class="muted">Câu ' + (i + 1) + ' · ' + G.TYPES[x.t] + '</small>' + qHtml(x, a);
      if (!a) return h + '<label class="sr-only" for="ck-' + i + '">Trả lời câu ' + (i + 1) + '</label><input id="ck-' + i + '" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="' + (x.t === 'L' || x.t === 'M' ? 'Đáp án của bạn' : esc(G.ask(x).start || 'Viết cả câu')) + '" value="' + esc(r.u || '') + '"><div class="sp-prow">' + btn('ck:' + i, 'Kiểm tra', 'btn soft sm') + btn('cks:' + i, 'Xem đáp án', 'btn sec sm') + '</div></div>';
      return h + (r.u && r.st !== 2 ? '<p class="small">Bạn viết: ' + esc(r.u) + '</p>' : '') + verdict(x, r, r.st === 2 ? btn('ckv:' + i + ':1', 'Câu của tôi đúng', 'btn soft sm') + btn('ckv:' + i + ':0', 'Câu của tôi sai', 'btn sec sm') : '') + btn('th:' + x.c, 'Xem lý thuyết: ' + esc(G.TOPICS[x.c][1]), 'linkish') + '</div>';
    }).join('') + '<div class="msg" id="gd-cmsg"></div>';
    if (done && !sent) html += btn('cksend', ic('check') + 'Lưu phần tự kiểm');
    else if (sent) html += '<p class="gr-okline">' + ic('circle-check') + 'Đã lưu phần tự kiểm.</p>' + (count(st) ? btn('ckredo', ic('rotate-ccw') + 'Làm lại', 'btn sec sm') : '');
    return html + skipLine('check', s);
  }
  // Câu mẫu gần với câu của người học nhất, để chỉ ra đúng chỗ khác.
  function nearest(x, u) {
    var K = window.TWErrCore, n = function (y) { return K.diff(u, y).filter(function (w) { return w.bad; }).length + K.diff(y, u).filter(function (w) { return w.bad; }).length; };
    return x.a.reduce(function (b, y) { return n(y) < n(b) ? y : b; }, x.a[0]);
  }
  // Câu sai: chỉ gạch những từ khác câu đúng.
  function wrongHtml(u, right) { return !u || u === '(bỏ qua)' ? esc(u || '(bỏ trống)') : window.TWErrCore.mark(esc, u, right); }
  function rightOf(x, u) { return x.t === 'M' || x.t === 'L' ? x.a[0] : nearest(x, u || ''); }
  // Khối đáp án + giải thích dùng chung.
  function verdict(x, r, extra) {
    var t = r.st === 1 ? 'Đúng rồi' : r.st === 2 ? 'Chờ bạn xác nhận' : r.u ? 'Chưa đúng' : 'Đáp án';
    var many = x.a.length > 1 && x.t !== 'M' && !/_{2,}/.test(x.q) ? x.a.slice(1, 6) : x.t === 'L' ? x.a.slice(1).filter(function (y) { return !/^-/.test(y); }).slice(0, 4) : [];
    var near = r.st === 2 && r.u ? nearest(x, r.u) : '';
    return '<div class="gr-fb ' + (r.st === 1 ? 'ok' : r.st === 2 ? 'wait' : 'bad') + '" role="status"><b>' + ic(r.st === 1 ? 'check' : r.st === 2 ? 'hourglass' : 'x') + (r.ov ? (r.st === 1 ? 'Đã tính là đúng' : 'Đã tính là sai') : t) + '</b>' +
      (r.nt ? '<p>' + esc(r.nt) + '</p>' : '') + (r.st === 2 ? '<p>Câu của bạn khác câu mẫu ở <b>chỗ in đậm</b>. Khác chưa chắc là sai: xem lại chỗ đó rồi tự xác nhận, hoặc để đó nhờ AI chấm sau.</p>' + (near ? '<p class="gr-cmp"><small>Bạn viết</small><span lang="de">' + changed(near, r.u) + '</span></p><p class="gr-cmp"><small>Câu mẫu</small><span lang="de">' + changed(r.u, near) + '</span> ' + say(near) + '</p>' : '') : '') +
      (near ? '' : '<p class="gr-sol">' + ((x.t === 'M' || x.t === 'L') && G.full(x) !== x.a[0] ? '<b>' + esc(x.a[0]) + '</b> ' : '') + '<span lang="de">' + (x.t === 'E' ? changed(G.source(x), x.a[0]) : esc(G.full(x))) + '</span> ' + say(G.full(x).replace(/ – /g, '. ')) + '</p>') +
      (many.length ? '<p class="small">Cũng đúng: ' + many.map(esc).join(' · ') + '</p>' : '') + (x.e ? '<p>' + md(x.e) + '</p>' : '') + (extra ? '<div class="sp-prow">' + extra + '</div>' : '') + '</div>';
  }
  function ckSet(i, r) { var o = draft(cur.n).chk || {}, x = G.checks(cur.n)[i]; o[x.id] = Object.assign(o[x.id] || {}, r); setDraft(cur.n, { chk: o }); setSec(cur.n, 'check', 'in_progress'); renderDay(true); }
  function ckAnswer(i) {
    var v = $('ck-' + i).value; if (!v.trim()) return msg('gd-cmsg', 'err', 'Câu ' + (i + 1) + ': bạn chưa nhập đáp án.');
    var r = G.check(G.checks(cur.n)[i], v); ckSet(i, { u: v.trim().slice(0, 400), st: r.st, nt: r.note || undefined });
  }
  async function ckSend() {
    var st = draft(cur.n).chk || {}, items = G.checks(cur.n).map(function (x) { return Object.assign(x, st[x.id]); }), n = cur.n;
    try { await save(items, { day: n, kind: 'loi', source: 'app', mode: 'check', sec: 0 }); setSec(n, 'check', 'submitted'); toast('Đã lưu. Câu sai sẽ vào lịch ôn ngày mai.'); renderDay(true); }
    catch (e) { msg('gd-cmsg', 'err', 'Chưa lưu được: ' + A().err(e)); }
  }
  function skipLine(k, s) {
    var x = s.sections[k] || {}, sub = k === 'main' ? s.exSub : k === 'write' ? s.wrSub : x.s === 'submitted'; if (sub) return '';
    return x.s === 'skipped' ? '<p class="muted small gr-skip">Bạn đã bỏ qua phần này, nên app ghi là chưa kiểm chứng. Quay lại làm lúc nào cũng được.</p>' : '<p class="gr-skip">' + btn('skip:' + k, 'Bỏ qua phần này', 'linkish') + '</p>';
  }

  // ---------- Bài tập ----------
  function mainPane(d, s) {
    var n = d.n, saved = read(runKey(n), null), html = '';
    if (s.tries) html += '<div class="card gr-card gr-sum"><span><b>' + s.first + '%</b><small>lần đầu</small></span><span><b>' + s.best + '%</b><small>cao nhất</small></span><span><b>' + s.last + '%</b><small>gần nhất</small></span><span><b>' + s.tries + '</b><small>lần làm</small></span></div>';
    var used = G.seenIds(attempts), met = G.builtin(n).filter(function (x) { return used[x.id]; }).length, fresh = !met, need = Math.ceil(d.total * G.passOf(n) / 100), can = d.total - met >= need;
    html += '<div class="step"><div class="step-h"><span class="num">1</span> ' + (d.final ? 'Đề kiểm định' : 'Bộ bài chính') + ' <span class="count">' + d.total + ' câu</span></div>' +
      '<p class="muted small" style="margin:0 0 10px">' + (d.final ? 'Mục tiêu 34/40 trong khoảng 45 phút. ' + (fresh ? 'Lần đầu dùng đề mẫu.' : 'Bạn đã gặp đề mẫu, nên lần này app trộn đề khác: 12 câu A1, 12 câu A2, 16 câu B1.') : 'Mục tiêu tự làm đúng ' + need + '/' + d.total + '. ' + (fresh ? 'Trả lời xong từng câu sẽ thấy giải thích.' : 'Bạn đã gặp ' + met + '/' + d.total + ' câu, các câu đó không tính vào mục tiêu nữa. ' + (can ? 'Còn ' + (d.total - met) + ' câu mới, bộ này vẫn đủ để đạt.' : 'Làm lại để nhớ, còn muốn đạt mục tiêu thì dùng bộ mới ở dưới.'))) + '</p>' +
      (saved ? btn('resume', ic('play') + 'Làm tiếp bài đang dở (' + saved.items.filter(function (x) { return x.u != null; }).length + '/' + saved.items.length + ')') : '') +
      btn('start', ic('play') + (saved ? 'Làm lại từ đầu' : s.tries ? 'Làm lần nữa' : 'Bắt đầu'), 'btn' + (saved || (!can && !d.final) ? ' sec' : '')) + '</div>';
    cur.ctx = { slot: n, n: n, codes: d.final ? Object.keys(G.TOPICS) : d.codes, count: d.total };
    return html + aiBox(2, d.final ? 'Đề mới do AI soạn' : 'Bộ mới do AI soạn', d.final ? !fresh : !can) + skipLine('main', s);
  }
  // Khối soạn đề bằng AI, dùng cho ngày học, luyện tập cá nhân và từng chủ điểm (cur.ctx).
  var SIT = ['phỏng vấn xin việc', 'công việc', 'giao thông', 'nhà ở', 'khám bệnh', 'giấy tờ, hành chính'];
  function aiBox(num, title, openIt) {
    var c = cur.ctx, dr = draft(c.slot), ne = ctxErrs().length;
    return '<div class="step"><details class="gr-ai"' + (openIt || dr.exres ? ' open' : '') + '><summary>' + (num ? '<span class="num">' + num + '</span>' : ic('zap')) + esc(title) + ' <span class="count" id="gd-aicount">' + ctxCount() + ' câu</span></summary>' +
      '<p class="muted small" style="margin:8px 0">Mỗi lần một bộ khác nhau, tránh các câu bạn đã làm' + (ne ? ', có lồng ' + ne + ' lỗi gần đây của bạn' : '') + '.</p>' +
      '<div class="small muted gr-kl">Dạng câu</div><div class="gr-kinds" role="group" aria-label="Dạng câu">' + Object.keys(G.KINDS).map(function (x) { var on = (dr.ek || 'mix') === x; return '<button type="button" data-gr="kind:' + x + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + G.KINDS[x] + '</button>'; }).join('') + '</div>' +
      '<div class="small muted gr-kl">Độ khó</div><div class="gr-kinds" role="group" aria-label="Độ khó">' + Object.keys(G.DIFFS).map(function (x) { var on = (dr.df || 'mix') === x; return '<button type="button" data-gr="diff:' + x + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + G.DIFFS[x] + '</button>'; }).join('') + '</div>' +
      (c.n ? '' : '<div class="small muted gr-kl">Số câu</div><div class="gr-kinds" role="group" aria-label="Số câu">' + uniq([10, 20, 30, 40, c.count]).sort(function (a, b) { return a - b; }).map(function (x) { var on = ctxCount() === x; return '<button type="button" data-gr="cnt:' + x + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + x + '</button>'; }).join('') + '</div>') +
      '<label class="small muted" for="gd-topic">Tình huống (tuỳ chọn)</label><input id="gd-topic" data-no-umlaut maxlength="200" placeholder="Ví dụ: phỏng vấn xin việc" value="' + esc(dr.topic || '') + '">' +
      '<div class="gr-kinds sm" role="group" aria-label="Chọn nhanh tình huống">' + SIT.map(function (x) { return btn('sit:' + x, x, ''); }).join('') + '</div>' +
      '<ol class="sp-howto"><li>Bấm <b>Copy Prompt Bài tập</b>, dán vào Gemini, ChatGPT hoặc Claude.</li><li>Copy cả khung code AI trả về, dán vào ô dưới.</li></ol>' +
      '<div class="sp-prow">' + btn('excopy', ic('clipboard-copy') + 'Copy Prompt Bài tập', 'btn soft') + gem() + '</div>' +
      '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="gd-prompt"></pre></details>' +
      '<label class="sr-only" for="gd-exres">Kết quả AI</label><div class="clr"><textarea id="gd-exres" data-no-umlaut rows="4" placeholder="Dán kết quả AI (có ###UEBUNG### … ###ENDE###)">' + esc(dr.exres || '') + '</textarea><button type="button" class="clr-b" data-clr>Xoá</button></div>' +
      btn('exparse', ic('check') + 'Kiểm tra đề và bắt đầu') + '<div class="msg" id="gd-exmsg"></div></details></div>';
  }
  function ctxCount() { var c = cur.ctx; return c.n ? c.count : draft(c.slot).cnt || c.count; } // bài của ngày giữ đúng số câu để tính là đã nộp
  function gem() { return '<a class="btn sec" href="https://gemini.google.com/app" target="_blank" rel="noopener">Mở Gemini ' + ic('chevron-right') + '</a>'; }
  function errCode(e) { return e.item && e.item.c ? e.item.c : ''; }
  function ctxErrs() {
    var c = cur.ctx;
    return openErrs().filter(function (e) { var k = errCode(e); return k ? c.codes.indexOf(k) >= 0 : c.n ? c.n === G.N || e.day === c.n : false; }).slice(0, 8);
  }
  function exPrompt() {
    var c = cur.ctx, d = draft(c.slot), seen = G.seenIds(attempts), known = [];
    Object.keys(seen).forEach(function (id) { var x = G.item(id); if (x && c.codes.indexOf(x.c) >= 0 && known.length < 8) known.push(G.full(x)); });
    banked().slice(0, 200).forEach(function (x) { if (c.codes.indexOf(x.c) >= 0 && known.length < 8) known.push(G.full(x)); });
    return G.promptExercise(c.n, { codes: c.codes, count: ctxCount(), kind: d.ek, diff: d.df || 'mix', topic: d.topic, errors: ctxErrs(), known: known });
  }
  var pendingSet = null;
  function parseEx() {
    var c = cur.ctx, m = $('gd-exmsg'), want = ctxCount(), known = Object.assign({}, G.seenIds(attempts), nap() ? nap().known('gram', true) : {});
    var r = G.parseExercise($('gd-exres').value, c.n, { codes: c.codes, known: known, diff: draft(c.slot).df || 'mix' });
    if (!r.items.length) return msg('gd-exmsg', 'err', r.problems.join(' ') + ' Hãy bấm nút Copy ở góc khung code của AI rồi dán lại.');
    if (!r.problems.length && r.items.length >= want) return startAi(r.items);
    pendingSet = r.items; m.className = 'msg';
    m.innerHTML = esc('Dùng được ' + r.items.length + '/' + want + ' câu. ' + r.problems.join(' ') + (c.n && r.items.length < Math.ceil(c.count * 0.8) ? ' Bộ này ít câu nên không tính là đã nộp bài của ngày; có thể bảo AI soạn lại.' : '')) + ' ' + btn('exgo', 'Làm ' + r.items.length + ' câu này', 'linkish');
  }
  async function startAi(items) {
    var c = cur.ctx; pendingSet = null; setDraft(c.slot, { exres: '' });
    // Cất vào kho trước để câu chưa làm không bị mất. Lưu kho lỗi thì vẫn cho làm bài.
    if (nap()) items = await nap().keep('gram', items);
    startRun(items, c.n ? { n: c.n, source: 'ai', exam: c.n === G.N } : { source: 'ai', kind: 'loi', mode: c.codes.length === 1 ? 'topic' : 'mix', code: c.codes.length === 1 ? c.codes[0] : null, ret: cur.view });
  }

  // ---------- Làm bài ----------
  var run = null;
  // Mỗi ngày giữ riêng một bài đang dở; các phiên ôn tập dùng chung một ô.
  function runKey(n) { return 'run' + (n || 'loi'); }
  function slotOf(r) { return r.ext ? 'runnap' : runKey(r.n); }
  function saveRun() { write(slotOf(run), run); }
  var MODE = { check: 'Tự kiểm', topic: 'Luyện chủ điểm', review: 'Ôn tập theo lịch', mix: 'Luyện trộn', fix: 'Sửa lại câu sai', satz: 'Viết câu' };
  function startRun(items, o) {
    if (!items.length) return;
    var seen = G.seenIds(attempts);
    run = { v: G.VERSION, n: o.n || null, kind: o.kind || 'ueben', mode: o.mode || '', source: o.source || 'app', exam: !!o.exam, code: o.code || null, ret: o.ret || '', ext: o.ext || '', t: o.title || '', i: 0, sec: 0, items: items.map(function (x) {
      var it = { id: G.idOf(x), t: x.t, c: x.c || '', d: x.d, q: x.q, a: x.a, e: x.e || '' };
      ['i', 'v', 's', 'w', 'do', 'bid'].forEach(function (k) { if (x[k]) it[k] = x[k]; });
      if (x.o) it.o = G.shuffle(x.o);
      if (o.ext ? x.old : seen[it.id]) it.old = true;
      if (x.t === 'O') deal(it);
      return it;
    }) };
    if (run.kind === 'ueben') setSec(run.n, 'main', 'in_progress');
    saveRun(); openRun();
  }
  function deal(it) {
    var c = G.chips(it.q).parts, t = 0, s;
    do { s = G.shuffle(c); } while (++t < 8 && it.a.some(function (y) { return G.loose(y) === G.loose(s.join(' ')); }));
    it.c2 = s; it.p = [];
  }
  function resume(n, key) {
    run = read(key || runKey(n), null); if (!run) return false;
    // Bài dở lưu từ phiên bản trước: bổ sung mã câu, giữ nguyên kết quả đã trả lời.
    var seen = G.seenIds(attempts);
    run.items.forEach(function (x) {
      if (!x.id) { x.id = G.idOf(x); var k = G.item(x.id); x.c2 = Array.isArray(x.c) ? x.c : x.c2; x.c = k ? k.c : ''; if (seen[x.id]) x.old = true; if (x.u != null) { x.st = x.ok ? 1 : 0; if (!x.u) x.h = 1; } }
      if (x.t === 'O' && !x.c2) deal(x); if (x.t === 'O' && !x.p) x.p = [];
    });
    openRun(); return true;
  }
  function openRun() { cur.help = false; show('gr-run-view'); renderQ(); }
  function clock() { if (run && run.exam && $('gq-time')) $('gq-time').textContent = Math.floor(run.sec / 60) + ':' + two(run.sec % 60) + ' / 45 phút'; }
  function gap(q, fill) { return esc(q).replace(/_{2,}/, '<span class="gr-gap">' + (fill ? esc(fill.replace(/^-/, '')) : '&nbsp;<span class="sr-only">chỗ trống</span>') + '</span>'); }
  function title() { return run.t ? run.t : run.kind === 'ueben' ? 'Ngày ' + run.n + ' · ' + (run.exam ? 'Đề kiểm định' : 'Bài tập') : MODE[run.mode] || 'Luyện tập'; }
  function renderQ() {
    if (run.done) return renderSubmit();
    var it = run.items[run.i], total = run.items.length, answered = !run.exam && it.st != null, n = run.items.filter(function (x) { return x.u; }).length;
    $('gq-title').textContent = title();
    $('gq-count').textContent = 'Câu ' + (run.i + 1) + '/' + total;
    $('gq-bar').style.width = Math.round((run.exam ? n : run.i + (answered ? 1 : 0)) / total * 100) + '%';
    var tp = run.ext ? { vi: [nap().topicName(run.ext, it.c), it.w].filter(Boolean).join(' · ') } : it.c ? G.topic(it.c) : null;
    if (run.ext && !answered && it.t !== 'O' && it.t !== 'E') tp.vi = nap().topicName(run.ext, it.c); // chưa trả lời thì không lộ từ cần điền
    var html = '<div class="gr-q"><small class="muted">' + G.TYPES[it.t] + (tp && !run.exam && (answered || run.kind === 'loi') ? ' · ' + esc(tp.vi) : '') + (it.s ? ' · ' + G.DIFFS[it.s] : '') + (it.old ? ' · <b>câu cũ</b>' : '') + (run.exam ? '<span id="gq-time" class="gr-time"></span>' : '') + '</small>';
    html += qHtml(it, answered, run.exam);
    if (it.t === 'M') html += '<div class="gr-opts" role="group" aria-label="Các phương án">' + it.o.map(function (o, i) {
      var good = answered && G.check(it, o).ok, mine = o === it.u, cl = answered ? (good ? 'ok' : mine ? 'bad' : '') : mine ? 'on' : '';
      return '<button type="button" class="gr-opt ' + cl + '" data-gr="opt:' + i + '"' + (answered ? ' disabled' : '') + (run.exam ? ' aria-pressed="' + mine + '"' : '') + '>' + esc(o) + (good ? '<span>' + ic('check') + 'Đúng</span>' : answered && mine ? '<span>' + ic('x') + 'Bạn chọn</span>' : '') + '</button>';
    }).join('') + '</div>';
    else if (it.t === 'O') {
      var end = G.chips(it.q).end;
      html += '<div class="gr-build">' + (answered ? '<span class="gr-line">' + esc(it.u || '(bỏ qua)') + '</span>' : (it.p.length ? it.p.map(function (k, j) { return btn('un:' + j, esc(it.c2[k]), 'gr-chip on'); }).join('') : '<span class="muted">Chạm từng thẻ theo đúng thứ tự</span>') + '<b class="gr-end">' + end + '</b>') + '</div>';
      if (!answered) html += '<div class="gr-chips">' + it.c2.map(function (w, i) { return '<button type="button" class="gr-chip" data-gr="pick:' + i + '"' + (it.p.indexOf(i) >= 0 ? ' disabled' : '') + '>' + esc(w) + '</button>'; }).join('') + '</div>';
    } else if (!(answered && !it.u)) html += '<label class="' + (it.t === 'L' ? 'sr-only' : 'gr-lab') + '" for="gq-in">' + (it.t === 'E' && !answered ? 'Sửa ngay trong ô này' : it.t === 'L' ? 'Đáp án của bạn' : 'Câu của bạn') + '</label>' + (it.t === 'L' ? '<input id="gq-in" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Đáp án của bạn" value="' + esc(it.u || '') + '"' + (answered ? ' readonly' : '') + '>'
      : '<textarea id="gq-in" rows="3" autocapitalize="sentences" autocomplete="off" spellcheck="false" placeholder="' + esc(G.ask(it).start || 'Viết cả câu, nhớ dấu phẩy nếu câu cần') + '"' + (answered ? ' readonly' : '') + '>' + esc(it.u || (it.t === 'E' ? G.source(it) : '')) + '</textarea>');
    html += '</div>';
    if (answered) html += verdict(it, it, it.st === 2 ? btn('ov:1', 'Câu của tôi đúng', 'btn soft sm') + btn('ov:0', 'Câu của tôi sai', 'btn sec sm') : it.st === 0 && it.u && !it.ov && !it.nt && it.t !== 'M' && (it.t !== 'L' || run.source === 'ai' || it.bid) ? btn('ov:1', 'Câu của tôi cũng đúng? Tính là đúng', 'linkish') : '');
    if (!run.exam && it.c && !run.ext) html += '<div class="gr-helpbox">' + btn('help', ic('book-open') + (cur.help ? 'Đóng lý thuyết' : 'Xem lý thuyết' + (answered || it.h ? '' : ' (câu này sẽ ghi là có hỗ trợ)')), 'linkish') + (cur.help ? '<div class="gr-th in">' + topicTheory(it.c) + '</div>' : '') + '</div>';
    html += '<div class="msg" id="gq-msg"></div><div class="gr-foot">';
    if (run.exam) html += '<div class="sp-prow">' + (run.i ? btn('exprev', ic('chevron-left') + 'Câu trước', 'btn sec') : '') + btn('exnext', run.i + 1 < total ? 'Câu tiếp' + ic('chevron-right') : 'Xem lại và nộp') + '</div><div class="gr-dots" role="group" aria-label="Đi tới câu">' + run.items.map(function (x, i) { return '<button type="button" data-gr="exgoto:' + i + '" class="' + (x.u ? 'a ' : '') + (i === run.i ? 'on' : '') + '" aria-label="Câu ' + (i + 1) + (x.u ? ', đã trả lời' : ', còn trống') + '">' + (i + 1) + '</button>'; }).join('') + '</div>';
    else html += answered ? '<button type="button" class="btn" id="gq-next" data-gr="next">' + (run.i + 1 < total ? 'Câu tiếp' : 'Nộp bài và xem kết quả') + '</button>' : (it.t === 'M' ? '' : btn('submit', 'Kiểm tra')) + btn('skipq', 'Không biết, xem đáp án', 'btn sec');
    if (it.bid && !run.exam) html += btn('dropq', ic('x') + 'Câu này sai hoặc khó hiểu? Bỏ khỏi bài', 'linkish gr-drop');
    $('gq-body').innerHTML = html + '</div>'; clock();
    if (!answered && $('gq-in') && !cur.help) { var box = $('gq-in'); box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length); }
    else if (answered && $('gq-next')) $('gq-next').focus({ preventScroll: true });
  }
  function built(it) { return it.p.map(function (i) { return it.c2[i]; }).join(' ') + G.chips(it.q).end; }
  function answer(val) {
    var it = run.items[run.i]; if (it.st != null) return;
    var r = G.check(it, val);
    it.u = String(val || '').trim().slice(0, 500); it.st = r.st; if (r.note) it.nt = r.note; if (!it.u) it.h = 1;
    saveRun(); window.TWUi.haptic(r.ok ? 'ok' : 'bad'); renderQ();
  }
  // Ô sửa lỗi điền sẵn câu sai: để nguyên thì coi như chưa trả lời.
  function same(it, v) { return it.t === 'E' && v.replace(/\s+/g, ' ').trim() === G.source(it); }
  function submit() {
    var it = run.items[run.i], v = it.t === 'O' ? built(it) : $('gq-in') ? $('gq-in').value : '';
    if (it.t === 'O' ? it.p.length < it.c2.length : !v.trim()) return msg('gq-msg', 'err', it.t === 'O' ? 'Hãy dùng hết các thẻ từ.' : 'Bạn chưa nhập đáp án.');
    if (same(it, v)) return msg('gq-msg', 'err', 'Câu trong ô vẫn là câu sai ban đầu. Hãy sửa chỗ sai rồi bấm Kiểm tra.');
    answer(v);
  }
  // Đề kiểm định: chỉ ghi câu trả lời, chưa chấm.
  function keepExam() { var it = run.items[run.i]; if (it.t !== 'M' && it.t !== 'O' && $('gq-in')) it.u = same(it, $('gq-in').value) ? '' : $('gq-in').value.trim().slice(0, 500); if (it.t === 'O') it.u = it.p.length === it.c2.length ? built(it) : ''; saveRun(); }
  function goExam(i) { if (!run.done) keepExam(); run.done = i >= run.items.length; if (!run.done) run.i = i; saveRun(); renderQ(); window.scrollTo(0, 0); }
  function renderSubmit() {
    var blank = run.items.map(function (x, i) { return x.u ? 0 : i + 1; }).filter(Boolean);
    $('gq-count').textContent = 'Xem lại trước khi nộp';
    $('gq-body').innerHTML = '<div class="card gr-card"><h3>' + (blank.length ? 'Còn ' + blank.length + ' câu trống' : 'Bạn đã trả lời đủ ' + run.items.length + ' câu') + '</h3><p>' + (blank.length ? 'Câu trống khi nộp tính là sai. Chạm số để quay lại làm.' : 'Nộp bài để xem điểm và giải thích.') + '</p>' +
      (blank.length ? '<div class="gr-dots">' + blank.map(function (i) { return btn('exgoto:' + (i - 1), String(i), ''); }).join('') + '</div>' : '') + '</div><div class="msg" id="gq-msg"></div><div class="gr-foot">' + '<button type="button" class="btn" id="gq-next" data-gr="next">Nộp bài</button>' + btn('exgoto:' + run.i, 'Quay lại làm tiếp', 'btn sec') + '</div>';
  }
  async function next() {
    cur.help = false;
    if (!run.exam && run.i + 1 < run.items.length) { run.i++; saveRun(); renderQ(); window.scrollTo(0, 0); return; }
    var b = $('gq-next'); b.disabled = true; msg('gq-msg', '', 'Đang lưu…');
    if (run.exam) run.items.forEach(function (x) { if (x.st == null) { var r = G.check(x, x.u || ''); x.st = r.st; if (r.note) x.nt = r.note; } });
    try { await finish(); }
    catch (e) { b.disabled = false; msg('gq-msg', 'err', 'Chưa lưu được: ' + A().err(e) + ' Bài làm vẫn còn trên máy, bấm lại để thử lần nữa.'); }
  }
  // Ghi một lượt làm bài. Trả về dòng đã lưu.
  function slim(x) {
    var o = { id: x.id, t: x.t, c: x.c, d: x.d, q: x.q, a: x.a, e: x.e, u: x.u || '', st: x.st, ok: x.st === 1 };
    ['i', 'o', 'v', 'ov', 'h', 'old', 'nt', 'ai', 's', 'bid'].forEach(function (k) { if (x[k]) o[k] = x[k]; }); return o;
  }
  function traceOf(items) { return items.map(function (x) { return [x.id, x.c, x.st, (x.h ? G.HELP : 0) | (x.old ? G.SEEN : 0) | (x.ov ? G.SELF : 0)]; }); }
  function tally(items) { var ok = items.filter(function (x) { return x.st === 1; }).length, p = items.filter(function (x) { return x.st === 2; }).length; return { ok: ok, pend: p, score: G.pct(ok, items.length - p), bad: items.length - ok - p }; }
  async function save(items, o) {
    var list = items.map(slim), t = tally(list);
    var ins = await db().from('grammar_attempts').insert({ day: o.day, kind: o.kind, source: o.source, correct: t.ok, total: list.length, score: t.score, seconds: Math.min(86400, o.sec || 0), items: list,
      feedback: { v: G.VERSION, mode: o.mode || null, tr: traceOf(list), pend: t.pend }, error_count: t.bad }).select(ROW).single();
    if (ins.error) throw ins.error;
    var row1 = brief(ins.data); attempts.push(row1); return row1;
  }
  // Bỏ câu AI soạn sai: ẩn khỏi kho, không tính điểm.
  async function dropQ(b) {
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.innerHTML = ic('x') + 'Chạm lần nữa để bỏ câu này, không tính điểm'; return; }
    b.disabled = true; var it = run.items[run.i];
    if (!await nap().hide(it.bid)) { b.disabled = false; return; }
    run.items.splice(run.i, 1); cur.help = false; toast('Đã bỏ câu này, app sẽ không hỏi lại');
    if (!run.items.length) { var r = run; write(slotOf(run), null); run = null; return r.ext || r.ret === 'nap' ? nap().open(r.ext || 'gram') : openPrac(); }
    if (run.i >= run.items.length) { run.i = run.items.length - 1; if (run.items[run.i].st != null) { saveRun(); renderQ(); return; } }
    saveRun(); renderQ();
  }
  async function finish() {
    if (run.ext) { var done = run; await nap().finish(done); write(slotOf(done), null); run = null; return; }
    var items = run.items;
    if (!run.id) { var a = await save(items, { day: run.kind === 'ueben' ? run.n : null, kind: run.kind, source: run.source, mode: run.mode, sec: run.sec }); run.id = a.id; saveRun(); }
    var id = run.id, fx = await book(id, items), att = attempts.filter(function (x) { return x.id === id; })[0], from = { ret: run.ret, code: run.code };
    write(runKey(run.n), null); if (nap()) nap().saved(id, items); // cập nhật kho câu hỏi AI và lịch ôn từng câu
    if (att.kind === 'ueben' && G.counts(att)) setSec(att.day, 'main', 'submitted');
    run = null; flush();
    showResult(Object.assign({}, att, { items: items.map(slim) }), { fixed: fx, from: from });
  }
  // Sổ lỗi: câu sai mới thì thêm (không lặp câu đang có), câu cũ nay làm đúng thì đánh dấu đã sửa.
  async function book(id, items) {
    var known = {}, warn = ''; openErrs().forEach(function (e) { if (e.item && e.item.q) known[G.key(e.item)] = e; });
    var add = items.filter(function (x) { return x.st === 0 && x.d && !known[G.key(x)]; }).map(function (x) {
      var it = { id: x.id, t: x.t, c: x.c, d: x.d, q: x.q, a: x.a, e: x.e }; if (x.o) it.o = x.o; if (x.i) it.i = x.i; if (x.v) it.v = x.v; if (x.bid) it.bid = x.bid;
      return { attempt_id: id, day: x.d, item: it, wrong: (x.u || '(bỏ qua)').slice(0, 600), correct: G.full(x).slice(0, 600), note: (x.e || '').slice(0, 1000) || null };
    });
    var fixed = items.filter(function (x) { return x.st === 1 && !x.ov && !x.h && known[G.key(x)]; }).map(function (x) { return known[G.key(x)].id; });
    if (add.length) { var r1 = await db().from('grammar_errors').insert(add).select('*'); if (r1.error) warn = A().err(r1.error); else errs = (r1.data || []).concat(errs); }
    if (fixed.length) { var r2 = await db().from('grammar_errors').update({ fixed: true }).in('id', fixed); if (r2.error) warn = A().err(r2.error); else errs.forEach(function (e) { if (fixed.indexOf(e.id) >= 0) e.fixed = true; }); }
    if (warn) toast('Đã lưu điểm, nhưng chưa lưu được Sổ lỗi: ' + warn);
    return fixed.length;
  }

  // ---------- Vận dụng: viết / nói, AI chấm hoặc tự chấm ----------
  // u: { slot, n, kind, mode, codes, task, taskVi, req, speak, resKey, textKey }
  function useCtx() {
    if (visibleView() === 'gr-topic-view') { var t = G.topic(cur.code); return { slot: 'tp:' + t.code, n: null, kind: 'loi', mode: 'satz', codes: [t.code], req: [], textKey: 'text', resKey: 'gj', secKey: null,
      task: 'Schreiben Sie 4–6 eigene Sätze aus Ihrem Alltag oder Ihrer Arbeit und benutzen Sie dabei diese Struktur: ' + t.de + '.', taskVi: 'Viết 4–6 câu về đời sống hoặc công việc của bạn, câu nào cũng dùng cấu trúc này.' }; }
    var d = G.day(cur.n), sp = d.final && draft(cur.n).kind === 'sprechen';
    return { slot: cur.n, n: cur.n, kind: sp ? 'sprechen' : 'schreiben', mode: null, speak: sp, codes: d.final ? Object.keys(G.TOPICS) : d.codes, req: sp ? d.speakReq : d.req, task: sp ? d.speak : d.task, taskVi: sp ? d.speakVi : d.taskVi, after: sp ? '' : d.after, textKey: sp ? 'said' : 'text', resKey: sp ? 'gjS' : 'gj', secKey: sp ? 'speak' : 'write' };
  }
  function usePane(d, s) {
    var dr = draft(d.n), sp = d.final && dr.kind === 'sprechen';
    return (d.final ? '<div class="segc">' + btn('wk:schreiben', 'Viết email', sp ? '' : 'on') + btn('wk:sprechen', 'Nói 2 phút', sp ? 'on' : '') + '</div>' : '') + useBox(s) + (d.final && sp ? '' : skipLine('write', s));
  }
  function useBox(s) {
    var u = useCtx(), dr = draft(u.slot), sec = s && u.secKey ? s.sections[u.secKey] || {} : {}, sent = sec.s === 'submitted' && sec.text, val = dr[u.textKey] != null ? dr[u.textKey] : sent && !sec.graded ? sec.text : '';
    var self = dr[u.resKey + 'self'] || { uses: [], req: {} };
    var html = '<div class="step"><div class="step-h"><span class="num">1</span> ' + (u.speak ? 'Nói' : 'Viết') + ' <span class="count" id="gd-wc"></span></div>' +
      '<p class="sp-de" lang="de">' + esc(u.task) + ' ' + say(u.task) + '</p><p class="sp-vi">' + esc(u.taskVi) + '</p>' +
      (u.req.length ? '<b class="small">Ý bắt buộc</b><ul class="gr-ul small">' + u.req.map(function (r) { return '<li>' + esc(r[1]) + '</li>'; }).join('') + '</ul><p class="muted small">Đạt mục tiêu khi đủ ý, từ ' + G.MIN_USES + ' lượt dùng cấu trúc thuộc ít nhất ' + G.MIN_GROUPS + ' nhóm, đúng 80%.</p>' : '<p class="muted small">Từ 3 lượt dùng đúng là một phần bằng chứng để chủ điểm này được tính Đã thành thạo.</p>') +
      (u.speak ? '<p class="muted small">Gõ hoặc đọc chính tả đúng những gì bạn nói, kể cả chỗ sai. App chỉ chấm ngữ pháp của lời nói, không chấm phát âm hay thời lượng. Muốn AI nghe trực tiếp thì để trống ô này và đính kèm file ghi âm cùng prompt.</p>' : '') +
      '<label class="sr-only" for="gd-text">Bài của bạn</label><textarea id="gd-text" rows="7" maxlength="8000" placeholder="' + (u.speak ? 'Lời bạn đã nói…' : 'Viết bằng tiếng Đức. Cứ viết, sai sẽ được sửa.') + '">' + esc(val) + '</textarea>' +
      (u.after ? '<p class="small"><b>Sau khi viết:</b> ' + esc(u.after) + '</p>' : '') +
      (u.secKey ? btn('hand', 'Nộp bài, chấm sau', 'btn sec sm') + (sent ? '<p class="muted small">Đã nộp ' + fmtDate(sec.at) + (sec.graded ? '.' : ', chưa chấm.') + '</p>' : '') : '') + '</div>' +
      '<div class="step"><div class="step-h"><span class="num">2</span> Nhờ AI chấm</div><div class="sp-prow">' + btn('gcopy', ic('clipboard-copy') + 'Copy Prompt Chấm', 'btn soft') + gem() + '</div>' +
      '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="gd-gprompt"></pre></details>' +
      '<label class="sr-only" for="gd-gres">Kết quả chấm của AI</label><div class="clr"><textarea id="gd-gres" data-no-umlaut rows="4" placeholder="Dán khối JSON AI trả về { … }">' + esc(dr[u.resKey] || '') + '</textarea><button type="button" class="clr-b" data-clr>Xoá</button></div>' +
      btn('grade', ic('check') + 'Tính điểm và lưu') + '<div class="msg" id="gd-gmsg"></div></div>';
    // Không dùng AI: tự chấm, mỗi lượt phải có trích dẫn thật trong bài.
    html += '<details class="sp-help" id="gd-self"' + (self.uses.length ? ' open' : '') + '><summary>' + ic('square-pen') + 'Không dùng AI? Tự chấm có trích dẫn</summary><p class="muted small" style="margin:8px 0">Chép một đoạn trong bài có dùng cấu trúc, chọn chủ điểm rồi đánh dấu đúng hay sai.</p>' +
      self.uses.map(function (x, i) { return '<div class="gr-use ' + (x.ok ? 'ok' : 'bad') + '">' + ic(x.ok ? 'check' : 'x') + '<span>' + esc(x.q) + '<small>' + esc(x.s) + (x.fix ? ' → ' + esc(x.fix) : '') + '</small></span>' + btn('selfdel:' + i, ic('trash-2') + '<span class="sr-only">Xoá lượt này</span>', 'icon-round') + '</div>'; }).join('') +
      '<label class="small" for="gs-q">Đoạn trích</label><input id="gs-q" type="text" maxlength="300" autocomplete="off">' +
      '<label class="small" for="gs-c">Chủ điểm</label><select id="gs-c">' + u.codes.map(function (c) { return '<option value="' + c + '">' + esc(G.TOPICS[c][1]) + ' (' + G.level(c) + ')</option>'; }).join('') + '</select>' +
      '<label class="small" for="gs-f">Câu sửa (nếu sai)</label><input id="gs-f" type="text" maxlength="600" autocomplete="off">' +
      '<div class="sp-prow">' + btn('selfadd:1', ic('check') + 'Thêm: dùng đúng', 'btn soft sm') + btn('selfadd:0', ic('x') + 'Thêm: dùng sai', 'btn sec sm') + '</div>' +
      u.req.map(function (r, i) { return '<label class="gr-cb"><input type="checkbox" data-self-req="' + i + '"' + (self.req[i] ? ' checked' : '') + '> ' + esc(r[1]) + '</label>'; }).join('') +
      btn('selfsave', 'Lưu bài tự chấm', 'btn') + '<div class="msg" id="gd-smsg"></div></details>';
    return html;
  }
  function gradePrompt() { var u = useCtx(); return G.promptGrade({ codes: u.codes, task: u.task, req: u.req, speak: u.speak }, $('gd-text').value); }
  function handIn() {
    var u = useCtx(), t = $('gd-text').value.trim(); if (!t) return msg('gd-gmsg', 'err', 'Hãy viết bài trước rồi nộp.');
    setSec(u.n, u.secKey, 'submitted', { text: t.slice(0, 8000) }); toast('Đã nộp. Bạn chấm lúc nào cũng được.'); renderDay(true);
  }
  async function storeUse(r, body, grader, box) {
    var u = useCtx(), uses = r.uses.concat(r.pend), ok = r.uses.filter(function (x) { return x.ok; }).length;
    var tr = r.uses.map(function (x) { return ['', x.c, x.ok ? 1 : 0, G.USE]; }).concat(r.pend.map(function (x) { return ['', x.c, 2, G.USE]; }));
    var fb = { v: G.VERSION, mode: u.mode, tr: tr, pend: r.pend.length, rq: r.req.every(function (x) { return x.ok === true; }), req: r.req, strengths: r.strengths, tips: r.tips, improved: r.improved, errors: r.outside, problems: r.problems, grader: grader };
    var ins = await db().from('grammar_attempts').insert({ day: u.n, kind: u.kind, source: grader === 'ai' ? 'ai' : 'app', correct: ok, total: uses.length, score: G.pct(ok, r.uses.length), items: uses, body: body.slice(0, 20000), feedback: fb, error_count: r.uses.length - ok + r.outside.length }).select(ROW).single();
    if (ins.error) throw ins.error;
    var row2 = brief(ins.data); attempts.push(row2);
    var day = u.n || G.topic(cur.code).day, rows = r.uses.filter(function (x) { return !x.ok; }).map(function (x) { return { attempt_id: ins.data.id, day: day, code: null, item: { c: x.c }, wrong: x.q, correct: x.fix || null, note: x.why || null }; })
      .concat(r.outside.map(function (e) { return { attempt_id: ins.data.id, day: day, code: 'ANDERE', item: null, wrong: e.wrong, correct: e.correct || null, note: e.note || null }; }));
    if (rows.length) { var er = await db().from('grammar_errors').insert(rows).select('*'); if (er.error) toast('Đã lưu điểm, nhưng chưa lưu được Sổ lỗi: ' + A().err(er.error)); else errs = (er.data || []).concat(errs); }
    var o = {}; o[u.textKey] = null; o[u.resKey] = ''; o[u.resKey + 'self'] = null; setDraft(u.slot, o);
    if (u.secKey) setSec(u.n, u.secKey, 'submitted', { text: body.slice(0, 8000), graded: true });
    flush();
    showResult(Object.assign({}, row2, { items: uses, body: body, feedback: fb }), { from: { ret: 'gr-topic-view', code: cur.code } });
  }
  async function grade(b) {
    var u = useCtx(), body = $('gd-text').value.trim(), raw = $('gd-gres').value;
    if (!raw.trim()) return msg('gd-gmsg', 'err', 'Hãy dán kết quả của AI vào ô trên.');
    if (!u.speak && !body) return msg('gd-gmsg', 'err', 'Ô bài viết đang trống. App cần bài của bạn để đối chiếu trích dẫn.');
    var r = G.parseGrade(raw, { text: body, codes: u.codes, req: u.req });
    if (r.error) return msg('gd-gmsg', 'err', r.error + ' Hãy bấm nút Copy ở góc khung code của AI rồi dán lại, hoặc bảo AI: "Gib nur gültiges JSON aus."');
    b.disabled = true; msg('gd-gmsg', '', 'Đang lưu…');
    try { await storeUse(r, body || r.transcript, 'ai'); }
    catch (e) { b.disabled = false; msg('gd-gmsg', 'err', 'Chưa lưu được: ' + A().err(e) + ' Bài vẫn còn ở đây, bấm lại để thử.'); }
  }
  function selfDraft(f) { var u = useCtx(), k = u.resKey + 'self', s = draft(u.slot)[k] || { uses: [], req: {} }; f(s, u); var o = {}; o[k] = s; setDraft(u.slot, o); return s; }
  function selfAdd(ok) {
    var q = $('gs-q').value.trim(), c = $('gs-c').value, fix = $('gs-f').value.trim(), body = $('gd-text').value;
    if (!q || !G.quoted(body, q)) return msg('gd-smsg', 'err', 'Đoạn trích phải có đúng như trong bài của bạn.');
    selfDraft(function (s) { var x = { q: q, c: c, s: G.TOPICS[c][1], ok: ok }; if (fix && !ok) x.fix = fix; if (!s.uses.some(function (y) { return y.c === c && G.loose(y.q) === G.loose(q); })) s.uses.push(x); });
    redraw();
  }
  function redraw() { if (visibleView() === 'gr-topic-view') renderTopic(true); else renderDay(true); }
  async function selfSave(b) {
    var u = useCtx(), body = $('gd-text').value.trim(), s = draft(u.slot)[u.resKey + 'self'] || { uses: [], req: {} };
    if (!s.uses.length) return msg('gd-smsg', 'err', 'Hãy thêm ít nhất một lượt.');
    if (s.uses.some(function (x) { return !G.quoted(body, x.q); })) return msg('gd-smsg', 'err', 'Có đoạn trích không còn trong bài. Xoá lượt đó rồi thêm lại.');
    b.disabled = true;
    try { await storeUse({ uses: s.uses, pend: [], req: u.req.map(function (r, i) { return { t: r[1], ok: !!s.req[i] }; }), outside: [], strengths: '', tips: '', improved: '', problems: [] }, body, 'self'); }
    catch (e) { b.disabled = false; msg('gd-smsg', 'err', 'Chưa lưu được: ' + A().err(e)); }
  }

  // ---------- Kết quả ----------
  var KIND = { ueben: 'Bài tập', schreiben: 'Viết', sprechen: 'Nói', loi: 'Luyện tập' };
  function name(a) { return a.kind === 'loi' ? MODE[a.mode] || 'Sửa lại câu sai' : a.kind === 'ueben' && a.day === G.N ? 'Đề kiểm định' : KIND[a.kind]; }
  function good(a) { return a.mode === 'satz' || a.mode === 'check' ? a.correct * 100 >= G.PASS * a.total : G.reached(a); }
  function row(a) {
    return '<button type="button" class="sp-hrow" data-gr="att:' + a.id + '"><span class="sp-hs ' + (good(a) ? 'ok' : '') + '">' + a.score + '%</span><span><b>' + name(a) + (a.source === 'ai' && !G.isText(a) ? ' · bộ AI' : '') + '</b><small>' + fmtDate(a.created_at) + ' · ' + a.correct + '/' + (a.total - (a.pend || 0)) + (G.isText(a) ? ' lượt đúng' : ' câu') + (a.pend ? ' · ' + a.pend + ' chờ chấm' : '') + '</small></span>' + ic('chevron-right') + '</button>';
  }
  async function openAttempt(id) {
    var r = await db().from('grammar_attempts').select('*').eq('id', id).single();
    if (r.error) return toast(A().err(r.error));
    var a = attempts.filter(function (x) { return x.id === id; })[0] || {}, d = r.data;
    if (!d.feedback || !d.feedback.v) (d.items || []).forEach(function (x) { if (x.t) { x.id = x.id || G.idOf(x); x.st = x.ok ? 1 : 0; } }); // bài cũ: giữ kết quả đã chấm
    showResult(Object.assign({}, a, d), {});
  }
  function showResult(a, ctx) {
    cur.att = a; cur.from = ctx.from || cur.from || {}; if (a.day) cur.n = a.day;
    show('gr-result-view'); renderResult(ctx);
  }
  function renderResult(ctx) {
    ctx = ctx || {};
    var a = cur.att, ex = !G.isText(a), ok = good(a), fb = a.feedback || {}, st = stats(), s = a.day ? st.days[a.day] : null, pend = a.pend || 0, graded = a.total - pend, note = '';
    $('gx-sub').textContent = (a.day ? 'Ngày ' + a.day + ' · ' : '') + name(a) + ' · ' + fmtDate(a.created_at);
    var tr = a.tr || [], ind = tr.filter(function (r) { return r[2] === 1 && !(r[3] & 3); }).length, help = tr.filter(function (r) { return r[3] & 1; }).length, old = tr.filter(function (r) { return (r[3] & 2) && !(r[3] & 1); }).length;
    if (pend) note = 'Điểm tạm trên ' + graded + ' câu đã chấm. Xác nhận ' + pend + ' chỗ còn chờ để có kết quả cuối.';
    else if (a.kind === 'ueben') note = ok ? 'Bạn đạt mục tiêu của phần bài tập.' : !G.counts(a) ? 'Bộ này ít câu hơn yêu cầu nên chỉ tính là luyện thêm.' : a.v && a.correct * 100 >= G.passOf(a.day) * a.total ? 'Bạn làm đúng nhiều, nhưng mục tiêu chỉ tính câu mới và tự làm, không mở lý thuyết hay đáp án.' : 'Mục tiêu là ' + Math.ceil(a.total * G.passOf(a.day) / 100) + '/' + a.total + ' câu. Bạn vẫn đi tiếp ngày sau được, câu sai đã vào lịch ôn.';
    else if (ex) note = ctx.fixed ? 'Đã sửa được ' + ctx.fixed + ' lỗi trong Sổ lỗi.' : a.mode === 'fix' ? 'Làm lại không thay đổi điểm lần đầu.' : 'Lịch ôn của các chủ điểm đã được cập nhật.';
    else if (a.mode === 'satz') note = 'Mỗi lượt dùng đúng là một bằng chứng cho chủ điểm này.';
    else {
      var gr = G.groups(a), miss = (fb.req || []).filter(function (r) { return r.ok !== true; }).length;
      note = ok ? 'Đủ ý và dùng cấu trúc đúng từ 80%.' : a.v ? [a.total < G.MIN_USES || gr < G.MIN_GROUPS ? 'Chưa đủ độ bao phủ: ' + a.total + ' lượt, ' + gr + ' nhóm (cần ' + G.MIN_USES + ' lượt, ' + G.MIN_GROUPS + ' nhóm).' : '', miss ? 'Thiếu ' + miss + ' ý bắt buộc.' : '', a.correct * 100 < G.PASS * a.total ? 'Cần dùng đúng từ 80%.' : ''].filter(Boolean).join(' ') : 'Cần từ ' + G.MIN_USES + ' lượt dùng cấu trúc, đúng 80%.';
    }
    var label = pend ? 'Chờ chấm ' + pend : a.kind === 'loi' ? 'Kết quả' : ok ? 'Đạt mục tiêu' : 'Chưa đạt mục tiêu';
    var html = '<div class="sp-score ' + (ok ? 'ok' : 'lo') + '"><div class="sp-ring" style="--p:' + a.score + '"><b>' + a.score + '%</b></div><div><b class="sp-pass">' + label + ' <small>' + a.correct + '/' + graded + (ex ? ' câu đúng' : ' lượt dùng đúng') + '</small></b>' + (a.kind === 'ueben' && a.v ? '<p class="gr-own">Tự làm đúng <b>' + ind + '/' + a.total + '</b> · mục tiêu ' + Math.ceil(a.total * G.passOf(a.day) / 100) + '</p>' : '') + '<p class="small" style="margin:6px 0 0">' + esc(note) + '</p>' +
      (ex && a.v && (help || old) ? '<p class="muted small" style="margin:2px 0 0">' + [help ? help + ' câu có hỗ trợ' : '', old ? old + ' câu đã gặp trước đó' : ''].filter(Boolean).join(', ') + ' nên không tính là tự làm.</p>' : '') + (a.seconds >= 60 ? '<p class="muted small" style="margin:2px 0 0">Thời gian làm: ' + fmtMin(a.seconds) + '</p>' : '') + '</div></div>';
    if (a.kind === 'ueben' && a.day === G.N && a.v) {
      var lv = G.byLevel(tr);
      html += '<div class="sec-h">Điểm theo trình độ</div><div class="card gr-card">' + Object.keys(lv).map(function (k) { var x = lv[k], p = G.pct(x[0], x[1]); return x[1] ? '<div class="gr-ph"><span>' + k + '</span><i><u class="' + (p < 70 ? 'lo' : '') + '" style="width:' + p + '%"></u></i><b>' + x[0] + '/' + x[1] + '</b></div>' : ''; }).join('') +
        (Object.keys(lv).some(function (k) { return lv[k][1] && lv[k][0] * 100 < 70 * lv[k][1]; }) ? '<p class="small">Nhóm dưới 70% nên ôn trước. Đây là cảnh báo của app, không phải chuẩn Goethe.</p>' : '') + '</div>';
    }
    if (ex) {
      var by = function (v) { return a.items.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].st === v; }); }, wait = by(2), bad = by(0), right = by(1);
      if (wait.length) html += '<div class="sec-h">Chờ xác nhận</div><div class="sp-errs">' + wait.map(function (p) { return itemHtml(p[0], btn('set:' + p[1] + ':1', 'Đúng', 'btn soft sm') + btn('set:' + p[1] + ':0', 'Sai', 'btn sec sm')); }).join('') + '</div>' +
        '<details class="sp-help"><summary>' + ic('zap') + 'Nhờ AI chấm ' + wait.length + ' câu này</summary><div class="sp-prow" style="margin-top:8px">' + btn('ccopy', ic('clipboard-copy') + 'Copy Prompt', 'btn soft') + gem() + '</div><label class="sr-only" for="gx-cres">Kết quả AI</label><div class="clr"><textarea id="gx-cres" data-no-umlaut rows="3" placeholder="Dán khối JSON AI trả về { … }"></textarea><button type="button" class="clr-b" data-clr>Xoá</button></div>' + btn('cgrade', 'Ghi kết quả') + '<div class="msg" id="gx-cmsg"></div></details>';
      if (bad.length) html += '<div class="sec-h">Câu cần xem lại <small class="muted">' + (a.mode === 'check' ? '' : 'đã có trong Sổ lỗi') + '</small></div><div class="sp-errs">' + bad.map(function (p) { return itemHtml(p[0]); }).join('') + '</div>';
      if (right.length) html += '<details class="sp-help"><summary>' + ic('circle-check') + 'Câu đúng (' + right.length + ')</summary><div class="sp-errs" style="margin-top:8px">' + right.map(function (p) { return itemHtml(p[0]); }).join('') + '</div></details>';
      var codes = uniq(bad.map(function (p) { return p[0].c; }).filter(Boolean));
      html += '<div class="gr-acts">' + (codes.length ? btn('newq', ic('zap') + 'Luyện câu mới cùng chủ điểm') : '') + (bad.length ? btn('redo', ic('rotate-ccw') + 'Sửa lại ' + bad.length + ' câu sai', 'btn' + (codes.length ? ' sec' : '')) : '') +
        (a.kind === 'ueben' ? btn('dayp:' + (a.day === G.N ? 'use' : 'use'), (a.day === G.N ? 'Tiếp: Viết và nói' : 'Tiếp: Vận dụng') + ic('chevron-right'), 'btn' + (bad.length ? ' sec' : '')) : btn('back', 'Quay lại', 'btn sec')) + '</div>';
    } else {
      if (fb.req && fb.req.length) html += '<div class="sec-h">Ý bắt buộc</div><div class="gr-uses">' + fb.req.map(function (r, i) { return '<div class="gr-use ' + (r.ok ? 'ok' : 'bad') + '">' + ic(r.ok ? 'check' : 'x') + '<span>' + esc(r.t) + '<small>' + (r.ok ? 'Đã có' : r.ok === null ? 'AI chưa nói rõ' : 'Chưa có') + '</small></span>' + btn('fixreq:' + i, 'Đính chính', 'linkish') + '</div>'; }).join('') + '</div>';
      html += '<div class="sec-h">Cấu trúc bạn đã dùng</div><div class="gr-uses">' + a.items.map(function (u, i) {
        var w = u.ok == null; return '<div class="gr-use ' + (w ? 'wait' : u.ok ? 'ok' : 'bad') + '">' + ic(w ? 'hourglass' : u.ok ? 'check' : 'x') + '<span><span lang="de">' + esc(u.q) + '</span><small>' + (w ? 'AI không chắc' : u.ok ? 'Đúng' : 'Sai') + (u.s ? ' · ' + esc(u.s) : '') + (u.ed ? ' · bạn đã đính chính' : '') + '</small>' + (u.fix ? '<small class="r" lang="de">→ ' + esc(u.fix) + '</small>' : '') + (u.why ? '<small>' + esc(u.why) + '</small>' : '') + '</span>' +
          (a.v ? w ? btn('fixuse:' + i + ':1', 'Đúng', 'linkish') + btn('fixuse:' + i + ':0', 'Sai', 'linkish') : btn('fixuse:' + i + ':' + (u.ok ? 0 : 1), 'Đính chính', 'linkish') : '') + '</div>';
      }).join('') + '</div>';
      if (fb.errors && fb.errors.length) html += '<div class="sec-h">Lỗi khác <small class="muted">không tính vào tỉ lệ</small></div><div class="sp-errs">' + fb.errors.map(function (e) { return errHtml(e); }).join('') + '</div>';
      if (fb.strengths) html += '<div class="sp-box good"><b>Điểm mạnh</b><p>' + esc(fb.strengths) + '</p></div>';
      if (fb.tips) html += '<div class="sp-box"><b>Lần sau thử</b><p>' + esc(fb.tips).replace(/\n/g, '<br>') + '</p></div>';
      if (fb.improved) html += '<div class="sp-box"><b>Bản tốt hơn ' + say(fb.improved) + '</b><p class="sp-de" lang="de">' + esc(fb.improved).replace(/\n/g, '<br>') + '</p></div>';
      if (a.body) html += '<details class="sp-help"><summary>' + ic('notebook-pen') + 'Bài của bạn</summary><p class="sp-de" lang="de" style="margin:8px 0 0">' + esc(a.body).replace(/\n/g, '<br>') + '</p></details>';
      if (fb.problems && fb.problems.length) html += '<p class="muted small">' + esc(fb.problems.join(' ')) + '</p>';
      if (a.v) html += '<p class="muted small">Người chấm: ' + (fb.grader === 'self' ? 'bạn tự chấm' : 'AI, bạn dán kết quả') + '. App tự đếm điểm từ các lượt ở trên.</p>';
      html += '<div class="gr-acts">' + btn('back', a.day ? 'Về Ngày ' + a.day : 'Quay lại', 'btn sec') + '</div>';
    }
    $('gx-body').innerHTML = html + '<button type="button" class="btn sec sm danger-t" id="gx-del" data-gr="del">' + ic('trash-2') + 'Xoá lượt này</button>';
  }
  function uniq(l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); }
  function qText(x) { var k = G.ask(x), de = x.t === 'O' ? G.chips(x.q).parts.join(' / ') : k.de || k.vi; return k.do.replace(/\*\*/g, '').replace(/\.$/, '') + (de ? ': ' + de : ''); }
  function qLine(x) { var k = G.ask(x), de = x.t === 'O' ? G.chips(x.q).parts.join(' / ') : k.de; return '<small>' + md(k.do) + '</small>' + (de ? '<p class="gr-ql" lang="de">' + esc(de) + '</p>' : '') + (k.vi ? '<small>Nghĩa: ' + esc(k.vi) + '</small>' : ''); }
  function itemHtml(x, act) {
    return '<div class="sp-err">' + qLine(x) + (x.st === 1 ? '' : '<p class="' + (x.st === 2 ? '' : 'w') + '" lang="de">' + (x.st === 2 && x.u ? changed(rightOf(x, x.u), x.u) : wrongHtml(x.u, rightOf(x, x.u))) + '</p>') + '<p class="r" lang="de">' + esc(G.full(x)) + ' ' + say(G.full(x)) + '</p>' + (x.nt ? '<small>' + esc(x.nt) + '</small>' : '') + (x.ai ? '<small>AI: ' + esc(x.ai) + '</small>' : '') + (x.e ? '<small>' + md(x.e) + '</small>' : '') + (act ? '<div class="sp-prow">' + act + '</div>' : '') + '</div>';
  }
  // Ghi lại lượt đang xem sau khi chấm nốt câu chờ hoặc đính chính.
  async function resave(a, patch, fbPatch) {
    var fb = Object.assign({}, a.feedback, fbPatch), r = await db().from('grammar_attempts').update(Object.assign({ items: a.items, feedback: fb }, patch)).eq('id', a.id);
    if (r.error) throw r.error;
    Object.assign(a, patch, { feedback: fb, tr: fb.tr, pend: fb.pend, rq: fb.rq });
    var row0 = attempts.filter(function (x) { return x.id === a.id; })[0];
    if (row0) Object.assign(row0, patch, { tr: fb.tr, pend: fb.pend, rq: fb.rq });
  }
  async function settle(list) { // [[vị trí, 1|0, lời AI]]
    var a = cur.att, back = JSON.stringify(a.items), wrong = [];
    list.forEach(function (p) { var x = a.items[p[0]]; if (x.st !== 2) return; x.st = p[1]; x.ok = p[1] === 1; if (p[2] != null) { if (p[2]) x.ai = p[2]; } else x.ov = true; if (!x.ok) wrong.push(x); });
    var t = tally(a.items), fb = { v: G.VERSION, mode: a.mode || null, tr: traceOf(a.items), pend: t.pend };
    if (!a.feedback) a.feedback = {};
    try { await resave(a, { correct: t.ok, score: t.score, error_count: t.bad }, fb); if (wrong.length && a.mode !== 'check') await book(a.id, wrong); }
    catch (e) { a.items = JSON.parse(back); toast('Chưa lưu được: ' + A().err(e)); }
    var y = window.scrollY; renderResult(); window.scrollTo(0, y);
  }
  async function fixUse(i, ok, req) {
    var a = cur.att, items = JSON.parse(JSON.stringify(a.items)), reqs = JSON.parse(JSON.stringify(a.feedback.req || [])), before = a.items;
    if (req) reqs[i].ok = !reqs[i].ok; else { items[i].ok = ok; items[i].ed = true; }
    var g = items.filter(function (x) { return x.ok != null; }), c = g.filter(function (x) { return x.ok; }).length;
    a.items = items;
    try { await resave(a, { correct: c, score: G.pct(c, g.length) }, { req: reqs, rq: reqs.every(function (r) { return r.ok === true; }), pend: items.length - g.length, tr: items.map(function (x) { return ['', x.c, x.ok == null ? 2 : x.ok ? 1 : 0, G.USE | G.SELF]; }) }); }
    catch (e) { a.items = before; toast('Chưa lưu được: ' + A().err(e)); }
    var y = window.scrollY; renderResult(); window.scrollTo(0, y);
  }
  function waitList() { return cur.att.items.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].st === 2; }); }
  function aiSettle() {
    var w = waitList(), r = G.parseCheck($('gx-cres').value, w.length);
    if (r.error) return msg('gx-cmsg', 'err', r.error + ' Hãy copy lại cả khung code của AI.');
    settle(Object.keys(r.by).map(function (k) { return [w[k - 1][1], r.by[k].st, r.by[k].why]; }));
  }
  function errHtml(e) {
    var c = errCode(e), q = e.item && e.item.q ? qLine(e.item) : '';
    return '<div class="sp-err' + (e.fixed ? ' fixed' : '') + '"><div class="sp-err-h">' + (c && G.TOPICS[c] ? '<span class="tag c-blue">' + esc(G.TOPICS[c][1]) + '</span>' : e.code ? '<span class="tag">' + esc(G.CODES[e.code] || e.code) + '</span>' : e.id ? '<span class="tag c-blue">Bài tập</span>' : '') +
      (e.id ? '<button type="button" class="sp-fix' + (e.fixed ? ' on' : '') + '" data-gr="fix:' + e.id + '">' + ic('check') + (e.fixed ? 'Đã sửa' : 'Đánh dấu đã sửa') + '</button>' : '') + '</div>' + q +
      '<p class="w" lang="de">' + (e.item && e.item.a ? wrongHtml(e.wrong, rightOf(e.item, e.wrong)) : wrongHtml(e.wrong, e.correct)) + '</p>' + (e.correct ? '<p class="r" lang="de">' + esc(e.correct) + ' ' + say(e.correct) + '</p>' : '') + (e.note ? '<small>' + md(e.note) + '</small>' : '') + '</div>';
  }
  async function delAttempt(b) {
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.innerHTML = ic('trash-2') + 'Bấm lần nữa để xoá (cả lỗi đi kèm)'; return; }
    var a = cur.att, r = await db().from('grammar_attempts').delete().eq('id', a.id);
    if (r.error) return toast(A().err(r.error));
    attempts = attempts.filter(function (x) { return x.id !== a.id; }); errs = errs.filter(function (e) { return e.attempt_id !== a.id; });
    toast('Đã xoá'); back();
  }
  function back() {
    var a = cur.att, f = cur.from || {};
    if (a && a.day) return openDay(a.day);
    if ((f.ret === 'gr-topic-view' || a && a.mode === 'satz') && f.code) return openTopic(f.code);
    if (f.ret === 'gr-err-view') return openErrors();
    if (f.ret === 'nap') return nap().open('gram');
    openPrac();
  }

  // ---------- Ôn tập hôm nay và luyện tập cá nhân ----------
  function openPrac() { cur.view = 'gr-prac-view'; show('gr-prac-view'); renderPrac(); }
  function duePlan(nd) { return G.pick(nd, { per: nd.length <= 4 ? 3 : nd.length <= 6 ? 2 : 1, max: 12, seen: G.seenIds(attempts), done: doneDays(), extra: banked() }); }
  function mins() { return draft('pr').min || 25; }
  function mixCount() { return Math.min(60, Math.round(mins() * 0.6)); }
  function renderPrac(keep) {
    var tp = tops(), nd = G.due(tp), fo = G.focus(tp), y = window.scrollY, saved = read(runKey(null), null), dr = draft('pr'), sel = dr.sel && G.TOPICS[dr.sel] ? dr.sel : '', top = sel || fo[0];
    var html = saved ? '<div class="step">' + btn('resumeS', ic('play') + 'Làm tiếp phiên đang dở (' + saved.items.filter(function (x) { return x.u != null; }).length + '/' + saved.items.length + ')') + '</div>' : '';
    html += '<div class="step"><div class="step-h">' + ic('repeat-2') + ' Ôn tập hôm nay <span class="count">' + nd.length + ' chủ điểm</span></div>';
    if (nd.length) {
      var set = duePlan(nd), old = set.filter(function (x) { return x.old; }).length;
      html += '<div class="gr-due">' + nd.slice(0, 8).map(function (c) { var t = tp[c]; return '<button type="button" data-gr="topic:' + c + '"><b>' + esc(G.TOPICS[c][1]) + '</b><small>' + (t.lastError && t.lastError === t.last ? 'sai lần trước · ' : '') + dueText(t) + '</small></button>'; }).join('') + (nd.length > 8 ? '<span class="muted small">và ' + (nd.length - 8) + ' chủ điểm nữa</span>' : '') + '</div>' +
        btn('due', ic('play') + 'Ôn ' + set.length + ' câu') + '<p class="muted small">Khoảng 15 phút, trả lời trước khi xem đáp án.' + (old ? ' ' + old + ' câu là câu cũ vì kho đã hết câu mới của chủ điểm đó; muốn câu mới, dùng phần AI soạn bên dưới.' : '') + '</p>';
    } else {
      var nx = Object.keys(tp).filter(function (c) { return tp[c].due; }).sort(function (a, b) { return tp[b].late - tp[a].late; })[0];
      html += '<p>' + (nx ? 'Hôm nay không có chủ điểm đến hạn. Lần ôn tiếp theo: ' + dueText(tp[nx]) + '.' : 'Chưa có gì để ôn. Làm bài tập của một ngày trước, hôm sau app sẽ nhắc bạn ôn.') + '</p>';
    }
    html += '<p class="muted small">Mỗi chủ điểm được nhắc lại sau 1, 3, 7 và 14 ngày. Câu sai quay lại ngay hôm sau.</p></div>';
    html += '<div class="step"><div class="step-h">' + ic('zap') + ' Luyện tập cá nhân</div><label class="small" for="gc-min">Thời lượng</label><select id="gc-min">' + [15, 25, 45, 60, 90, 120].map(function (m) { return '<option value="' + m + '"' + (m === mins() ? ' selected' : '') + '>' + m + ' phút</option>'; }).join('') + '</select>' +
      '<label class="small" for="gc-sel">Chủ điểm</label><select id="gc-sel"><option value="">Tự chọn theo điểm yếu của tôi</option>' + G.DAYS.filter(function (d) { return !d.final; }).map(function (d) { return '<optgroup label="Ngày ' + d.n + ' · ' + esc(d.vi) + '">' + Object.keys(G.TOPICS).filter(function (c) { return G.TOPICS[c][2] === d.n; }).map(function (c) { return '<option value="' + c + '"' + (c === sel ? ' selected' : '') + '>' + esc(G.TOPICS[c][1]) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>';
    if (!top) html += '<p class="muted small">Bạn chưa làm bài nào nên app chưa biết điểm yếu. Hãy chọn một chủ điểm ở trên, hoặc bắt đầu từ Ngày 1.</p></div>';
    else {
      var plan = mixSet(sel, fo);
      html += '<ol class="gr-plan"><li><span><b>Nhắc lại</b><small>5 phút · ' + esc(G.TOPICS[top][1]) + '</small></span>' + btn('th:' + top, 'Mở lý thuyết', 'btn sec sm') + '</li>' +
        '<li><span><b>' + (sel ? 'Luyện chủ điểm' : 'Câu trộn') + '</b><small>' + plan.length + ' câu' + (plan.some(function (x) { return x.old; }) ? ', có câu cũ' : ' mới') + '</small></span>' + btn('mix', ic('play') + 'Bắt đầu', 'btn sm') + '</li>' +
        '<li><span><b>Viết câu của bạn</b><small>5 phút · dùng cấu trúc vừa ôn</small></span>' + btn('topic:' + top + ':w', 'Viết', 'btn sec sm') + '</li></ol></div>';
      cur.ctx = { slot: 'pr', n: null, codes: sel ? [sel] : fo.slice(0, 5), count: sel ? 10 : Math.max(10, Math.min(30, mixCount())) };
      html += aiBox(0, 'Câu mới do AI soạn', false);
    }
    html += '<details class="sp-help"><summary>' + ic('book-open') + 'Sau ngày 14 học tiếp thế nào?</summary><p class="small" style="line-height:1.55;margin:8px 0 0">Mỗi buổi trộn câu mới của các chủ điểm đến hạn và còn sai, luân phiên nhận diện, tự tạo câu và dùng trong tình huống mới. Coi 2 đến 4 tuần đầu là khung gợi ý, không phải hạn phải thành thạo. Mỗi ngày tối đa 120 phút. Goethe B1 còn cần nghe, đọc, nói, viết và từ vựng, phần này chỉ đo ngữ pháp trong app.</p></details>';
    $('gc-body').innerHTML = html; paint(); window.scrollTo(0, keep ? y : 0);
  }
  function mixSet(sel, fo) {
    var o = { seen: G.seenIds(attempts), done: doneDays(), extra: banked() };
    if (sel) return G.pick([sel], Object.assign(o, { per: 10, max: 10 }));
    return G.pick(fo, Object.assign(o, { per: 4, max: mixCount() }));
  }

  // ---------- Hồ sơ năng lực ----------
  var pf = { lv: '', st: '', q: '' };
  function openProf() { show('gr-prof-view'); renderProf(); }
  var TCOL = { none: '', few: '', weak: 'red', up: 'gold', master: 'green' };
  function renderProf() {
    document.querySelectorAll('[data-gr^="plv:"]').forEach(function (b) { var on = b.getAttribute('data-gr') === 'plv:' + pf.lv; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var tp = tops(), n = {}, q = G.loose(pf.q), nd = 0;
    Object.keys(tp).forEach(function (c) { n[tp[c].state] = (n[tp[c].state] || 0) + 1; if (tp[c].due && tp[c].late >= 0) nd++; });
    var list = Object.keys(tp).filter(function (c) {
      var t = G.TOPICS[c]; return (!pf.lv || G.level(c) === pf.lv) && (!pf.st || (pf.st === 'due' ? tp[c].due && tp[c].late >= 0 : tp[c].state === pf.st)) && (!q || G.loose(c + ' ' + t[0] + ' ' + t[1]).indexOf(q) >= 0);
    });
    $('gf-sum').innerHTML = ['master', 'up', 'weak', 'few', 'none'].map(function (k) { return '<span><b>' + (n[k] || 0) + '</b>' + G.TSTATE[k] + '</span>'; }).join('');
    $('gf-body').innerHTML = list.length ? list.map(function (c) {
      var t = tp[c];
      return '<button type="button" class="gr-tr" data-gr="topic:' + c + '"><span><b>' + esc(G.TOPICS[c][1]) + '</b><small>' + esc(G.TOPICS[c][0]) + '</small><small>' + (t.first ? 'Tự làm đúng ' + t.ok + '/' + t.all + (t.sample ? ' (' + G.pct(t.ok, t.all) + '%)' : '') + ' · ôn: ' + dueText(t) : 'Chưa có bài làm') + '</small></span><span class="tag ' + TCOL[t.state] + '">' + G.TSTATE[t.state] + '</span></button>';
    }).join('') : '<p class="muted" style="margin:8px 6px">Không có chủ điểm nào khớp bộ lọc.</p>';
  }
  function openTopic(code, write) {
    if (!G.TOPICS[code]) return; cur.code = code; cur.view = 'gr-topic-view'; show('gr-topic-view'); renderTopic();
    if (write) { var w = $('gt-write'); if (w) w.scrollIntoView({ block: 'start' }); }
  }
  function renderTopic(keep) {
    var c = cur.code, t = G.topic(c), x = tops()[c], y = window.scrollY, set = mixSet(c), old = set.filter(function (i) { return i.old; }).length;
    var ex = errs.filter(function (e) { return errCode(e) === c; }).slice(0, 5), gs = x.sets.filter(function (s) { return s.ok * 100 >= G.PASS * s.all; }), sp = gs.length && gs.some(function (s) { return G.diffDays(gs[0].at, s.at) >= 7; });
    $('gt-title').textContent = t.vi; $('gt-sub').textContent = t.de + ' · ' + t.lv + ' · Ngày ' + t.day;
    var f = function (a, b) { return '<div><dt>' + a + '</dt><dd>' + b + '</dd></div>'; };
    var html = '<div class="card gr-card"><span class="tag ' + TCOL[x.state] + '">' + G.TSTATE[x.state] + '</span><dl class="gr-dl">' +
      f('Tự làm, câu mới', x.all ? x.ok + '/' + x.all + ' đúng' + (x.sample ? '' : ' · chưa đủ mẫu') : '–') + f('Có hỗ trợ hoặc câu cũ', x.hAll ? x.hOk + '/' + x.hAll + ' đúng' : '–') + f('Dùng khi viết, nói', x.useAll ? x.useOk + '/' + x.useAll + ' lượt đúng' : '–') +
      f('Lần gần nhất', x.last ? fmtKey(x.last) + (x.lastRes ? ' · ' + x.lastRes.ok + '/' + x.lastRes.all : '') : '–') + f('Ôn tiếp', dueText(x) + (x.first ? ' · đã qua ' + Math.min(4, x.phase) + '/4 mốc' : '')) + '</dl></div>';
    html += '<div class="step"><div class="step-h">Luyện chủ điểm này</div>' + btn('mixt', ic('play') + 'Làm ' + set.length + ' câu có sẵn') + (old ? '<p class="muted small">' + (old === set.length ? 'Tất cả là câu cũ, dùng để ôn. ' : old + ' câu là câu cũ. ') + 'Muốn có bằng chứng mới, hãy soạn 10 câu mới bằng AI ở dưới.</p>' : '') + '</div>';
    cur.ctx = { slot: 'tp:' + c, n: null, codes: [c], count: G.SET };
    html += aiBox(0, 'Bộ 10 câu mới do AI soạn', old === set.length);
    html += '<div class="card gr-card"><h3>Để tính Đã thành thạo</h3><ul class="gr-goal">' + goal(gs.length > 0, 'Một bộ từ ' + G.SET + ' câu mới, tự làm đúng 80%' + (gs[0] ? ' · ' + fmtKey(gs[0].at) : '')) + goal(!!sp, 'Một bộ mới khác, cách bộ đầu ít nhất 7 ngày, đúng 80%') + goal(x.useOk >= 3 && x.useOk * 100 >= G.PASS * x.useAll, 'Dùng đúng ít nhất 3 lượt khi viết hoặc nói, tỉ lệ từ 80%') + '</ul><p class="muted small">Đây là chuẩn riêng của app, không phải chuẩn Goethe.</p></div>';
    html += '<details class="gr-th"><summary><b>Lý thuyết</b><span class="tag">Ngày ' + t.day + '</span></summary>' + topicTheory(c) + btn('th:' + c, 'Mở trong bài học', 'btn sec sm') + '</details>';
    if (ex.length) html += '<div class="sec-h">Lỗi thật của bạn</div><div class="sp-errs">' + ex.map(errHtml).join('') + '</div>';
    html += '<div class="sec-h" id="gt-write">Viết câu của bạn</div>' + useBox(null);
    $('gt-body').innerHTML = html; paint(); window.scrollTo(0, keep ? y : 0);
  }

  // ---------- Sổ lỗi ngữ pháp ----------
  var ef = 'open';
  function openErrors() { show('gr-err-view'); renderErrors(); }
  function drillable() { return openErrs().filter(function (e) { return e.item && e.item.q; }); }
  function renderErrors() {
    document.querySelectorAll('[data-gr^="ef:"]').forEach(function (b) { var on = b.getAttribute('data-gr') === 'ef:' + ef; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var list = errs.filter(function (e) { return ef === 'all' || (ef === 'fixed' ? e.fixed : !e.fixed); }), dr = drillable().length;
    var html = ef === 'open' && dr ? btn('drill', ic('play') + 'Sửa lại ' + Math.min(20, dr) + ' câu sai') + '<p class="muted small" style="margin:6px 6px 12px">Tự làm đúng câu nào thì câu đó chuyển sang Đã sửa. Điểm lần đầu không thay đổi.</p>' : '';
    if (!list.length) html += '<p class="muted" style="margin:8px 6px">' + (ef === 'open' ? 'Không còn lỗi nào chưa sửa.' : 'Chưa có lỗi nào ở mục này.') + '</p>';
    var g = {}; list.forEach(function (e) { (g[e.day] = g[e.day] || []).push(e); });
    html += Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }).map(function (n) {
      return '<details class="sp-eg" open><summary><span class="tag">Ngày ' + n + '</span><b>' + esc(G.day(+n).vi) + '</b><span class="count">' + g[n].length + '</span></summary>' + g[n].slice(0, 60).map(errHtml).join('') + (g[n].length > 60 ? '<p class="muted small">Còn ' + (g[n].length - 60) + ' lỗi cũ hơn.</p>' : '') + '</details>';
    }).join('');
    $('ge-body').innerHTML = html;
  }
  async function toggleFix(id) {
    var e = errs.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    var r = await db().from('grammar_errors').update({ fixed: !e.fixed }).eq('id', id);
    if (r.error) return toast(A().err(r.error));
    e.fixed = !e.fixed; if (visibleView() === 'gr-topic-view') renderTopic(true); else if (visibleView() === 'gr-err-view') renderErrors();
  }

  // ---------- Báo cáo ----------
  function chart(st, f, max, cls, tip) {
    return '<div class="sp-bars">' + st.series.map(function (d, i) {
      var v = f(d), lbl = d.day.slice(8) + '/' + d.day.slice(5, 7);
      return '<div class="sp-bar" title="' + lbl + ' · ' + tip(d) + '"><i class="' + (v ? cls(d) : 'none') + '" style="height:' + (v ? Math.max(6, Math.round(v / max * 100)) : 0) + '%"></i><small>' + (i % 2 === 1 ? d.day.slice(8) : '') + '</small></div>';
    }).join('') + '</div>';
  }
  async function openReport() {
    show('gr-rep-view'); $('gp-body').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tính…</p>';
    await flush(); renderReport();
  }
  function renderReport() {
    var st = stats(), tp = tops(), nd = G.due(tp), maxS = 1, eo = openErrs(), byT = {};
    st.series.forEach(function (d) { if (d.sec > maxS) maxS = d.sec; });
    eo.forEach(function (e) { var k = errCode(e) || 'd' + e.day; byT[k] = (byT[k] || 0) + 1; });
    var bars = function (o, nm) { var ks = Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 8), m = ks.length ? o[ks[0]] : 1; return ks.map(function (k) { return '<div class="gr-eb"><span>' + esc(nm(k)) + '</span><i><u style="width:' + Math.round(o[k] / m * 100) + '%"></u></i><b>' + o[k] + '</b></div>'; }).join(''); };
    var cnt = {}; Object.keys(tp).forEach(function (c) { cnt[tp[c].state] = (cnt[tp[c].state] || 0) + 1; });
    var html = '<div class="sp-dash">' + kpis(st, nd.length) +
      '<div class="gr-facts"><span>Câu đã chấm <b>' + st.answered + '</b></span><span>Đúng <b>' + (st.acc == null ? '–' : st.acc + '%') + '</b></span><span>7 ngày qua <b>' + (st.week == null ? '–' : st.week + '%') + '</b> ' + delta(st.week, st.prevWeek) + '</span><span>Dùng đúng khi viết, nói <b>' + (st.useAcc == null ? '–' : st.useAcc + '%') + '</b></span><span>Học liên tiếp <b>' + st.streak + ' ngày</b></span></div>' +
      '<div class="sp-chart-h"><small>Tỉ lệ đúng mỗi ngày (14 ngày)</small><small class="muted"><i class="dot ok"></i>từ 80% <i class="dot lo"></i>dưới 80%</small></div>' +
      chart(st, function (d) { return d.acc == null ? 0 : Math.max(1, d.acc); }, 100, function (d) { return d.acc >= G.PASS ? 'ok' : 'lo'; }, function (d) { return d.acc == null ? 'chưa làm bài' : d.acc + '% · ' + d.all + ' câu'; }) +
      '<div class="sp-chart-h"><small>Thời gian học mỗi ngày (14 ngày)</small><small class="muted">cao nhất ' + (maxS > 1 ? fmtMin(maxS) : '0p') + '</small></div>' +
      chart(st, function (d) { return d.sec; }, maxS, function () { return 'tm'; }, function (d) { return fmtMin(d.sec); }) + '</div>';
    html += '<div class="sec-h">62 chủ điểm</div><div class="card gr-card"><div class="gr-psum">' + ['master', 'up', 'weak', 'few', 'none'].map(function (k) { return '<span><b>' + (cnt[k] || 0) + '</b>' + G.TSTATE[k] + '</span>'; }).join('') + '</div>' + btn('prof', 'Mở Hồ sơ năng lực' + ic('chevron-right'), 'btn sec sm') + '</div>';
    if (eo.length) html += '<div class="sec-h">Lỗi chưa sửa <small class="muted">' + eo.length + ' lỗi</small></div><div class="sp-dash">' + bars(byT, function (k) { return G.TOPICS[k] ? G.TOPICS[k][1] : 'Ngày ' + k.slice(1) + ' · ' + G.day(+k.slice(1)).vi; }) + '</div>';
    html += '<div class="sec-h">Kết quả từng ngày</div><div class="gr-tw card" tabindex="0" role="region" aria-label="Bảng kết quả từng ngày"><table class="gr-t gr-rep"><tr><th>Ngày</th><th>Lần đầu</th><th>Cao nhất</th><th>Viết</th><th>Thời gian</th></tr>' + G.DAYS.map(function (d) {
      var s = st.days[d.n], p = function (v, ok) { return v == null ? '–' : '<b class="' + (ok ? 'ok' : 'lo') + '">' + v + '%</b>'; };
      return '<tr><td>' + d.n + '. ' + esc(d.vi) + '<small>' + G.STATE[s.state] + '</small></td><td>' + (s.first == null ? '–' : s.first + '%') + '</td><td>' + p(s.best, s.ex) + '</td><td>' + (s.bestWr == null && s.wrSub ? 'đã nộp' : p(s.bestWr, s.wr)) + (d.final && s.bestSp != null ? ' · nói ' + p(s.bestSp, s.sp) : '') + '</td><td>' + (s.sec >= 60 ? fmtMin(s.sec) : '–') + '</td></tr>';
    }).join('') + '</table></div><button type="button" class="btn sec" id="gp-csv" data-gr="csv" style="margin:14px 0 24px">' + ic('download') + 'Tải báo cáo (CSV, mở bằng Excel)</button>';
    $('gp-body').innerHTML = (loadErr ? '<div class="msg err">Không tải được dữ liệu: ' + esc(loadErr) + '</div>' : '') + html;
  }
  function download() {
    var u = URL.createObjectURL(new Blob([G.csv(stats(), tops())], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = 'tageswort-ngu-phap-' + G.dateKey(new Date()) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
  }

  // ---------- Sự kiện ----------
  function paint() {
    if ($('gd-prompt') && cur.ctx) $('gd-prompt').textContent = exPrompt();
    if ($('gd-gprompt')) $('gd-gprompt').textContent = gradePrompt();
    if ($('gd-wc')) { var t = $('gd-text').value, mail = cur.n === G.N && !useCtx().speak && visibleView() === 'gr-day-view', w = mail ? G.bodyWords(t) : t.trim() ? t.trim().split(/\s+/).length : 0; $('gd-wc').textContent = w ? w + ' từ' + (mail ? ' (mục tiêu 80–100, không tính lời chào)' : '') : ''; }
  }
  async function copy(t, nm) { var ok = await A().copyText(t); toast(ok ? 'Đã copy ' + nm : 'Không copy được, hãy mở "Xem nội dung prompt"'); }
  function mark(k, v) { document.querySelectorAll('[data-gr^="' + k + ':"]').forEach(function (b) { var on = b.getAttribute('data-gr') === k + ':' + v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); paint(); }
  var ACT = {
    say: function (v, t) { if (window.twSpeak) window.twSpeak(t.getAttribute('data-t')); },
    home: function () { flush(); if (lk.found && visibleView() === 'gr-look-view') { lk.found = false; if (window.TWSearch.back()) return; } A().home(); }, map: function () { if (direct === 'look') { direct = ''; return openLook(); } toMap(); }, tback: function () { if (direct === 'gr-topic-view') { direct = ''; return openLook(); } openProf(); },
    klv: function (v) { lk.lv = v[0]; renderLook(); }, ltopic: function (v) { lookTopic(v[0]); }, lday: function (v) { lookDay(v[0]); }, report: openReport, errors: openErrors, prac: openPrac, prof: openProf,
    day: function (v) { openDay(+v[0]); }, pane: function (v) { openDay(cur.n, v[0]); }, dayp: function (v) { openDay(cur.n, v[0]); },
    topic: function (v) { openTopic(v[0], v[1]); }, th: function (v) { var t = G.topic(v[0]); openDay(t.day, 'theory', t.sec[0]); },
    toc: function (v) { var el = $('gs-' + v[0]); el.open = true; el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
    allopen: function (v, t) { var all = document.querySelectorAll('#gd-body .gr-th'), op = Array.prototype.some.call(all, function (x) { return !x.open; }); all.forEach(function (x) { x.open = op; }); t.textContent = op ? 'Thu gọn tất cả' : 'Mở tất cả'; },
    confirm: function () { var n = cur.n; setSec(n, 'theory', 'submitted'); prog[n].confirmed_at = new Date().toISOString(); prog[n].dirty = true; write('prog', prog); pushProg(); toast('Đã ghi nhận'); renderDay(true); },
    warm: function () { var t = $('gd-warm').value.trim(); if (!t) return toast('Hãy viết vài câu trước đã'); setSec(1, 'warm', 'submitted', { text: t.slice(0, 3000) }); toast('Đã lưu khảo sát'); renderDay(true); },
    skip: function (v) { setSec(cur.n, v[0], 'skipped'); renderDay(true); },
    ck: function (v) { ckAnswer(+v[0]); }, cks: function (v) { ckSet(+v[0], { u: '', st: 0, h: 1 }); }, ckv: function (v) { ckSet(+v[0], { st: +v[1], ov: true }); }, cksend: ckSend, ckredo: function () { setDraft(cur.n, { chk: {} }); renderDay(true); },
    start: function () { var n = cur.n; if (n === G.N) startRun(G.exam(G.seenIds(attempts), doneDays()), { n: n, exam: true }); else startRun(G.shuffle(G.builtin(n)), { n: n }); },
    resume: function () { if (!resume(cur.n)) renderDay(true); }, resumeS: function () { if (!resume(null)) renderPrac(); },
    due: function () { var s = duePlan(G.due(tops())); if (s.length) startRun(G.shuffle(s), { kind: 'loi', mode: 'review', ret: 'gr-prac-view' }); },
    mix: function () { var sel = draft('pr').sel || '', s = mixSet(sel, G.focus(tops())); startRun(G.shuffle(s), { kind: 'loi', mode: sel ? 'topic' : 'mix', ret: 'gr-prac-view' }); },
    mixt: function () { startRun(G.shuffle(mixSet(cur.code)), { kind: 'loi', mode: 'topic', code: cur.code, ret: 'gr-topic-view' }); },
    kind: function (v) { setDraft(cur.ctx.slot, { ek: v[0] }); mark('kind', v[0]); },
    diff: function (v) { setDraft(cur.ctx.slot, { df: v[0] }); mark('diff', v[0]); }, cnt: function (v) { setDraft(cur.ctx.slot, { cnt: +v[0] }); mark('cnt', v[0]); $('gd-aicount').textContent = v[0] + ' câu'; },
    dropq: function (v, t) { dropQ(t); }, nap: function (v) { nap().open(v[0] || 'gram', { codes: v[1] ? [v[1]] : null }); },
    sit: function (v) { $('gd-topic').value = v[0]; setDraft(cur.ctx.slot, { topic: v[0] }); paint(); },
    excopy: function () { copy(exPrompt(), 'Prompt Bài tập'); }, exparse: parseEx, exgo: function () { if (pendingSet) startAi(pendingSet); },
    wk: function (v) { setDraft(cur.n, { kind: v[0] }); renderDay(true); }, hand: handIn,
    gcopy: function () { if (!useCtx().speak && !$('gd-text').value.trim()) return msg('gd-gmsg', 'err', 'Hãy viết bài trước rồi copy prompt.'); copy(gradePrompt(), 'Prompt Chấm'); },
    grade: function (v, t) { grade(t); }, selfadd: function (v) { selfAdd(v[0] === '1'); }, selfdel: function (v) { selfDraft(function (s) { s.uses.splice(+v[0], 1); }); redraw(); }, selfsave: function (v, t) { selfSave(t); },
    opt: function (v) { var it = run.items[run.i]; if (run.exam) { it.u = it.o[+v[0]]; saveRun(); return renderQ(); } answer(it.o[+v[0]]); },
    pick: function (v) { run.items[run.i].p.push(+v[0]); if (run.exam) keepExam(); saveRun(); renderQ(); }, un: function (v) { run.items[run.i].p.splice(+v[0], 1); if (run.exam) keepExam(); saveRun(); renderQ(); },
    submit: submit, skipq: function () { answer(''); }, next: next,
    ov: function (v) { var it = run.items[run.i]; it.st = +v[0]; it.ov = true; saveRun(); renderQ(); },
    help: function () { var it = run.items[run.i], inp = $('gq-in'), val = inp ? inp.value : ''; cur.help = !cur.help; if (cur.help && it.st == null) { it.h = 1; saveRun(); } renderQ(); if (inp && it.st == null) $('gq-in').value = val; },
    exprev: function () { goExam(run.i - 1); }, exnext: function () { goExam(run.i + 1); }, exgoto: function (v) { goExam(+v[0]); },
    pause: function () { if (!run) return openPrac(); if (run.exam && !run.done) keepExam(); var r = run; if (r.ext || r.ret === 'nap') nap().open(r.ext || 'gram'); else if (r.n) openDay(r.n, 'main'); else if (r.ret === 'gr-topic-view' && r.code) openTopic(r.code); else if (r.ret === 'gr-err-view') openErrors(); else openPrac(); },
    att: function (v) { openAttempt(v[0]); }, back: back, del: function (v, t) { delAttempt(t); },
    redo: function () { startRun(cur.att.items.filter(function (x) { return x.st === 0; }), { kind: 'loi', mode: 'fix', source: cur.att.source, ret: 'gr-err-view' }); },
    newq: function () {
      var cs = uniq(cur.att.items.filter(function (x) { return x.st === 0 && x.c; }).map(function (x) { return x.c; })), s = G.pick(cs, { seen: G.seenIds(attempts), done: doneDays(), extra: banked(), per: cs.length > 4 ? 2 : 3, max: 12, fresh: true });
      if (!s.length) { toast('Kho đã hết câu mới của chủ điểm này. Hãy soạn bộ mới bằng AI.'); return openTopic(cs[0]); }
      startRun(s, { kind: 'loi', mode: 'topic', ret: 'gr-prac-view' });
    },
    set: function (v) { settle([[+v[0], +v[1]]]); }, ccopy: function () { copy(G.promptCheck(waitList().map(function (p) { return Object.assign({}, p[0], { q: qText(p[0]) }); })), 'Prompt'); }, cgrade: aiSettle,
    fixuse: function (v) { fixUse(+v[0], v[1] === '1'); }, fixreq: function (v) { fixUse(+v[0], null, true); },
    ef: function (v) { ef = v[0]; renderErrors(); }, fix: function (v) { toggleFix(v[0]); },
    drill: function () { startRun(G.shuffle(drillable().slice(0, 20)).map(function (e) { return e.item; }), { kind: 'loi', mode: 'fix', ret: 'gr-err-view' }); },
    plv: function (v) { pf.lv = v[0]; renderProf(); }, csv: download
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-gr]'); if (!t || t.disabled) return;
    var v = t.getAttribute('data-gr').split(':'), f = ACT[v.shift()]; if (f) f(v, t);
  });
  document.addEventListener('input', function (e) {
    var id = e.target.id, o = {}, v = e.target.value; if (!visibleView()) return;
    if (id === 'gd-topic') setDraft(cur.ctx.slot, { topic: v }); else if (id === 'gd-exres') setDraft(cur.ctx.slot, { exres: v });
    else if (id === 'gd-text' || id === 'gd-gres') { var u = useCtx(); o[id === 'gd-text' ? u.textKey : u.resKey] = v; setDraft(u.slot, o); }
    else if (id === 'gd-warm') setDraft(1, { warm: v });
    else if (/^ck-\d$/.test(id)) { var c = draft(cur.n).chk || {}, x = G.checks(cur.n)[+id.slice(3)]; c[x.id] = { u: v }; setDraft(cur.n, { chk: c }); }
    else if (id === 'gf-q') { pf.q = v; renderProf(); } else if (id === 'gk-q') { lk.q = v; renderLook(); } else if (id === 'gq-in' && run && run.exam) keepExam();
    if (id === 'gd-topic' || id === 'gd-text') paint();
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'gc-min') { setDraft('pr', { min: +t.value }); renderPrac(true); } else if (t.id === 'gc-sel') { setDraft('pr', { sel: t.value }); renderPrac(true); }
    else if (t.id === 'gf-st') { pf.st = t.value; renderProf(); } else if (t.hasAttribute('data-self-req')) selfDraft(function (s) { s.req[t.getAttribute('data-self-req')] = t.checked; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
    if (/^ck-\d$/.test(e.target.id)) { e.preventDefault(); return ckAnswer(+e.target.id.slice(3)); }
    if (visibleView() !== 'gr-run-view' || !run || e.target.id !== 'gq-in') return;
    e.preventDefault(); if (run.exam) goExam(run.i + 1); else if (run.items[run.i].st == null) submit(); else next();
  });
  window.addEventListener('online', function () { if (A() && A().session() && count(prog)) pushProg(); });

  // Dùng chung màn làm bài cho Kho từ, Động từ, Sổ lỗi (o.ext) và câu ngữ pháp trong kho. o: { ext, title }
  async function play(items, o) {
    if (!o.ext && !attempts.length) await reload();
    startRun(items, { ext: o.ext, title: o.title, source: 'ai', kind: 'loi', mode: 'mix', ret: 'nap' });
  }
  // Bài đang dở mở từ mục Bài tập thêm.
  function paused(area) { var r = read(area === 'gram' ? runKey(null) : 'runnap', null); return r && (area === 'gram' ? r.ret === 'nap' : r.ext === area) ? r : null; }
  window.TWGrammarUi = { open: open, go: go, homeInfo: homeInfo, leave: flush, play: play, paused: paused, resume: function (area) { return resume(null, area === 'gram' ? null : 'runnap'); },
    data: async function () { await reload(); if (loadErr) throw new Error(loadErr); return { attempts: attempts, errs: errs, tops: tops(), stats: stats() }; },
    topics: function () { direct = ''; showMap(); openProf(); }, topic: function (c) { direct = ''; openTopic(c); }, verdict: verdict, find: find, look: lookAt,
    // Luyện thẳng vài chủ điểm (từ Hồ sơ năng lực), chỉ lấy câu chưa gặp. Trả về false khi không đủ câu mới.
    practice: async function (codes) {
      await Promise.all([reload(), nap() ? nap().load() : null]);
      if (read(runKey(null), null)) { openPrac(); return true; } // còn phiên dở: để người học làm tiếp trước
      var l = G.pick(codes, { per: codes.length > 3 ? 3 : 5, max: 12, seen: G.seenIds(attempts), done: doneDays(), extra: banked(), fresh: true });
      if (l.length < 5) return false;
      direct = ''; startRun(l, { kind: 'loi', mode: 'mix', ret: 'gr-prac-view' }); return true;
    } };
})();
