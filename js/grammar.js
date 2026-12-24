// Ngữ Pháp: lộ trình 14 ngày A1 → B1. Bài học → bài tập (có sẵn hoặc AI soạn) → vận dụng (AI chấm) → báo cáo.
// Dữ liệu riêng: grammar_attempts, grammar_errors, grammar_time. Không gọi TWRank, không tính điểm xếp hạng.
(function () {
  'use strict';
  var G = window.TWGrammar;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s); }
  function db() { return A().db(); }
  function toast(t) { window.TWUi.toast(t); }
  function ic(n) { return '<svg class="ic"><use href="#i-' + n + '"/></svg>'; }
  function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
  function say(t) { return '<button type="button" class="sp-say" data-gr-say="' + esc(t) + '" aria-label="Nghe">' + ic('volume-2') + '</button>'; }

  // ---------- Bản nháp trên máy (tách theo tài khoản) ----------
  function uid() { return A().session().user.id; }
  function key(k) { return 'tw_gr_' + k + '_' + uid(); }
  function read(k, d) { try { return JSON.parse(localStorage.getItem(key(k)) || 'null') || d; } catch (e) { return d; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(key(k)); else localStorage.setItem(key(k), JSON.stringify(v)); } catch (e) {} }
  function draft(n) { var d = read('draft', {}); return d[n] || {}; }
  function setDraft(n, o) { var d = read('draft', {}); d[n] = Object.assign(d[n] || {}, o); write('draft', d); }

  // ---------- Dữ liệu tài khoản ----------
  var attempts = [], times = [], errs = [], loadErr = '';
  var COLS = 'id, day, kind, source, correct, total, score, seconds, error_count, created_at';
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
      pages(function () { return db().from('grammar_errors').select('*').order('created_at', { ascending: false }).order('id', { ascending: true }); })
    ]);
    attempts = r[0]; times = r[1]; errs = r[2]; loadErr = '';
  }
  async function reload() { try { await load(); } catch (e) { loadErr = A().err(e); } }
  function stats() { return G.stats(attempts, times); }
  function openErrs() { return errs.filter(function (e) { return !e.fixed; }); }

  // ---------- Đo thời gian học thật (chỉ khi đang mở màn Ngữ Pháp và có thao tác) ----------
  var cur = { n: 1, att: null }, TICK = 5, sinceFlush = 0, flushing = false;
  function visibleView() { var v = document.querySelector('section[id^="gr-"]:not(.hidden)'); return v ? v.id : ''; }
  function lessonNow(v) { return v === 'gr-view' || v === 'gr-err-view' || v === 'gr-rep-view' ? 0 : (run && v === 'gr-run-view' ? run.n || 0 : cur.n || 0); }
  setInterval(function () {
    if (!A() || !A().session()) return;
    var v = visibleView();
    if (v && window.TWActive.isActive()) {
      var p = read('time', {}), k = G.dateKey(new Date()) + '|' + lessonNow(v);
      p[k] = (p[k] || 0) + TICK; write('time', p);
      if (v === 'gr-run-view' && run) { run.sec += TICK; saveRun(); }
      sinceFlush += TICK;
      if (sinceFlush >= 60) flush();
    } else if (!v && sinceFlush) flush();
  }, TICK * 1000);
  async function flush() {
    if (flushing) return;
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
  function fmtDate(iso) { var d = new Date(iso), p = function (x) { return ('0' + x).slice(-2); }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' · ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function delta(a, b) {
    if (a == null || b == null) return '';
    var d = a - b;
    return d === 0 ? '<span class="sp-d">±0</span>' : '<span class="sp-d ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '▲ +' : '▼ ') + d + '</span>';
  }

  // ---------- Màn lộ trình ----------
  async function open() {
    A().show('gr-view'); run = null;
    $('gr-dash').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tải tiến độ…</p>'; $('gr-map').innerHTML = '';
    await flush(); await reload();
    renderMap();
  }
  function showMap() { A().show('gr-view'); renderMap(); }
  function kpis(st) {
    return '<div class="sp-kpis">' +
      '<div class="sp-kpi"><b>' + st.done + '<small>/14</small></b><span>ngày hoàn thành</span></div>' +
      '<div class="sp-kpi"><b>' + (st.week == null ? '–' : st.week + '%') + ' ' + delta(st.week, st.prevWeek) + '</b><span>câu đúng 7 ngày qua</span></div>' +
      '<div class="sp-kpi"><b>' + st.streak + ' <svg class="ic fire"><use href="#i-flame"/></svg></b><span>ngày học liên tiếp</span></div>' +
      '<div class="sp-kpi"><b>' + fmtMin(st.seconds) + '</b><span>thời gian học thật</span></div></div>';
  }
  function phaseBars(st) {
    return G.PHASES.map(function (p) {
      var t = p.to - p.from + 1, c = 0;
      for (var n = p.from; n <= p.to; n++) if (st.days[n].done) c++;
      return '<div class="gr-ph"><span>' + (p.lv === '✓' ? 'Tổng kết' : p.lv) + '</span><i><u style="width:' + Math.round(c / t * 100) + '%"></u></i><b>' + c + '/' + t + '</b></div>';
    }).join('');
  }
  function renderMap() {
    if (loadErr) { $('gr-dash').innerHTML = '<div class="msg err">Không tải được tiến độ: ' + esc(loadErr) + '</div>'; }
    var st = stats(), ne = openErrs().length;
    if (!loadErr) $('gr-dash').innerHTML = '<div class="sp-dash"><div class="sp-dash-h">' + ic('trending-up') + '<b>Tiến độ ngữ pháp</b></div>' + kpis(st) +
      '<div style="margin-top:12px">' + phaseBars(st) + '</div>' +
      '<div class="gr-links"><button type="button" class="btn sec sm" data-gr-report>' + ic('chart-column') + 'Báo cáo</button><button type="button" class="btn sec sm" data-gr-errors>' + ic('notebook-pen') + 'Sổ lỗi ngữ pháp' + (ne ? ' · ' + ne : '') + '</button></div>' +
      (st.total ? '' : '<p class="sp-hello">Bắt đầu từ <b>Ngày 1</b>. Mỗi ngày: đọc bài học, làm bài tập, rồi viết vài câu về chính bạn. Đã vững phần nào thì mở thẳng ngày khác, không bị khoá.</p>') + '</div>';
    $('gr-map').innerHTML = G.PHASES.map(function (w) {
      var rows = '';
      for (var n = w.from; n <= w.to; n++) rows += node(G.day(n), st);
      return '<div class="sp-week w' + w.w + '"><div class="sp-week-h"><span class="sp-lv">' + w.lv + '</span><div><b>' + esc(w.title) + '</b><small>' + esc(w.sub) + '</small></div></div>' + rows + '</div>';
    }).join('') + '<p class="muted small" style="margin:14px 6px 24px">Lộ trình ôn tập tăng tốc các chủ điểm cốt lõi, không thay thế khoá học hay chứng chỉ B1. Mục này không tính điểm Xếp hạng.</p>';
  }
  function node(d, st) {
    var s = st.days[d.n], next = st.next === d.n && !s.done;
    var cls = s.state === 'done' ? 'ok' : s.state === 'new' ? 'new' : 'tried';
    return '<button type="button" class="sp-node ' + cls + (next ? ' next' : '') + (d.final ? ' final' : '') + '" data-gr-day="' + d.n + '">' +
      '<span class="sp-dot">' + (s.done ? ic('check') : d.final ? ic('trophy') : d.n) + '</span>' +
      '<span class="sp-nt"><small>Ngày ' + d.n + ' · ' + G.STATE[s.state] + (next ? ' <em>Tiếp theo</em>' : '') + '</small><b>' + esc(d.vi) + '</b><small>' + esc(d.de) + '</small></span>' +
      '<span class="sp-nr">' + (s.best == null ? '' : '<span class="sp-best ' + (s.ex ? 'ok' : '') + '">' + s.best + '%</span>') + '<small>' + (s.sec >= 60 ? fmtMin(s.sec) : '') + '</small></span></button>';
  }

  // ---------- Màn một ngày ----------
  function goal(ok, t) { return '<li class="' + (ok ? 'ok' : '') + '">' + ic(ok ? 'circle-check' : 'chevron-right') + '<span>' + t + '</span></li>'; }
  function openDay(n) {
    cur.n = n;
    A().show('gr-day-view'); renderDay();
  }
  function lessonHtml(d) {
    return d.sec.map(function (s) {
      return '<div class="gr-sec"><h3>' + esc(s.h) + '</h3>' + (s.p || []).map(function (p) { return '<p>' + md(p) + '</p>'; }).join('') +
        (s.t ? '<div class="gr-tw"><table class="gr-t">' + s.t.map(function (r, i) { var c = i ? 'td' : 'th'; return '<tr>' + r.map(function (x) { return '<' + c + '>' + md(x) + '</' + c + '>'; }).join('') + '</tr>'; }).join('') + '</table></div>' : '') +
        (s.ex || []).map(function (e) { return '<div class="gr-ex"><span><b>' + esc(e[0]) + '</b><small>' + esc(e[1]) + '</small></span>' + say(e[0]) + '</div>'; }).join('') + '</div>';
    }).join('') + '<p class="gr-trap"><b>' + (d.final ? 'Lưu ý' : 'Dễ sai') + ':</b> ' + md(d.trap) + '</p>';
  }
  function kindNow() { return cur.n === G.N && draft(cur.n).kind === 'sprechen' ? 'sprechen' : 'schreiben'; }
  function dayErrs(n) { return openErrs().filter(function (e) { return n === G.N || e.day === n; }); }
  function exPrompt() { var d = draft(cur.n); return G.promptExercise(cur.n, { kind: d.ek, topic: d.topic, errors: dayErrs(cur.n) }); }
  function textKey() { return kindNow() === 'sprechen' ? 'said' : 'text'; }
  function resKey() { return kindNow() === 'sprechen' ? 'gresS' : 'gres'; }
  function grPrompt() { return G.promptGrade(cur.n, kindNow(), draft(cur.n)[textKey()] || ''); }
  function wc(t) { t = String(t || '').trim(); return t ? t.split(/\s+/).length : 0; }
  function renderDay() {
    var n = cur.n, d = G.day(n), st = stats(), s = st.days[n], dr = draft(n), need = Math.ceil(d.total * G.passOf(n) / 100), k = kindNow(), speak = k === 'sprechen';
    var saved = read(runKey(n), null), fresh = s.best == null;
    $('gd-title').textContent = 'Ngày ' + n + ' · ' + d.vi;
    $('gd-sub').textContent = d.de + ' · ' + (d.final ? 'A1–B1' : d.lv);
    var html = '<div class="sp-task"><div class="sp-task-h"><span class="tag c-blue">' + (d.final ? 'Tổng kết' : d.lv) + '</span><span class="tag ' + (s.done ? 'green' : s.state === 'weak' ? 'gold' : '') + '">' + G.STATE[s.state] + '</span></div>' +
      '<b>Hoàn thành ngày này khi</b><ul class="gr-goal">' +
      goal(s.ex, 'Bài tập đúng từ ' + need + '/' + d.total + ' câu (' + G.passOf(n) + '%)' + (s.best != null ? ' · cao nhất ' + s.best + '%' : '')) +
      goal(s.wr, (d.final ? 'Email 80–100 từ' : 'Vận dụng viết') + ': từ ' + G.MIN_USES + ' lượt dùng cấu trúc, đúng 80%' + (s.bestWr != null ? ' · cao nhất ' + s.bestWr + '%' : '')) +
      (d.final ? goal(s.sp, 'Nói 2 phút: từ ' + G.MIN_USES + ' lượt dùng cấu trúc, đúng 80%' + (s.bestSp != null ? ' · cao nhất ' + s.bestSp + '%' : '')) : '') + '</ul>' +
      '<p class="muted small" style="margin:8px 0 0">' + (d.final ? 'Tài liệu: ' : 'Đọc thêm trong sách Ngữ pháp tiếng Đức A1–B2: ') + esc(d.src) + '</p></div>';
    html += '<details class="sp-help"' + (fresh ? ' open' : '') + '><summary>' + ic('book-open') + 'Bài học</summary>' + lessonHtml(d) + '</details>';
    // Bước 1: bài tập
    html += '<div class="step"><div class="step-h"><span class="num">1</span> Làm bài tập <span class="count">' + d.total + ' câu</span></div>';
    if (saved) html += '<button type="button" class="btn" data-gr-resume>' + ic('play') + 'Làm tiếp bài đang dở (' + saved.i + '/' + saved.items.length + ')</button>';
    html += '<button type="button" class="btn' + (saved ? ' sec' : '') + '" data-gr-start>' + ic('play') + (d.final ? 'Làm đề trộn có sẵn (40 câu)' : 'Làm bộ có sẵn (' + d.total + ' câu)') + '</button>' +
      '<details class="gr-ai"' + (dr.exres || !fresh || d.final ? ' open' : '') + '><summary>' + ic('zap') + 'Bộ bài mới do AI soạn</summary>' +
      '<p class="muted small" style="margin:8px 0">Mỗi lần một bộ khác nhau, có lồng các lỗi bạn hay sai' + (dayErrs(n).length ? ' (' + Math.min(8, dayErrs(n).length) + ' lỗi gần đây)' : '') + '.</p>' +
      '<div class="gr-kinds" role="group" aria-label="Dạng câu">' + Object.keys(G.KINDS).map(function (x) { return '<button type="button" data-gr-kind="' + x + '" class="' + ((dr.ek || 'mix') === x ? 'on' : '') + '">' + G.KINDS[x] + '</button>'; }).join('') + '</div>' +
      '<label class="small muted" for="gd-topic">Chủ đề câu (tuỳ chọn)</label><input id="gd-topic" data-no-umlaut maxlength="200" placeholder="Ví dụ: phỏng vấn xin việc, đi khám bệnh" value="' + esc(dr.topic || '') + '">' +
      '<ol class="sp-howto" style="margin-top:10px"><li>Bấm <b>Copy Prompt Bài tập</b>, dán vào Gemini, ChatGPT hoặc Claude.</li><li>Copy cả khung code AI trả về, dán vào ô dưới.</li></ol>' +
      '<div class="sp-prow"><button type="button" class="btn soft" id="gd-copy">' + ic('clipboard-copy') + 'Copy Prompt Bài tập</button><a class="btn sec" href="https://gemini.google.com/app" target="_blank" rel="noopener">Mở Gemini ' + ic('chevron-right') + '</a></div>' +
      '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="gd-prompt"></pre></details>' +
      '<textarea id="gd-exres" data-no-umlaut rows="4" placeholder="Dán kết quả AI (có ###UEBUNG### … ###ENDE###)">' + esc(dr.exres || '') + '</textarea>' +
      '<button type="button" class="btn" id="gd-parse">' + ic('check') + 'Kiểm tra đề và bắt đầu</button><div class="msg" id="gd-exmsg"></div></details></div>';
    // Bước 2: vận dụng
    html += '<div class="step"><div class="step-h"><span class="num">2</span> Vận dụng ngay <span class="count" id="gd-wc"></span></div>' +
      (d.final ? '<div class="segc"><button type="button" data-gr-wk="schreiben" class="' + (speak ? '' : 'on') + '">Viết email</button><button type="button" data-gr-wk="sprechen" class="' + (speak ? 'on' : '') + '">Nói 2 phút</button></div>' : '') +
      '<p class="sp-de">' + esc(speak ? d.speak : d.task) + ' ' + say(speak ? d.speak : d.task) + '</p><p class="sp-vi">' + esc(speak ? d.speakVi : d.taskVi) + '</p>' +
      (speak ? '<p class="muted small" style="margin:8px 0 0">Gõ hoặc đọc chính tả đúng những gì bạn nói. Muốn AI nghe trực tiếp thì để trống ô này và đính kèm file ghi âm cùng prompt.</p>' : '') +
      '<textarea id="gd-text" rows="7" maxlength="8000" style="margin-top:10px" placeholder="' + (speak ? 'Lời bạn đã nói, kể cả chỗ sai…' : 'Viết bằng tiếng Đức. Cứ viết, sai sẽ được sửa.') + '">' + esc(dr[textKey()] || '') + '</textarea>' +
      '<div class="sp-prow" style="margin-top:4px"><button type="button" class="btn soft" id="gd-gcopy">' + ic('clipboard-copy') + 'Copy Prompt Chấm</button><a class="btn sec" href="https://gemini.google.com/app" target="_blank" rel="noopener">Mở Gemini ' + ic('chevron-right') + '</a></div>' +
      '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="gd-gprompt"></pre></details>' +
      '<textarea id="gd-gres" data-no-umlaut rows="4" placeholder="Dán kết quả AI (có ###GRAMMATIK### … ###ENDE###)">' + esc(dr[resKey()] || '') + '</textarea>' +
      '<button type="button" class="btn" id="gd-grade">' + ic('check') + 'Tính điểm và lưu</button><div class="msg" id="gd-gmsg"></div></div>';
    // Lịch sử
    var hist = attempts.filter(function (a) { return a.day === n; }).slice().reverse();
    html += '<div class="sec-h">Lịch sử ngày này <small class="muted">' + (hist.length ? hist.length + ' lượt' : 'chưa có') + '</small></div>' +
      (hist.length ? '<div class="sp-hist">' + hist.slice(0, 30).map(row).join('') + '</div>' : '<p class="muted small" style="margin:0 6px 20px">Mỗi lần làm được lưu ở đây để bạn thấy mình tiến bộ.</p>') +
      '<div class="sp-prow" style="margin:0 0 20px">' + (n > 1 ? '<button type="button" class="btn sec sm" data-gr-day="' + (n - 1) + '">' + ic('chevron-left') + 'Ngày ' + (n - 1) + '</button>' : '') + (n < G.N ? '<button type="button" class="btn sec sm" data-gr-day="' + (n + 1) + '">Ngày ' + (n + 1) + ic('chevron-right') + '</button>' : '') + '</div>';
    $('gd-body').innerHTML = html;
    paintPrompts();
  }
  var KIND = { ueben: 'Bài tập', schreiben: 'Viết', sprechen: 'Nói', loi: 'Luyện lại lỗi' };
  function good(a) { return a.kind === 'ueben' ? a.correct * 100 >= G.passOf(a.day) * a.total : a.correct * 100 >= G.PASS * a.total; }
  function row(a) {
    return '<button type="button" class="sp-hrow" data-gr-att="' + a.id + '"><span class="sp-hs ' + (good(a) ? 'ok' : '') + '">' + a.score + '%</span><span><b>' + KIND[a.kind] + (a.kind === 'ueben' && a.source === 'ai' ? ' · bộ AI' : '') + '</b><small>' + fmtDate(a.created_at) + ' · ' + a.correct + '/' + a.total + (a.kind === 'ueben' || a.kind === 'loi' ? ' câu' : ' lượt đúng') + '</small></span>' + ic('chevron-right') + '</button>';
  }
  function paintPrompts() {
    if ($('gd-prompt')) $('gd-prompt').textContent = exPrompt();
    if ($('gd-gprompt')) $('gd-gprompt').textContent = grPrompt();
    if ($('gd-wc')) { var w = wc($('gd-text').value); $('gd-wc').textContent = w ? w + ' từ' : ''; }
  }

  // ---------- Làm bài ----------
  var run = null, picked = [];
  // Mỗi ngày giữ riêng một bài đang dở, làm bài ngày khác không mất.
  function runKey(n) { return 'run' + (n || 'loi'); }
  function saveRun() { write(runKey(run.n), run); }
  function startRun(items, o) {
    if (!items.length) return;
    run = { n: o.n, kind: o.kind || 'ueben', source: o.source || 'app', i: 0, sec: 0, items: items.map(function (x) {
      var it = { t: x.t, d: x.d, q: x.q, a: x.a, e: x.e || '' };
      if (x.o) it.o = G.shuffle(x.o);
      if (x.t === 'O') {
        var c = G.chips(x.q).parts, t = 0, s;
        do { s = G.shuffle(c); } while (++t < 8 && x.a.some(function (y) { return G.loose(y) === G.loose(s.join(' ')); }));
        it.c = s;
      }
      if (x.eid) it.eid = x.eid;
      return it;
    }) };
    saveRun(); openRun();
  }
  function openRun() { picked = []; A().show('gr-run-view'); renderQ(); }
  function gap(q, fill) { return esc(q).replace(/_{2,}/, '<span class="gr-gap">' + (fill ? esc(fill) : '&nbsp;') + '</span>'); }
  function full(it) { return it.t === 'M' || it.t === 'L' ? (it.q.indexOf('___') >= 0 ? it.q.replace(/\s*\([^)]*\)\s*$/, '').replace(/_{2,}/, it.a[0]) : it.a[0]) : it.a[0]; }
  function renderQ() {
    var it = run.items[run.i], total = run.items.length, answered = it.u != null;
    $('gq-title').textContent = run.kind === 'loi' ? 'Luyện lại lỗi' : 'Ngày ' + run.n + ' · Bài tập';
    $('gq-count').textContent = 'Câu ' + (run.i + 1) + '/' + total;
    $('gq-bar').style.width = Math.round((run.i + (answered ? 1 : 0)) / total * 100) + '%';
    var html = '<div class="gr-q"><small class="muted">' + G.TYPES[it.t] + (run.kind === 'loi' || run.n === G.N ? ' · ' + esc(G.day(it.d).vi) : '') + '</small>';
    if (it.t === 'M' || it.t === 'L') html += '<p class="gr-qt">' + gap(it.q, answered ? it.a[0] : '') + '</p>';
    else if (it.t === 'U') html += '<p class="gr-qt">' + esc(it.q) + '</p>';
    if (it.t === 'M') html += '<div class="gr-opts">' + it.o.map(function (o, i) {
      var cl = answered ? (G.check(it, o).ok ? 'ok' : o === it.u ? 'bad' : '') : '';
      return '<button type="button" class="gr-opt ' + cl + '" data-gr-opt="' + i + '"' + (answered ? ' disabled' : '') + '>' + esc(o) + '</button>';
    }).join('') + '</div>';
    else if (it.t === 'O') {
      var end = G.chips(it.q).end, words = answered ? null : picked.map(function (i) { return it.c[i]; });
      html += '<div class="gr-build">' + (answered ? '<span class="gr-line">' + esc(it.u || '(bỏ qua)') + '</span>' : (words.length ? words.map(function (w, j) { return '<button type="button" class="gr-chip on" data-gr-un="' + j + '">' + esc(w) + '</button>'; }).join('') : '<span class="muted">Chạm từng thẻ theo đúng thứ tự</span>') + '<b class="gr-end">' + end + '</b>') + '</div>';
      if (!answered) html += '<div class="gr-chips">' + it.c.map(function (w, i) { return '<button type="button" class="gr-chip" data-gr-pick="' + i + '"' + (picked.indexOf(i) >= 0 ? ' disabled' : '') + '>' + esc(w) + '</button>'; }).join('') + '</div>';
    } else html += it.t === 'U' ? '<textarea id="gq-in" rows="3" autocapitalize="sentences" autocomplete="off" spellcheck="false" placeholder="Viết cả câu"' + (answered ? ' readonly' : '') + '>' + esc(it.u || '') + '</textarea>'
      : '<input id="gq-in" type="text" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Đáp án của bạn" value="' + esc(it.u || '') + '"' + (answered ? ' readonly' : '') + '>';
    html += '</div>';
    if (answered) {
      var many = it.a.length > 1 && it.t !== 'M';
      html += '<div class="gr-fb ' + (it.ok ? 'ok' : 'bad') + '" role="status"><b>' + (it.ok ? (it.ov ? 'Đã tính là đúng' : 'Đúng rồi') : 'Chưa đúng') + '</b>' +
        (it.nt ? '<p>' + esc(it.nt) + '</p>' : '') +
        '<p class="gr-sol">' + (it.t === 'M' || it.t === 'L' ? '<b>' + esc(it.a.join(' / ')) + '</b> ' : '') + '<span>' + esc(full(it)) + '</span> ' + say(full(it).replace(/ – /g, '. ')) + '</p>' +
        (many ? '<p class="small">Cũng đúng: ' + it.a.slice(1, 6).map(esc).join(' · ') + '</p>' : '') +
        (it.e ? '<p>' + md(it.e) + '</p>' : '') +
        (!it.ok && it.u && it.t !== 'M' && (it.t !== 'L' || run.source === 'ai') ? '<button type="button" class="linkish" data-gr-ov>Câu của tôi cũng đúng? Tính là đúng</button>' : '') + '</div>';
    }
    html += '<div class="msg" id="gq-msg"></div><div class="gr-foot">' + (answered ? '<button type="button" class="btn" id="gq-next">' + (run.i + 1 < total ? 'Câu tiếp' : 'Xem kết quả') + '</button>' :
      (it.t === 'M' ? '' : '<button type="button" class="btn" id="gq-check">Kiểm tra</button>') + '<button type="button" class="btn sec" id="gq-skip">Không biết, xem đáp án</button>') + '</div>';
    $('gq-body').innerHTML = html;
    if (!answered && $('gq-in')) $('gq-in').focus({ preventScroll: true });
    if (answered && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function answer(val) {
    var it = run.items[run.i]; if (it.u != null) return;
    var r = G.check(it, val);
    it.u = String(val || '').trim().slice(0, 500); it.ok = r.ok; if (r.note) it.nt = r.note;
    saveRun(); window.TWUi.haptic(r.ok ? 'ok' : 'bad'); renderQ();
  }
  function submit() {
    var it = run.items[run.i], v = it.t === 'O' ? picked.map(function (i) { return it.c[i]; }).join(' ') + G.chips(it.q).end : ($('gq-in') ? $('gq-in').value : '');
    if (it.t === 'O' ? picked.length < it.c.length : !v.trim()) { $('gq-msg').className = 'msg err'; $('gq-msg').textContent = it.t === 'O' ? 'Hãy dùng hết các thẻ từ.' : 'Bạn chưa nhập đáp án.'; return; }
    answer(v);
  }
  async function next() {
    if (run.i + 1 < run.items.length) { run.i++; picked = []; saveRun(); renderQ(); window.scrollTo(0, 0); return; }
    var btn = $('gq-next'); btn.disabled = true;
    var msg = $('gq-msg'); msg.className = 'msg'; msg.textContent = 'Đang lưu…';
    try { await finish(); }
    catch (e) { btn.disabled = false; msg.className = 'msg err'; msg.textContent = 'Chưa lưu được: ' + A().err(e) + ' Bài làm vẫn còn trên máy, bấm "Xem kết quả" để thử lại.'; }
  }
  async function finish() {
    var items = run.items, ok = items.filter(function (x) { return x.ok; }).length, bad = items.filter(function (x) { return !x.ok; });
    var slim = items.map(function (x) { var o = { t: x.t, d: x.d, q: x.q, a: x.a, e: x.e, u: x.u, ok: x.ok }; if (x.o) o.o = x.o; if (x.ov) o.ov = true; return o; });
    if (!run.id) {
      var ins = await db().from('grammar_attempts').insert({ day: run.kind === 'loi' ? null : run.n, kind: run.kind, source: run.source, correct: ok, total: items.length, score: G.pct(ok, items.length), seconds: Math.min(86400, run.sec), items: slim, error_count: bad.length }).select(COLS).single();
      if (ins.error) throw ins.error;
      run.id = ins.data.id; attempts.push(ins.data); saveRun();
    }
    var id = run.id, warn = '';
    // Sổ lỗi: câu sai mới thì thêm (không lặp câu đang có), câu cũ nay làm đúng thì đánh dấu đã sửa.
    var known = {}; openErrs().forEach(function (e) { if (e.item) known[G.key(e.item)] = e; });
    var add = bad.filter(function (x) { return !known[G.key(x)]; }).map(function (x) {
      return { attempt_id: id, day: x.d, item: { t: x.t, d: x.d, q: x.q, a: x.a, e: x.e, o: x.o }, wrong: (x.u || '(bỏ qua)').slice(0, 600), correct: full(x).slice(0, 600), note: (x.e || '').slice(0, 1000) || null };
    });
    var fixed = items.filter(function (x) { return x.ok && !x.ov && known[G.key(x)]; }).map(function (x) { return known[G.key(x)].id; });
    if (add.length) { var r1 = await db().from('grammar_errors').insert(add).select('*'); if (r1.error) warn = A().err(r1.error); else errs = (r1.data || []).concat(errs); }
    if (fixed.length) { var r2 = await db().from('grammar_errors').update({ fixed: true }).in('id', fixed); if (r2.error) warn = A().err(r2.error); else errs.forEach(function (e) { if (fixed.indexOf(e.id) >= 0) e.fixed = true; }); }
    if (warn) toast('Đã lưu điểm, nhưng chưa lưu được Sổ lỗi: ' + warn);
    var att = attempts.filter(function (a) { return a.id === id; })[0], fx = fixed.length;
    write(runKey(run.n), null);
    if (att.source === 'ai' && att.kind === 'ueben') setDraft(att.day, { exres: '' });
    run = null; flush();
    showResult(Object.assign({}, att, { items: slim }), { fresh: true, fixed: fx });
  }

  // ---------- Vận dụng: tính điểm và lưu ----------
  async function grade() {
    var n = cur.n, k = kindNow(), body = $('gd-text').value.trim(), msg = $('gd-gmsg'), r = G.parseGrade($('gd-gres').value, n);
    if (!r.uses.length) { msg.className = 'msg err'; msg.textContent = r.problems.join(' '); return; }
    if (k === 'schreiben' && !body) { msg.className = 'msg err'; msg.textContent = 'Ô bài viết đang trống. Hãy giữ bài viết của bạn ở đó để lưu cùng điểm.'; return; }
    var btn = $('gd-grade'); btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Đang lưu…';
    try {
      var ok = r.uses.filter(function (u) { return u.ok; }).length;
      var ins = await db().from('grammar_attempts').insert({ day: n, kind: k, source: 'ai', correct: ok, total: r.uses.length, score: G.pct(ok, r.uses.length), items: r.uses, body: (body || r.transcript).slice(0, 20000),
        feedback: { strengths: r.strengths, tips: r.tips, improved: r.improved, errors: r.errors, problems: r.problems }, error_count: r.errors.length }).select(COLS).single();
      if (ins.error) throw ins.error;
      attempts.push(ins.data);
      if (r.errors.length) {
        var er = await db().from('grammar_errors').insert(r.errors.map(function (e) { return { attempt_id: ins.data.id, day: n, code: e.code, wrong: e.wrong, correct: e.correct || null, note: e.note || null }; })).select('*');
        if (er.error) toast('Đã lưu điểm, nhưng chưa lưu được Sổ lỗi: ' + A().err(er.error)); else errs = (er.data || []).concat(errs);
      }
      var o = {}; o[textKey()] = ''; o[resKey()] = ''; setDraft(n, o);
      flush();
      showResult(Object.assign({}, ins.data, { items: r.uses, body: body || r.transcript, feedback: { strengths: r.strengths, tips: r.tips, improved: r.improved, errors: r.errors, problems: r.problems } }), { fresh: true });
    } catch (e) { msg.className = 'msg err'; msg.textContent = 'Chưa lưu được: ' + A().err(e); }
    finally { btn.disabled = false; }
  }

  // ---------- Kết quả ----------
  async function openAttempt(id) {
    var r = await db().from('grammar_attempts').select('*').eq('id', id).single();
    if (r.error) return toast(A().err(r.error));
    showResult(r.data, {});
  }
  function showResult(a, ctx) {
    cur.att = a; if (a.day) cur.n = a.day;
    var ex = a.kind === 'ueben' || a.kind === 'loi', ok = good(a), fb = a.feedback || {}, st = stats();
    A().show('gr-result-view');
    $('gx-back').setAttribute('aria-label', a.day ? 'Về ngày đang học' : 'Về Sổ lỗi ngữ pháp');
    $('gx-sub').textContent = (a.day ? 'Ngày ' + a.day + ' · ' : '') + KIND[a.kind] + ' · ' + fmtDate(a.created_at);
    var note = '';
    if (a.kind === 'ueben') note = !ok ? 'Cần từ ' + Math.ceil(a.total * G.passOf(a.day) / 100) + '/' + a.total + ' câu. Xem lại các câu sai rồi làm lại nhé.' : !G.counts(a) ? 'Bộ này ít câu hơn yêu cầu nên chưa tính hoàn thành ngày.' : st.days[a.day].done ? 'Bạn đã hoàn thành Ngày ' + a.day + '.' : 'Đạt phần bài tập. Còn phần Vận dụng để hoàn thành ngày này.';
    else if (a.kind === 'loi') note = ctx.fixed ? 'Đã sửa được ' + ctx.fixed + ' lỗi trong Sổ lỗi.' : 'Luyện thêm vài lần nữa để nhớ chắc.';
    else note = a.total < G.MIN_USES ? 'Mới có ' + a.total + ' lượt dùng cấu trúc, cần từ ' + G.MIN_USES + ' lượt để tính đạt.' : ok ? (st.days[a.day].done ? 'Bạn đã hoàn thành Ngày ' + a.day + '.' : 'Đạt phần này.') : 'Cần đúng từ 80%. Sửa lại bài theo góp ý rồi chấm lần nữa.';
    var html = '<div class="sp-score ' + (ok ? 'ok' : 'lo') + '"><div class="sp-ring" style="--p:' + a.score + '"><b>' + a.score + '%</b></div><div><b class="sp-pass">' + (ok ? 'Đạt' : 'Chưa đạt') + ' <small>' + a.correct + '/' + a.total + (ex ? ' câu đúng' : ' lượt dùng đúng') + '</small></b><p class="small" style="margin:6px 0 0">' + esc(note) + '</p>' + (a.seconds >= 60 ? '<p class="muted small" style="margin:2px 0 0">Thời gian làm: ' + fmtMin(a.seconds) + '</p>' : '') + '</div></div>';
    if (ex) {
      var bad = a.items.filter(function (x) { return !x.ok; }), good2 = a.items.filter(function (x) { return x.ok; });
      if (bad.length) html += '<div class="sec-h">Câu cần xem lại <small class="muted">đã có trong Sổ lỗi ngữ pháp</small></div><div class="sp-errs">' + bad.map(itemHtml).join('') + '</div>';
      if (good2.length) html += '<details class="sp-help"><summary>' + ic('circle-check') + 'Câu đúng (' + good2.length + ')</summary><div class="sp-errs" style="margin-top:8px">' + good2.map(itemHtml).join('') + '</div></details>';
      html += '<div class="sp-prow" style="margin:16px 0">' + (bad.length ? '<button type="button" class="btn" data-gr-redo="bad">' + ic('rotate-ccw') + 'Luyện lại ' + bad.length + ' câu sai</button>' : '') +
        (a.kind === 'ueben' ? '<button type="button" class="btn ' + (bad.length ? 'sec' : '') + '" data-gr-redo="all">Làm lại cả bộ</button><button type="button" class="btn sec" data-gr-day="' + a.day + '">Về Ngày ' + a.day + '</button>' : '<button type="button" class="btn sec" data-gr-errors>Về Sổ lỗi</button>') + '</div>';
    } else {
      html += '<div class="sec-h">Cấu trúc bạn đã dùng</div><div class="gr-uses">' + a.items.map(function (u) { return '<div class="' + (u.ok ? 'ok' : 'bad') + '">' + ic(u.ok ? 'check' : 'x') + '<span>' + esc(u.q) + (u.s ? '<small>' + esc(u.s) + '</small>' : '') + '</span></div>'; }).join('') + '</div>';
      if (fb.errors && fb.errors.length) html += '<div class="sec-h">Lỗi cần sửa <small class="muted">đã thêm vào Sổ lỗi ngữ pháp</small></div><div class="sp-errs">' + fb.errors.map(function (e) { return errHtml(e); }).join('') + '</div>';
      if (fb.strengths) html += '<div class="sp-box good"><b>Điểm mạnh</b><p>' + esc(fb.strengths) + '</p></div>';
      if (fb.tips) html += '<div class="sp-box"><b>Lần sau thử</b><p>' + esc(fb.tips).replace(/\n/g, '<br>') + '</p></div>';
      if (fb.improved) html += '<div class="sp-box"><b>Bản tốt hơn ' + say(fb.improved) + '</b><p class="sp-de">' + esc(fb.improved).replace(/\n/g, '<br>') + '</p></div>';
      if (a.body) html += '<details class="sp-help"><summary>' + ic('notebook-pen') + 'Bài của bạn</summary><p class="sp-de" style="margin:8px 0 0">' + esc(a.body).replace(/\n/g, '<br>') + '</p></details>';
      if (fb.problems && fb.problems.length) html += '<p class="muted small">Ghi chú khi tách kết quả: ' + esc(fb.problems.join(' ')) + '</p>';
      html += '<div class="sp-prow" style="margin:16px 0"><button type="button" class="btn" data-gr-day="' + a.day + '">Về Ngày ' + a.day + '</button></div>';
    }
    html += '<button type="button" class="btn sec sm danger-t" id="gx-del">' + ic('trash-2') + 'Xoá lượt này</button>';
    $('gx-body').innerHTML = html;
  }
  function itemHtml(x) {
    return '<div class="sp-err"><small>' + esc(x.t === 'O' ? G.chips(x.q).parts.join(' / ') : x.q) + '</small>' + (x.ok ? '' : '<p class="w">' + esc(x.u || '(bỏ qua)') + '</p>') + '<p class="r">' + esc(full(x)) + ' ' + say(full(x)) + '</p>' + (x.e ? '<small>' + md(x.e) + '</small>' : '') + '</div>';
  }
  function errHtml(e) {
    var q = e.item ? '<small>' + esc(e.item.t === 'O' ? G.chips(e.item.q).parts.join(' / ') : e.item.q) + '</small>' : '';
    return '<div class="sp-err' + (e.fixed ? ' fixed' : '') + '"><div class="sp-err-h">' + (e.code ? '<span class="tag">' + esc(e.code) + '</span><small class="muted">' + esc(G.CODES[e.code] || '') + '</small>' : '<span class="tag c-blue">Bài tập</span>') +
      (e.id ? '<button type="button" class="sp-fix' + (e.fixed ? ' on' : '') + '" data-gr-fix="' + e.id + '">' + ic('check') + (e.fixed ? 'Đã sửa' : 'Đánh dấu đã sửa') + '</button>' : '') + '</div>' + q +
      '<p class="w">' + esc(e.wrong) + '</p>' + (e.correct ? '<p class="r">' + esc(e.correct) + ' ' + say(e.correct) + '</p>' : '') + (e.note ? '<small>' + md(e.note) + '</small>' : '') + '</div>';
  }
  async function delAttempt(btn) {
    if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.innerHTML = ic('trash-2') + 'Bấm lần nữa để xoá (cả lỗi đi kèm)'; return; }
    var a = cur.att, r = await db().from('grammar_attempts').delete().eq('id', a.id);
    if (r.error) return toast(A().err(r.error));
    attempts = attempts.filter(function (x) { return x.id !== a.id; }); errs = errs.filter(function (e) { return e.attempt_id !== a.id; });
    toast('Đã xoá'); if (a.day) openDay(a.day); else openErrors();
  }

  // ---------- Sổ lỗi ngữ pháp ----------
  var ef = 'open';
  function openErrors() { A().show('gr-err-view'); renderErrors(); }
  function drillable() { return openErrs().filter(function (e) { return e.item; }); }
  function renderErrors() {
    document.querySelectorAll('[data-gr-ef]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-gr-ef') === ef); });
    var list = errs.filter(function (e) { return ef === 'all' || (ef === 'fixed' ? e.fixed : !e.fixed); }), dr = drillable().length;
    var html = ef === 'open' && dr ? '<button type="button" class="btn" data-gr-drill>' + ic('play') + 'Luyện lại ' + Math.min(20, dr) + ' câu sai</button><p class="muted small" style="margin:6px 6px 12px">Làm đúng câu nào thì câu đó tự chuyển sang Đã sửa.</p>' : '';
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
    e.fixed = !e.fixed; renderErrors();
  }

  // ---------- Báo cáo ----------
  function chart(st, f, max, cls, tip) {
    return '<div class="sp-bars">' + st.series.map(function (d, i) {
      var v = f(d), lbl = d.day.slice(8) + '/' + d.day.slice(5, 7);
      return '<div class="sp-bar" title="' + lbl + ' · ' + tip(d) + '"><i class="' + (v ? cls(d) : 'none') + '" style="height:' + (v ? Math.max(6, Math.round(v / max * 100)) : 0) + '%"></i><small>' + (i % 2 === 1 ? d.day.slice(8) : '') + '</small></div>';
    }).join('') + '</div>';
  }
  async function openReport() {
    A().show('gr-rep-view'); $('gp-body').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tính…</p>';
    await flush(); renderReport();
  }
  function renderReport() {
    var st = stats(), maxS = 1, codes = {}, eo = openErrs(), byDay = {};
    st.series.forEach(function (d) { if (d.sec > maxS) maxS = d.sec; });
    eo.forEach(function (e) { byDay[e.day] = (byDay[e.day] || 0) + 1; if (e.code) codes[e.code] = (codes[e.code] || 0) + 1; });
    var bars = function (o, name) { var ks = Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 6), m = ks.length ? o[ks[0]] : 1; return ks.map(function (k) { return '<div class="gr-eb"><span>' + esc(name(k)) + '</span><i><u style="width:' + Math.round(o[k] / m * 100) + '%"></u></i><b>' + o[k] + '</b></div>'; }).join(''); };
    var html = '<div class="sp-dash">' + kpis(st) +
      '<div class="gr-facts"><span>Tổng câu bài tập <b>' + st.answered + '</b></span><span>Đúng cả lộ trình <b>' + (st.acc == null ? '–' : st.acc + '%') + '</b></span><span>Dùng đúng khi viết, nói <b>' + (st.useAcc == null ? '–' : st.useAcc + '%') + '</b></span></div>' +
      '<div class="sp-chart-h"><small>Tỉ lệ đúng mỗi ngày (14 ngày)</small><small class="muted"><i class="dot ok"></i>từ 80% <i class="dot lo"></i>dưới 80%</small></div>' +
      chart(st, function (d) { return d.acc == null ? 0 : Math.max(1, d.acc); }, 100, function (d) { return d.acc >= G.PASS ? 'ok' : 'lo'; }, function (d) { return d.acc == null ? 'chưa làm bài' : d.acc + '% · ' + d.all + ' câu'; }) +
      '<div class="sp-chart-h"><small>Thời gian học mỗi ngày (14 ngày)</small><small class="muted">cao nhất ' + (maxS > 1 ? fmtMin(maxS) : '0p') + '</small></div>' +
      chart(st, function (d) { return d.sec; }, maxS, function () { return 'tm'; }, function (d) { return fmtMin(d.sec); }) + '</div>';
    if (st.weak.length) html += '<div class="sec-h">Cần ôn lại</div><div class="sp-hist">' + st.weak.map(function (n) { return '<button type="button" class="sp-hrow" data-gr-day="' + n + '"><span class="sp-hs">' + st.days[n].best + '%</span><span><b>Ngày ' + n + ' · ' + esc(G.day(n).vi) + '</b><small>Cần ' + G.passOf(n) + '% để đạt</small></span>' + ic('chevron-right') + '</button>'; }).join('') + '</div>';
    if (eo.length) html += '<div class="sec-h">Lỗi chưa sửa <small class="muted">' + eo.length + ' lỗi</small></div><div class="sp-dash">' + bars(byDay, function (k) { return G.day(+k).vi; }) +
      (Object.keys(codes).length ? '<div class="sp-chart-h"><small>Lỗi khi viết và nói, theo loại</small></div>' + bars(codes, function (k) { return G.CODES[k] || k; }) : '') + '</div>';
    html += '<div class="sec-h">Kết quả từng ngày</div><div class="gr-tw card"><table class="gr-t gr-rep"><tr><th>Ngày</th><th>Bài tập</th><th>Viết</th><th>Thời gian</th></tr>' + G.DAYS.map(function (d) {
      var s = st.days[d.n], p = function (v, ok) { return v == null ? '–' : '<b class="' + (ok ? 'ok' : 'lo') + '">' + v + '%</b>'; };
      return '<tr><td>' + d.n + '. ' + esc(d.vi) + '<small>' + G.STATE[s.state] + '</small></td><td>' + p(s.best, s.ex) + '</td><td>' + p(s.bestWr, s.wr) + (d.final && s.bestSp != null ? ' · nói ' + p(s.bestSp, s.sp) : '') + '</td><td>' + (s.sec >= 60 ? fmtMin(s.sec) : '–') + '</td></tr>';
    }).join('') + '</table></div><button type="button" class="btn sec" id="gp-csv" style="margin:14px 0 24px">' + ic('download') + 'Tải báo cáo (CSV, mở bằng Excel)</button>';
    $('gp-body').innerHTML = (loadErr ? '<div class="msg err">Không tải được dữ liệu: ' + esc(loadErr) + '</div>' : '') + html;
  }
  function download() {
    var u = URL.createObjectURL(new Blob([G.csv(stats())], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = 'tageswort-ngu-phap-' + G.dateKey(new Date()) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
  }

  // ---------- Sự kiện ----------
  var pending = null;
  function parseEx() {
    var msg = $('gd-exmsg'), n = cur.n, r = G.parseExercise($('gd-exres').value, n), need = G.day(n).total;
    if (!r.items.length) { msg.className = 'msg err'; msg.textContent = r.problems.join(' ') + ' Hãy bấm nút Copy ở góc khung code của AI rồi dán lại.'; return; }
    if (!r.problems.length && r.items.length >= need) return confirmStart(r.items);
    pending = r.items; msg.className = 'msg';
    msg.innerHTML = esc('Dùng được ' + r.items.length + '/' + need + ' câu. ' + r.problems.join(' ') + (r.items.length < Math.ceil(need * 0.8) ? ' Bộ này ít câu nên không tính hoàn thành ngày; có thể bảo AI soạn lại.' : '')) + ' <button type="button" class="linkish" data-gr-go>Làm ' + r.items.length + ' câu này</button>';
  }
  function confirmStart(items) { pending = null; startRun(items, { n: cur.n, source: 'ai' }); }
  async function copy(t, name) { var ok = await A().copyText(t); toast(ok ? 'Đã copy ' + name : 'Không copy được, hãy mở "Xem nội dung prompt"'); }
  var SEL = '[data-gr-day],[data-gr-say],[data-gr-map],[data-gr-home],[data-gr-report],[data-gr-errors],[data-gr-start],[data-gr-resume],[data-gr-kind],[data-gr-wk],[data-gr-opt],[data-gr-pick],[data-gr-un],[data-gr-ov],[data-gr-att],[data-gr-redo],[data-gr-ef],[data-gr-fix],[data-gr-drill],[data-gr-go],#gd-copy,#gd-parse,#gd-gcopy,#gd-grade,#gq-check,#gq-skip,#gq-next,#gq-back,#gx-back,#gx-del,#gp-csv';
  document.addEventListener('click', function (e) {
    var t = e.target.closest(SEL); if (!t) return;
    var has = function (k) { return t.hasAttribute('data-gr-' + k); }, get = function (k) { return t.getAttribute('data-gr-' + k); };
    if (has('say')) { if (window.twSpeak) window.twSpeak(get('say')); return; }
    if (has('day')) return openDay(+get('day'));
    if (has('home')) { flush(); return A().home(); }
    if (has('map')) return showMap();
    if (has('report')) return openReport();
    if (has('errors')) return openErrors();
    if (has('start')) return startRun(cur.n === G.N ? G.mixed(G.day(cur.n).total) : G.shuffle(G.builtin(cur.n)), { n: cur.n });
    if (has('resume')) { run = read(runKey(cur.n), null); return run ? openRun() : renderDay(); }
    if (has('kind')) { setDraft(cur.n, { ek: get('kind') }); document.querySelectorAll('[data-gr-kind]').forEach(function (b) { b.classList.toggle('on', b === t); }); return paintPrompts(); }
    if (has('wk')) { setDraft(cur.n, { kind: get('wk') }); var y = window.scrollY; renderDay(); window.scrollTo(0, y); return; }
    if (has('opt')) return answer(run.items[run.i].o[+get('opt')]);
    if (has('pick')) { picked.push(+get('pick')); return renderQ(); }
    if (has('un')) { picked.splice(+get('un'), 1); return renderQ(); }
    if (has('ov')) { var it = run.items[run.i]; it.ok = true; it.ov = true; saveRun(); return renderQ(); }
    if (has('att')) return openAttempt(get('att'));
    if (has('redo')) {
      var a = cur.att, all = get('redo') === 'all', src = a.items.filter(function (x) { return all || !x.ok; });
      return startRun(all ? G.shuffle(src) : src, all ? { n: a.day, source: a.source } : { n: null, kind: 'loi', source: a.source });
    }
    if (has('ef')) { ef = get('ef'); return renderErrors(); }
    if (has('fix')) return toggleFix(get('fix'));
    if (has('drill')) return startRun(G.shuffle(drillable().slice(0, 20)).map(function (e2) { return e2.item; }), { n: null, kind: 'loi' });
    if (has('go')) return pending && confirmStart(pending);
    switch (t.id) {
      case 'gd-copy': return copy(exPrompt(), 'Prompt Bài tập');
      case 'gd-parse': return parseEx();
      case 'gd-gcopy':
        if (kindNow() === 'schreiben' && !$('gd-text').value.trim()) { $('gd-gmsg').className = 'msg err'; $('gd-gmsg').textContent = 'Hãy viết bài trước rồi copy prompt.'; return; }
        return copy(grPrompt(), 'Prompt Chấm');
      case 'gd-grade': return grade();
      case 'gq-check': return submit();
      case 'gq-skip': return answer('');
      case 'gq-next': return next();
      case 'gq-back': return run && run.n ? openDay(run.n) : openErrors();
      case 'gx-back': return cur.att && cur.att.day ? openDay(cur.att.day) : openErrors();
      case 'gx-del': return delAttempt(t);
      case 'gp-csv': return download();
    }
  });
  document.addEventListener('input', function (e) {
    var id = e.target.id, o = {};
    if (id === 'gd-topic') o.topic = e.target.value; else if (id === 'gd-exres') o.exres = e.target.value;
    else if (id === 'gd-text') o[textKey()] = e.target.value; else if (id === 'gd-gres') o[resKey()] = e.target.value; else return;
    setDraft(cur.n, o); if (id === 'gd-topic' || id === 'gd-text') paintPrompts();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey || visibleView() !== 'gr-run-view' || !run) return;
    if (e.target.id === 'gq-in') { e.preventDefault(); return submit(); }
    if (e.target.tagName !== 'BUTTON' && $('gq-next') && !$('gq-next').disabled) { e.preventDefault(); next(); }
  });

  window.TWGrammarUi = { open: open, leave: flush };
})();
