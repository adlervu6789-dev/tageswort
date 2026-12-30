// Luyện nói (Sprechen): lộ trình 21 phần, bảng tiến bộ, phòng nói (chuẩn bị → ghi âm → AI chấm), kết quả, Sổ lỗi nói.
// Điểm, lịch sử và lỗi lưu theo tài khoản (bảng sprechen_attempts, sprechen_errors), tách riêng với phần học từ.
// Bản ghi âm chỉ lưu trên máy này (IndexedDB), không tải lên tài khoản.
(function () {
  'use strict';
  var S = window.TWSprechen, D = window.TWSprechenData;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s); }
  function db() { return A().db(); }
  function toast(t) { window.TWUi.toast(t); }
  function ic(n) { return '<svg class="ic"><use href="#i-' + n + '"/></svg>'; }
  var KIND = { mono: 'Độc thoại', qa: 'Hỏi – đáp', bitten: 'Nhờ vả', plan: 'Lập kế hoạch', praes: 'Thuyết trình', feedback: 'Phản hồi', sim: 'Thi thử', check: 'Đánh giá' };

  // ---------- Lưu nhỏ trên máy (mức hỗ trợ, ghi chú) ----------
  var PREF_KEY = 'tw_sp_pref';
  function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var pref = readJSON(PREF_KEY, { support: {}, notes: {}, result: {}, typed: {} });
  ['support', 'notes', 'result', 'typed'].forEach(function (k) { pref[k] = pref[k] || {}; });
  function savePref() { writeJSON(PREF_KEY, pref); }

  // ---------- Bản ghi âm trên máy (IndexedDB) ----------
  var REC_MAX = 40;
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open('tw_sprechen', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('rec', { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function recTx(mode, fn) {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('rec', mode), st = tx.objectStore('rec'), out;
        out = fn(st);
        tx.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function recPut(o) { return recTx('readwrite', function (st) { st.put(o); }).then(recTrim).catch(function () {}); }
  function recGet(id) { return recTx('readonly', function (st) { return st.get(id); }).catch(function () { return null; }); }
  function recDel(id) { return recTx('readwrite', function (st) { st.delete(id); }).catch(function () {}); }
  function recTrim() {
    return recTx('readonly', function (st) { return st.getAll(); }).then(function (all) {
      all = (all || []).filter(function (x) { return x.id.indexOf('draft-') !== 0; }).sort(function (a, b) { return a.at - b.at; });
      var extra = all.slice(0, Math.max(0, all.length - REC_MAX));
      if (extra.length) return recTx('readwrite', function (st) { extra.forEach(function (x) { st.delete(x.id); }); });
    }).catch(function () {});
  }

  // ---------- Dữ liệu tài khoản ----------
  var attempts = [], loaded = false, loadErr = '';
  async function loadAttempts() {
    var r = await db().from('sprechen_attempts').select('id, part, score, grade, support, input, seconds, error_count, created_at').order('created_at', { ascending: true }).limit(3000);
    if (r.error) throw r.error;
    attempts = r.data || []; loaded = true;
  }
  var errCounts = null;
  async function loadErrCounts() {
    var r = await db().from('sprechen_errors').select('code, fixed').limit(5000);
    if (r.error) throw r.error;
    var c = {}; (r.data || []).forEach(function (e) { if (!e.fixed) c[e.code] = (c[e.code] || 0) + 1; });
    errCounts = c;
  }

  // ---------- Màn lộ trình + bảng tiến bộ ----------
  var cur = { n: 1, att: null, from: 'part' };
  async function open() {
    if (!window.TWOpen.guard(8)) return;
    stopAll();
    A().show('sp-view');
    $('sp-dash').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tải tiến độ…</p>';
    $('sp-map').innerHTML = '';
    try { await Promise.all([loadAttempts(), loadErrCounts(), window.TWNapUi ? window.TWNapUi.load() : null]); loadErr = ''; }
    catch (e) { loadErr = A().err(e); }
    renderMap();
  }
  function renderMap() {
    if (loadErr) { $('sp-dash').innerHTML = '<div class="msg err">Không tải được tiến độ: ' + esc(loadErr) + '</div>'; }
    var st = S.stats(attempts);
    if (!loadErr) $('sp-dash').innerHTML = dashHtml(st);
    $('sp-map').innerHTML = D.WEEKS.map(function (w) {
      var rows = '';
      for (var n = w.from; n <= w.to; n++) rows += nodeHtml(S.part(n), st);
      return '<div class="sp-week w' + w.w + '"><div class="sp-week-h"><span class="sp-lv">' + w.lv + '</span><div><b>' + esc(w.title) + '</b><small>' + esc(w.sub) + '</small></div></div>' + rows + '</div>';
    }).join('') + readyHtml(st);
  }
  function delta(a, b) {
    if (a == null || b == null) return '';
    var d = a - b;
    return d === 0 ? '<span class="sp-d">±0</span>' : '<span class="sp-d ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '▲ +' : '▼ ') + d + '</span>';
  }
  function dashHtml(st) {
    var max = 1; st.series.forEach(function (d) { if (d.n > max) max = d.n; });
    var bars = st.series.map(function (d, i) {
      var h = d.avg == null ? 0 : Math.max(6, d.avg);
      var lbl = d.day.slice(8) + '/' + d.day.slice(5, 7);
      return '<div class="sp-bar" title="' + lbl + (d.avg == null ? ' · chưa luyện' : ' · TB ' + d.avg + '% · ' + d.n + ' lượt') + '"><i class="' + (d.avg == null ? 'none' : d.avg >= S.PASS ? 'ok' : 'lo') + '" style="height:' + h + '%"></i>' +
        '<small>' + (i % 2 === 1 || i === 13 ? d.day.slice(8) : '') + '</small></div>';
    }).join('');
    var codes = Object.keys(errCounts || {}).sort(function (a, b) { return errCounts[b] - errCounts[a]; });
    var emax = codes.length ? errCounts[codes[0]] : 1, etotal = 0;
    codes.forEach(function (c) { etotal += errCounts[c]; });
    var errs = codes.length ? codes.slice(0, 5).map(function (c) {
      return '<div class="sp-eb"><span>' + c + '</span><i style="width:' + Math.round(errCounts[c] / emax * 100) + '%"></i><b>' + errCounts[c] + '</b></div>';
    }).join('') : '<p class="muted small" style="margin:4px 0 0">Chưa có lỗi nào. Lỗi từ bài chấm sẽ hiện ở đây.</p>';
    return '<div class="sp-dash">' +
      '<div class="sp-dash-h"><svg class="ic"><use href="#i-trending-up"/></svg><b>Bảng tiến bộ nói</b></div>' +
      '<div class="sp-kpis">' +
        '<div class="sp-kpi"><b>' + st.passed + '<small>/21</small></b><span>phần đã đạt ≥ 60%</span></div>' +
        '<div class="sp-kpi"><b>' + (st.week == null ? '–' : st.week + '%') + ' ' + delta(st.week, st.prevWeek) + '</b><span>điểm TB 7 ngày qua</span></div>' +
        '<div class="sp-kpi"><b>' + st.streak + ' <svg class="ic fire"><use href="#i-flame"/></svg></b><span>ngày luyện liên tiếp</span></div>' +
        '<div class="sp-kpi"><b>' + st.total + '</b><span>lượt ghi âm đã chấm</span></div>' +
      '</div>' +
      (st.typed ? '<p class="muted small" style="margin:8px 0 0">Thêm ' + st.typed + ' lượt gõ chữ. Các lượt này không chấm phát âm nên không tính vào điểm và phần đã đạt.</p>' : '') +
      '<div class="sp-chart-h"><small>Điểm trung bình mỗi ngày (14 ngày)</small><small class="muted"><i class="dot ok"></i>đạt <i class="dot lo"></i>chưa đạt</small></div>' +
      '<div class="sp-bars">' + bars + '</div>' +
      '<div class="sp-chart-h" style="margin-top:12px"><small>Lỗi chưa sửa theo loại · ' + etotal + ' lỗi</small><button type="button" class="linkish" data-sp-errors>Mở Sổ lỗi nói ›</button></div>' + errs +
      (st.total || st.typed ? '' : '<p class="sp-hello">Bắt đầu từ <b>Phần 1 · Giới thiệu bản thân</b>. Mỗi phần có khung câu và Redemittel sẵn, bạn chỉ cần điền thông tin của mình và nói to.</p>') +
      '</div>';
  }
  function spark(scores, w, h) {
    if (!scores || scores.length < 2) return '';
    var n = scores.length, pts = scores.map(function (s, i) { return [Math.round(i / (n - 1) * (w - 4)) + 2, Math.round(h - 2 - s / 100 * (h - 4))]; });
    var pass = Math.round(h - 2 - S.PASS / 100 * (h - 4));
    return '<svg class="sp-spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '"><line x1="0" x2="' + w + '" y1="' + pass + '" y2="' + pass + '" class="pl"/>' +
      '<polyline points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '"/>' +
      '<circle cx="' + pts[n - 1][0] + '" cy="' + pts[n - 1][1] + '" r="2.6"/></svg>';
  }
  function nodeHtml(p, st) {
    var ps = st.parts[p.n], open = S.unlocked(p.n, st), passed = ps && ps.best >= S.PASS, isNext = st.next === p.n && !passed;
    var cls = !open ? 'lock' : passed ? 'ok' : ps ? 'tried' : 'new';
    var badge = !open ? ic('lock') : passed ? ic('check') : p.final ? ic('trophy') : p.n;
    var right = ps && !ps.spoken ? '<span class="sp-best">' + ps.typedBest + '%</span><small>chỉ gõ chữ</small>' : ps ? '<span class="sp-best ' + (passed ? 'ok' : '') + '">' + ps.best + '%</span><small>' + ps.spoken + ' lượt nói</small>' : (open ? '<small class="muted">chưa luyện</small>' : '');
    return '<button type="button" class="sp-node ' + cls + (isNext ? ' next' : '') + (p.final ? ' final' : '') + '" data-sp-part="' + p.n + '"' + (open ? '' : ' aria-disabled="true"') + '>' +
      '<span class="sp-dot">' + badge + '</span>' +
      '<span class="sp-nt"><small>Phần ' + p.n + ' · ' + esc(p.teil) + ' · ' + KIND[p.kind] + (isNext ? ' <em>Tiếp theo</em>' : '') + '</small><b>' + esc(p.de) + '</b><small>' + esc(p.vi) + '</small></span>' +
      '<span class="sp-nr">' + right + (ps ? spark(ps.scores, 64, 20) : '') + '</span></button>';
  }
  function readyHtml(st) {
    var b1 = 0;
    for (var n = 15; n <= 20; n++) if (st.parts[n] && st.parts[n].best >= S.PASS) b1++;
    var mock = st.parts[21];
    var msg = mock && mock.best >= S.PASS ? 'Bạn đã đạt bài thi thử B1 với ' + mock.best + '%. Sẵn sàng cho giai đoạn luyện đề!' :
      b1 === 6 ? 'Bạn đã đạt cả 6 phần B1. Làm bài thi thử Phần 21 theo đúng quy chế Goethe.' :
      'Đạt ' + b1 + '/6 phần B1 (Phần 15–20) để sẵn sàng thi thử.';
    return '<div class="sp-ready"><svg class="ic"><use href="#i-trophy"/></svg><div><b>Sẵn sàng thi thử Goethe B1</b><div class="sp-rbar"><i style="width:' + Math.round((mock && mock.best >= S.PASS ? 6 : b1) / 6 * 100) + '%"></i></div><small>' + esc(msg) + '</small></div></div>';
  }

  // ---------- Màn một phần (đề + gợi ý + phòng nói) ----------
  var rec = { mr: null, chunks: [], stream: null, t0: 0, timer: null, sec: 0, blob: null, url: null, mime: '', mp3: null, mp3For: null, mp3Busy: null, mp3Fail: null };
  var prep = { timer: null, left: 0 };
  var partnerIdx = 0;
  // Đề do AI soạn (js/nap.js) thay phần đề, thẻ, lời thoại, gợi ý; giữ nguyên trình độ, dạng và tiêu chí chấm của phần gốc.
  function taskRow() { return cur.task && window.TWNapUi ? window.TWNapUi.speakTasks(cur.n).filter(function (r) { return r.id === cur.task; })[0] : null; }
  function thePart(n) { var p = S.part(n), r = n === cur.n ? taskRow() : null; return r ? Object.assign({}, p, r.data, { tips: r.data.tips.length ? r.data.tips : p.tips, compare: null }) : p; }
  // Ghi chú, bản ghi âm, kết quả dán: giữ riêng cho từng đề.
  function dk() { return cur.task ? cur.n + '|' + cur.task : cur.n; }
  function tasksHtml(n) {
    var l = window.TWNapUi ? window.TWNapUi.speakTasks(n) : [];
    return '<div class="nap-tasks"><div class="gr-kinds" role="group" aria-label="Chọn đề"><button type="button" data-sp-task="" aria-pressed="' + !cur.task + '" class="' + (cur.task ? '' : 'on') + '">Đề gốc</button>' + l.map(function (r) {
      var on = r.id === cur.task; return '<button type="button" lang="de" data-sp-task="' + r.id + '" aria-pressed="' + on + '" class="' + (on ? 'on' : '') + '">' + esc(r.data.de) + '</button>';
    }).join('') + '<button type="button" class="add" data-nap="open:noi::' + n + '">' + ic('plus') + 'Đề mới bằng AI</button></div></div>';
  }
  async function openTask(n, id) {
    if (!(n === 21 && window.TWOpen.is(9)) && !window.TWOpen.guard(n === 21 && !window.TWOpen.is(8) ? 9 : 8)) return; // phần 21 là thi thử, mở được từ Asgard
    if (!loaded) { try { await loadAttempts(); } catch (e) { return toast('Chưa tải được tiến độ: ' + A().err(e)); } }
    if (!S.unlocked(n, S.stats(attempts))) return toast('Hãy chấm Phần ' + (n - 1) + ' ít nhất 1 lần để mở phần này');
    openPart(n, id);
  }
  function supportOf(n) { return pref.support[n] || 'khung'; }
  async function openPart(n, task) {
    stopAll();
    var st = S.stats(attempts);
    if (!S.unlocked(n, st)) { toast('Hãy chấm Phần ' + (n - 1) + ' ít nhất 1 lần để mở phần này'); return; }
    cur.n = n; cur.task = task || ''; partnerIdx = 0;
    var p = thePart(n);
    A().show('sp-part-view');
    window.scrollTo(0, 0);
    $('spp-title').textContent = 'Phần ' + n + ' · ' + p.de;
    $('spp-sub').textContent = p.exam + ' · ' + p.teil + ' · ' + KIND[p.kind];
    rec.blob = null; if (rec.url) { URL.revokeObjectURL(rec.url); rec.url = null; }
    var draft = await recGet('draft-' + dk());
    if (draft && draft.blob) { rec.blob = draft.blob; rec.mime = draft.mime; rec.sec = draft.sec || 0; }
    renderPart();
  }
  function say(t) { return '<button type="button" class="sp-say" data-sp-say="' + esc(t) + '" aria-label="Nghe">' + ic('volume-2') + '</button>'; }
  function renderPart() {
    var n = cur.n, p = thePart(n), sup = supportOf(n), st = S.stats(attempts), ps = st.parts[n];
    var showFrame = sup === 'khung', showHints = sup !== 'thi';
    var hist = attempts.filter(function (a) { return a.part === n; }).slice().reverse();
    var html = '';
    // Đề
    html += tasksHtml(n);
    html += '<div class="sp-task"><div class="sp-task-h"><span class="tag c-blue">' + esc(p.lv) + '</span><span class="tag">' + KIND[p.kind] + '</span>' + (p.compare ? '<span class="tag c-green">so với Phần ' + p.compare + '</span>' : '') + '</div>' +
      '<p class="sp-de">' + esc(p.task) + ' ' + say(p.task) + '</p><p class="sp-vi">' + esc(p.taskVi) + '</p>' +
      '<div class="sp-cards">' + p.cards.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="sp-meta"><span>' + ic('timer') + 'Chuẩn bị ' + p.prep + ' phút</span><span>' + ic('mic') + 'Nói ' + fmtTarget(p.target) + '</span></div>' +
      '<p class="sp-goal">' + ic('circle-check') + '<span><b>Mục tiêu:</b> ' + esc(p.goal) + '</span></p></div>';
    // Giám khảo chấm gì
    var L = S.LEVEL[p.lv];
    html += '<details class="sp-help sp-crit-help"><summary>' + ic('shield') + 'Giám khảo chấm gì ở phần này</summary>' +
      '<p class="muted small" style="margin:8px 0 6px">' + esc(L.passNote) + '. Mỗi tiêu chí xếp bậc A (tốt nhất) đến E. App quy đổi ra %, đạt từ ' + S.PASS + '%.</p><ul class="sp-chk">' +
      S.crit(p).map(function (x) { return '<li><b>' + esc(x.vi) + '</b> <small class="muted">' + esc(x.de) + '</small><span>' + esc(x.hint) + '</span></li>'; }).join('') + '</ul></details>';
    // Mức hỗ trợ
    html += '<div class="sp-sup-h">Mức hỗ trợ <small class="muted">bắt đầu dễ, lên dần khi điểm ≥ 75%</small></div><div class="segc sp-sup" role="tablist" aria-label="Mức hỗ trợ">' +
      Object.keys(S.SUPPORT).map(function (k) { return '<button type="button" data-sp-sup="' + k + '" class="' + (sup === k ? 'on' : '') + '">' + S.SUPPORT[k].vi + '</button>'; }).join('') + '</div>' +
      '<p class="muted small sp-sup-n">' + esc(S.SUPPORT[sup].sub) + '</p>';
    // Gợi ý
    if (showHints) {
      html += '<details class="sp-help"' + (showFrame ? ' open' : '') + '><summary>' + ic('info') + 'Gợi ý & Redemittel</summary>';
      if (showFrame) html += '<div class="sp-sub-h">Khung câu <small class="muted">điền ___ bằng thông tin của bạn rồi nói to</small></div><ol class="sp-frame">' +
        p.frame.map(function (f) { return '<li><span>' + esc(f) + '</span>' + say(f.replace(/_{2,}/g, '…').replace(/^→\s*/, '')) + '</li>'; }).join('') + '</ol>';
      html += '<div class="sp-sub-h">Redemittel <small class="muted">chạm + để thêm vào danh sách chuẩn bị từ</small></div><ul class="sp-red">' +
        p.red.map(function (r) { return '<li><span><b>' + esc(r[0]) + '</b><small>' + esc(r[1]) + '</small></span>' + say(r[0].replace(/…/g, '')) + '<button type="button" class="sp-add" data-sp-add="' + esc(r[0]) + '" aria-label="Thêm vào danh sách chuẩn bị">' + ic('plus') + '</button></li>'; }).join('') + '</ul>' +
        '<div class="sp-sub-h">Mẹo</div><ul class="sp-tips">' + p.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>';
    }
    // Bước 1: chuẩn bị
    html += '<div class="step"><div class="step-h"><span class="num">1</span> Chuẩn bị <span class="count" id="spp-prep-c">' + p.prep + ':00</span></div>' +
      '<button type="button" class="btn soft sm" id="spp-prep">' + ic('timer') + 'Bắt đầu đếm giờ chuẩn bị</button>' +
      '<label class="small muted" for="spp-notes" style="display:block;margin-top:10px">Notizen: chỉ ghi từ khóa, đừng viết câu</label>' +
      '<textarea id="spp-notes" rows="3" placeholder="Ví dụ: Adler · 34 · Vietnam · Hanoi · Koch · kochen, lesen">' + esc(pref.notes[dk()] || '') + '</textarea><p class="sp-warn" id="spp-notes-w" hidden></p></div>';
    // Bước 2: nói
    html += '<div class="step"><div class="step-h"><span class="num">2</span> Nói và ghi âm</div>' +
      '<p class="muted small" style="margin:0 0 8px">Trước khi nói, kiểm tra 3 giây: mạo từ · chia động từ · vị trí động từ.</p>' +
      (p.partner.length ? '<div class="sp-partner"><div class="sp-sub-h" style="margin-top:0">' + ic('users') + ' Bạn cùng thi / giám khảo <small class="muted">app đọc từng lượt, bạn đáp lại</small></div><p id="spp-pline" class="sp-pline"></p>' +
        '<div class="sp-prow"><button type="button" class="btn sec sm" id="spp-pnext">' + ic('play') + 'Lượt tiếp</button><button type="button" class="btn sec sm" id="spp-prep-again">' + ic('rotate-ccw') + 'Nghe lại</button><span class="muted small" id="spp-pcount"></span></div></div>' : '') +
      '<div class="sp-rec"><button type="button" class="sp-recbtn" id="spp-rec" aria-label="Ghi âm">' + ic('mic') + '</button>' +
      '<div class="sp-rec-r"><b id="spp-time">0:00</b><div class="sp-tbar"><i id="spp-tfill"></i><span class="z" style="left:' + Math.round(p.target[0] / p.target[1] / 1.25 * 100) + '%;width:' + Math.round((p.target[1] - p.target[0]) / p.target[1] / 1.25 * 100) + '%"></span></div>' +
      '<small class="muted" id="spp-rec-s">Bấm micro để bắt đầu · mục tiêu ' + fmtTarget(p.target) + '</small></div></div>' +
      '<div id="spp-after"></div>' +
      '<details class="sp-typed"' + (pref.typed[dk()] ? ' open' : '') + '><summary>Không ghi âm được? Gõ lại lời bạn đã nói</summary>' +
      '<textarea id="spp-typed" rows="4" placeholder="Gõ hoặc đọc chính tả (micro của bàn phím) đúng những gì bạn nói, kể cả chỗ sai.">' + esc(pref.typed[dk()] || '') + '</textarea>' +
      '<p class="muted small" style="margin:4px 0 0">Nếu có nội dung ở đây, prompt sẽ gửi chữ thay cho file ghi âm.</p></details></div>';
    // Bước 3: chấm
    html += '<div class="step"><div class="step-h"><span class="num">3</span> AI giám khảo chấm</div>' +
      '<ol class="sp-howto" id="spp-howto"></ol>' +
      '<div class="sp-prow"><button type="button" class="btn soft" id="spp-copy">' + ic('clipboard-copy') + 'Copy Prompt Giám khảo</button><a class="btn sec" href="https://gemini.google.com/app" target="_blank" rel="noopener">Mở Gemini ' + ic('chevron-right') + '</a></div>' +
      '<details class="prompt-box"><summary>Xem nội dung prompt</summary><pre id="spp-prompt"></pre></details>' +
      '<div class="clr"><textarea id="spp-result" data-no-umlaut rows="5" placeholder="Dán kết quả AI (có ###SPRECHEN### … ###ENDE###)">' + esc(pref.result[dk()] || '') + '</textarea><button type="button" class="clr-b" data-clr>Xoá</button></div>' +
      '<button type="button" class="btn" id="spp-grade">' + ic('check') + 'Chấm điểm và lưu</button><div class="msg" id="spp-msg"></div></div>';
    // Lịch sử
    html += '<div class="sec-h">Lịch sử chấm phần này <small class="muted">' + (ps ? [ps.spoken ? ps.spoken + ' lượt nói · cao nhất ' + ps.best + '%' : '', ps.typed ? ps.typed + ' lượt gõ chữ' : ''].filter(Boolean).join(' · ') : 'chưa có') + '</small></div>';
    if (ps && ps.scores.length > 1) html += '<div class="sp-hchart">' + spark(ps.scores, 300, 56) + '<small class="muted">Đường mờ = mốc đạt 60%</small></div>';
    html += hist.length ? '<div class="sp-hist">' + hist.slice(0, 30).map(function (a, i) {
      var prev = hist[i + 1];
      return '<button type="button" class="sp-hrow" data-sp-att="' + a.id + '"><span class="sp-hs ' + (a.score >= S.PASS ? 'ok' : '') + '">' + a.score + '%</span>' +
        '<span><b>' + fmtDate(a.created_at) + '</b><small>' + S.SUPPORT[a.support].vi + (a.seconds ? ' · ' + S.fmtSec(a.seconds) : '') + ' · ' + a.error_count + ' lỗi' + (a.input === 'text' ? ' · gõ chữ' : '') + '</small></span>' +
        (prev ? delta(a.score, prev.score) : '') + ic('chevron-right') + '</button>';
    }).join('') + '</div>' : '<p class="muted small" style="margin:0 6px 20px">Mỗi lần chấm được lưu ở đây để bạn thấy mình tiến bộ.</p>';
    $('spp-body').innerHTML = html;
    paintPartner(); paintAfter(); paintPrompt(); checkNotes();
  }
  function fmtTarget(t) { return t[1] >= 120 ? Math.round(t[0] / 60 * 2) / 2 + '–' + Math.round(t[1] / 60 * 2) / 2 + ' phút' : t[0] + '–' + t[1] + ' giây'; }
  function fmtDate(iso) { var d = new Date(iso); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + ' · ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function checkNotes() {
    var el = $('spp-notes'); if (!el) return;
    var long = el.value.split(/\n|·|;/).some(function (l) { return l.trim().split(/\s+/).length > 5; });
    $('spp-notes-w').hidden = !long;
    $('spp-notes-w').textContent = 'Có dòng dài hơn 5 từ. Notizen chỉ nên là từ khóa, để khi nói bạn không đọc nguyên câu.';
  }
  function curPrompt() {
    var typed = ($('spp-typed') && $('spp-typed').value.trim()) || '';
    return S.prompt(cur.n, { support: supportOf(cur.n), seconds: rec.blob && !typed ? rec.sec : 0, text: typed, part: thePart(cur.n) });
  }
  function paintPrompt() {
    if (!$('spp-prompt')) return;
    $('spp-prompt').textContent = curPrompt();
    // Đã gõ chữ thì prompt chứa sẵn lời nói, không cần gửi file.
    var typed = !!$('spp-typed').value.trim();
    $('spp-howto').innerHTML = '<li>Bấm <b>Copy Prompt Giám khảo</b>.</li><li>' + (typed ? 'Mở Gemini, ChatGPT hoặc Claude, dán prompt rồi gửi. <b>Không cần file ghi âm</b>, lời bạn gõ đã nằm trong prompt.' : 'Mở Gemini, <b>đính kèm file ghi âm</b> (nút + hoặc Chia sẻ ở trên) và dán prompt, rồi gửi.') + '</li><li>Copy cả khung code AI trả về, dán vào ô dưới.</li>';
  }
  function paintPartner() {
    var p = thePart(cur.n); if (!p.partner.length || !$('spp-pline')) return;
    var i = Math.min(partnerIdx, p.partner.length);
    $('spp-pline').textContent = i === 0 ? 'Bấm "Lượt tiếp" để nghe câu đầu tiên. Nên bấm ghi âm trước.' : p.partner[i - 1];
    $('spp-pcount').textContent = i + '/' + p.partner.length;
    $('spp-pnext').disabled = i >= p.partner.length;
    $('spp-prep-again').disabled = i === 0;
  }
  // File gửi đi: MP3 (mở được trên iPhone, gửi qua Zalo, AirDrop, Gemini, ChatGPT).
  // rec.mp3 chỉ dùng khi được đổi từ đúng bản ghi hiện tại (rec.mp3For === rec.blob).
  function mp3Ready() { return !!(rec.mp3 && rec.mp3For === rec.blob); }
  function outBlob() { return mp3Ready() ? rec.mp3 : rec.blob; }
  function ext() { if (mp3Ready()) return 'mp3'; return /mp4|m4a|aac/.test(rec.mime) ? 'm4a' : /ogg/.test(rec.mime) ? 'ogg' : 'webm'; }
  function fileName() { var p = thePart(cur.n); return 'Sprechen-Phan' + cur.n + '-' + p.de.replace(/[^A-Za-z0-9ÄÖÜäöüß]+/g, '-').replace(/-+$/, '') + '.' + ext(); }
  function convertMp3() {
    var src = rec.blob;
    if (!src || rec.mp3Busy === src || rec.mp3Fail === src) return;
    if (!window.TWMp3) { rec.mp3Fail = src; return; }
    rec.mp3Busy = src;
    window.TWMp3.fromBlob(src).then(function (mp3) {
      if (rec.blob !== src) return;
      rec.mp3 = mp3; rec.mp3For = src;
    }).catch(function () { rec.mp3Fail = src; }).then(function () {
      if (rec.mp3Busy === src) rec.mp3Busy = null;
      if (rec.blob === src) paintAfter();
    });
  }
  function paintAfter() {
    var box = $('spp-after'); if (!box) return;
    if (!rec.blob) { box.innerHTML = ''; return; }
    if (!rec.url) rec.url = URL.createObjectURL(rec.blob);
    if (!mp3Ready()) convertMp3();
    var busy = rec.mp3Busy === rec.blob, failed = rec.mp3Fail === rec.blob;
    var canShare = false, ob = outBlob();
    try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([ob], fileName(), { type: ob.type || rec.mime })] })); } catch (e) {}
    var dis = busy ? ' disabled' : '';
    var note = busy ? 'Đang chuyển sang MP3…' :
      failed ? 'Không chuyển được sang MP3 trên trình duyệt này, file tải về giữ định dạng .' + ext() + '.' :
      'File MP3: gửi được cho Gemini, ChatGPT (gói trả phí), Zalo, AirDrop.';
    box.innerHTML = '<div class="sp-after"><audio controls src="' + rec.url + '"></audio>' +
      '<div class="sp-prow">' + (canShare ? '<button type="button" class="btn gold sm" id="spp-share"' + dis + '>' + ic('share-2') + 'Chia sẻ (Gemini, Zalo, AirDrop…)</button>' : '') +
      '<button type="button" class="btn sec sm" id="spp-dl"' + dis + '>' + ic('download') + 'Tải bản ghi' + (mp3Ready() ? ' (MP3)' : '') + '</button>' +
      '<button type="button" class="btn sec sm danger-t" id="spp-redo">' + ic('rotate-ccw') + 'Ghi lại</button></div>' +
      '<p class="muted small" style="margin:6px 0 0">Bản ghi ' + S.fmtSec(rec.sec) + ' chỉ lưu trên máy này. ' + note + (canShare ? ' Chia sẻ → chọn Gemini, rồi dán prompt vào cùng tin nhắn.' : ' Tải về rồi đính kèm vào Gemini (nút +).') + '</p></div>';
  }

  // Ghi âm
  function pickMime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var list = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported(list[i])) return list[i];
    return '';
  }
  async function toggleRec() {
    if (rec.mr && rec.mr.state === 'recording') return stopRec();
    if (!navigator.mediaDevices || !window.MediaRecorder) { $('spp-rec-s').textContent = 'Trình duyệt này không ghi âm được. Hãy gõ lại lời nói ở ô bên dưới.'; return; }
    try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { $('spp-rec-s').textContent = 'Không mở được micro (bạn cần cho phép dùng micro). Hoặc gõ lại lời nói ở ô bên dưới.'; return; }
    stopPrep();
    var mime = pickMime();
    try { rec.mr = mime ? new MediaRecorder(rec.stream, { mimeType: mime }) : new MediaRecorder(rec.stream); }
    catch (e) { rec.mr = new MediaRecorder(rec.stream); }
    rec.mime = rec.mr.mimeType || mime || 'audio/webm';
    rec.chunks = [];
    rec.mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.mr.onstop = function () {
      rec.blob = new Blob(rec.chunks, { type: rec.mime });
      if (rec.url) { URL.revokeObjectURL(rec.url); rec.url = null; }
      if (rec.stream) rec.stream.getTracks().forEach(function (t) { t.stop(); });
      rec.stream = null;
      recPut({ id: 'draft-' + dk(), part: cur.n, blob: rec.blob, mime: rec.mime, sec: rec.sec, at: Date.now() });
      if (!$('spp-after')) return;
      $('spp-rec').classList.remove('on');
      $('spp-rec-s').textContent = feedbackTime();
      paintAfter(); paintPrompt();
    };
    rec.mr.start(1000);
    rec.t0 = Date.now(); rec.sec = 0;
    $('spp-rec').classList.add('on');
    $('spp-rec-s').textContent = 'Đang ghi âm… bấm lần nữa để dừng';
    clearInterval(rec.timer);
    rec.timer = setInterval(tick, 250);
  }
  function tick() {
    rec.sec = Math.round((Date.now() - rec.t0) / 1000);
    var p = thePart(cur.n);
    if (!$('spp-time')) return;
    $('spp-time').textContent = S.fmtSec(rec.sec);
    var f = $('spp-tfill');
    f.style.width = Math.min(100, rec.sec / (p.target[1] * 1.25) * 100) + '%';
    f.className = rec.sec < p.target[0] ? '' : rec.sec <= p.target[1] ? 'ok' : 'over';
  }
  function feedbackTime() {
    var p = thePart(cur.n);
    if (rec.sec < p.target[0]) return 'Bạn nói ' + S.fmtSec(rec.sec) + ', hơi ngắn so với mục tiêu ' + fmtTarget(p.target) + '. Vẫn chấm được, lần sau thử thêm 1–2 ý.';
    if (rec.sec <= p.target[1]) return 'Tuyệt, ' + S.fmtSec(rec.sec) + ' nằm đúng khung thời gian mục tiêu.';
    return 'Bạn nói ' + S.fmtSec(rec.sec) + ', dài hơn mục tiêu. Khi thi nên gọn hơn một chút.';
  }
  function stopRec() {
    clearInterval(rec.timer);
    if (rec.mr && rec.mr.state !== 'inactive') { tick(); rec.mr.stop(); }
  }
  function stopPrep() { clearInterval(prep.timer); prep.timer = null; }
  function stopAll() {
    stopPrep();
    if (rec.mr && rec.mr.state === 'recording') { clearInterval(rec.timer); try { rec.mr.stop(); } catch (e) {} }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
  }
  function startPrep() {
    var p = thePart(cur.n);
    if (prep.timer) { stopPrep(); $('spp-prep').innerHTML = ic('timer') + 'Bắt đầu đếm giờ chuẩn bị'; return; }
    prep.left = p.prep * 60;
    $('spp-prep').innerHTML = ic('pause') + 'Dừng đếm giờ';
    prep.timer = setInterval(function () {
      prep.left--;
      if (!$('spp-prep-c')) return stopPrep();
      $('spp-prep-c').textContent = S.fmtSec(Math.max(0, prep.left));
      if (prep.left <= 0) {
        stopPrep();
        $('spp-prep-c').textContent = 'Hết giờ';
        $('spp-prep').innerHTML = ic('timer') + 'Đếm lại';
        toast('Hết giờ chuẩn bị. Bấm micro và bắt đầu nói!');
        if (navigator.vibrate) navigator.vibrate(200);
      }
    }, 1000);
  }

  async function shareRec() {
    try {
      var ob = outBlob();
      var f = new File([ob], fileName(), { type: ob.type || rec.mime });
      await A().copyText(curPrompt());
      toast('Đã copy prompt · chọn Gemini rồi dán prompt');
      await navigator.share({ files: [f], title: fileName() });
    } catch (e) { if (e && e.name !== 'AbortError') toast('Không chia sẻ được, hãy dùng Tải bản ghi'); }
  }
  function downloadRec() {
    var a = document.createElement('a');
    var ob = outBlob(), u = ob === rec.blob && rec.url ? rec.url : URL.createObjectURL(ob);
    a.href = u; a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    if (u !== rec.url) setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }

  // Chấm và lưu
  async function grade() {
    var n = cur.n, raw = $('spp-result').value, p0 = thePart(n);
    var typed0 = ($('spp-typed').value || '').trim();
    var r = S.parse(raw, n, { text: !!typed0 });
    var msg = $('spp-msg');
    var sc = r.criteria.length ? S.score(n, r.criteria) : null;
    if (!sc) { msg.className = 'msg err'; msg.textContent = r.problems.join(' ') || 'Không đọc được kết quả.'; return; }
    var btn = $('spp-grade'); btn.disabled = true;
    msg.className = 'msg'; msg.textContent = 'Đang lưu…';
    var typed = $('spp-typed').value.trim();
    try {
      var row = { part: n, support: supportOf(n), input: typed ? 'text' : 'audio', seconds: rec.blob && !typed ? rec.sec : null,
        score: sc.pct, grade: sc.grade, criteria: r.criteria, transcript: (r.transcript || typed || '').slice(0, 20000),
        feedback: { task: cur.task ? { id: cur.task, de: p0.de } : undefined, strengths: r.strengths, tips: r.tips, improved: r.improved, red: r.red.slice(0, 20), problems: r.problems }, error_count: Math.min(500, r.errors.length) };
      var ins = await db().from('sprechen_attempts').insert(row).select('id, part, score, grade, support, input, seconds, error_count, created_at').single();
      if (ins.error) throw ins.error;
      var att = ins.data;
      if (r.errors.length) {
        var er = await db().from('sprechen_errors').insert(r.errors.map(function (e) { return { attempt_id: att.id, part: n, code: e.code, wrong: e.wrong, correct: e.correct || null, note: e.note || null }; }));
        if (er.error) toast('Đã lưu điểm, nhưng chưa lưu được Sổ lỗi nói: ' + A().err(er.error));
      }
      if (rec.blob && !typed) { recPut({ id: att.id, part: n, blob: rec.blob, mime: rec.mime, sec: rec.sec, at: Date.now() }); recDel('draft-' + dk()); }
      var same = attempts.filter(function (a) { return a.part === n && (a.input === 'text') === !!typed; }); // so với lượt cùng cách làm
      var prevBest = same.length ? Math.max.apply(null, same.map(function (a) { return a.score; })) : undefined;
      var prevLast = same.length ? same[same.length - 1].score : undefined;
      attempts.push(att);
      errCounts = null;
      delete pref.result[dk()]; delete pref.typed[dk()]; savePref();
      rec.blob = null; if (rec.url) { URL.revokeObjectURL(rec.url); rec.url = null; }
      showResult(Object.assign({}, att, { criteria: r.criteria, transcript: row.transcript, feedback: row.feedback }), r.errors, { prevBest: prevBest, prevLast: prevLast, fresh: true });
    } catch (e) {
      msg.className = 'msg err'; msg.textContent = 'Chưa lưu được: ' + A().err(e);
    } finally { btn.disabled = false; }
  }

  // ---------- Kết quả ----------
  async function openAttempt(id) {
    var r = await db().from('sprechen_attempts').select('*').eq('id', id).single();
    if (r.error) return toast(A().err(r.error));
    var e = await db().from('sprechen_errors').select('*').eq('attempt_id', id).order('created_at');
    var hist = attempts.filter(function (a) { return a.part === r.data.part && (a.input === 'text') === (r.data.input === 'text') && new Date(a.created_at) < new Date(r.data.created_at); });
    showResult(r.data, e.data || [], { prevLast: hist.length ? hist[hist.length - 1].score : undefined });
  }
  async function showResult(att, errors, ctx) {
    var tk = (att.feedback || {}).task; cur.att = att; cur.n = att.part; cur.task = tk ? tk.id : '';
    var p = S.part(att.part), cs = S.crit(p, att.input === 'text'), fb = att.feedback || {};
    A().show('sp-result-view'); window.scrollTo(0, 0);
    $('spr-sub').textContent = 'Phần ' + p.n + ' · ' + (tk ? tk.de : p.de) + ' · ' + fmtDate(att.created_at);
    var pass = att.score >= S.PASS;
    var head = ctx.fresh && ctx.prevBest != null && att.score > ctx.prevBest ? '🎉 Kỷ lục mới của phần này!' :
      ctx.fresh && ctx.prevLast != null && att.score > ctx.prevLast ? '👏 Tiến bộ so với lần trước!' :
      ctx.fresh && ctx.prevLast == null ? 'Lượt chấm đầu tiên của phần này. Từ giờ bạn sẽ thấy mình tiến bộ.' :
      ctx.fresh ? 'Mỗi lần nói là một lần luyện. Xem lỗi bên dưới rồi thử lại nhé.' : '';
    var byK = {}; (att.criteria || []).forEach(function (x) { byK[x.k] = x; });
    var html = '<div class="sp-score ' + (pass ? 'ok' : 'lo') + '"><div class="sp-ring" style="--p:' + att.score + '"><b>' + att.score + '%</b></div>' +
      '<div><b class="sp-pass">' + (pass ? 'Đạt' : 'Chưa đạt') + ' <small>(mốc ' + S.PASS + '%)</small></b>' +
      (ctx.prevLast != null ? '<p class="small" style="margin:2px 0">So với lần trước: ' + delta(att.score, ctx.prevLast) + '</p>' : '') +
      (function () { var ep = att.input === 'text' ? null : S.examPoints(p, att.score); return ep ? '<p class="small" style="margin:2px 0">≈ <b>' + String(ep.pts).replace('.', ',') + '/' + ep.max + ' điểm</b> ' + (ep.whole ? 'theo thang ' + esc(p.exam) : 'của ' + esc(p.teil) + ', ' + esc(p.exam)) + '</p>' : ''; })() +
      '<p class="muted small" style="margin:2px 0">' + S.SUPPORT[att.support].vi + (att.seconds ? ' · ' + S.fmtSec(att.seconds) : '') + ' · ' + errors.length + ' lỗi</p>' +
      (head ? '<p class="sp-cheer">' + esc(head) + '</p>' : '') + '</div></div>';
    if (ctx.fresh && att.score >= 75 && att.support !== 'thi') html += '<p class="set-note">Điểm tốt! Lần sau thử mức <b>' + (att.support === 'khung' ? 'Chỉ từ khóa' : 'Như thi thật') + '</b> để gần với phòng thi hơn.</p>';
    if (att.input === 'text') html += '<p class="set-note">Bài gõ chữ nên không chấm Phát âm. Gửi file ghi âm để được chấm đủ tiêu chí như thi thật.</p>';
    html += '<div class="sec-h">Tiêu chí Goethe</div><div class="sp-crit">' + cs.map(function (x) {
      var g = byK[x.k];
      return '<div class="sp-cr"><span class="sp-g g' + (g ? g.grade : 'x') + '">' + (g ? g.grade : '–') + '</span><span><b>' + esc(x.vi) + ' <small class="muted">' + esc(x.de) + '</small></b>' + (g && g.note ? '<small>' + esc(g.note) + '</small>' : '') + '</span></div>';
    }).join('') + '</div>';
    if (errors.length) html += '<div class="sec-h">Lỗi cần sửa <small class="muted">đã thêm vào Sổ lỗi nói</small></div><div class="sp-errs">' + errors.map(function (e) { return errHtml(e); }).join('') + '</div>';
    if (fb.strengths) html += '<div class="sp-box good"><b>Điểm mạnh</b><p>' + esc(fb.strengths) + '</p></div>';
    if (fb.tips) html += '<div class="sp-box"><b>Lần sau thử</b><p>' + esc(fb.tips).replace(/\n/g, '<br>') + '</p></div>';
    if (fb.improved) html += '<div class="sp-box"><b>Bài nói tốt hơn ' + say(fb.improved) + '</b><p class="sp-de">' + esc(fb.improved).replace(/\n/g, '<br>') + '</p></div>';
    if (fb.red && fb.red.length) html += '<div class="sec-h">Redemittel nên học</div><ul class="sp-red">' + fb.red.map(function (r) { return '<li><span><b>' + esc(r[0]) + '</b><small>' + esc(r[1] || '') + '</small></span>' + say(r[0]) + '<button type="button" class="sp-add" data-sp-add="' + esc(r[0]) + '" aria-label="Thêm vào danh sách chuẩn bị">' + ic('plus') + '</button></li>'; }).join('') + '</ul>';
    if (att.transcript) html += '<details class="sp-help"><summary>Lời bạn đã nói (AI chép lại)</summary><p class="sp-de" style="margin:8px 0 0">' + esc(att.transcript).replace(/\n/g, '<br>') + '</p></details>';
    html += '<div id="spr-audio"></div>';
    if (fb.problems && fb.problems.length) html += '<p class="muted small">Ghi chú khi tách kết quả: ' + esc(fb.problems.join(' ')) + '</p>';
    html += '<div class="sp-prow" style="margin:16px 0 8px"><button type="button" class="btn" data-sp-again>' + ic('rotate-ccw') + 'Nói lại phần này</button><button type="button" class="btn sec" data-sp-map>Về lộ trình</button></div>' +
      '<button type="button" class="btn sec sm danger-t" id="spr-del">' + ic('trash-2') + 'Xoá lượt chấm này</button>';
    $('spr-body').innerHTML = html;
    var a = await recGet(att.id);
    if (a && a.blob && $('spr-audio')) $('spr-audio').innerHTML = '<div class="sp-sub-h">Bản ghi trên máy này</div><audio controls src="' + URL.createObjectURL(a.blob) + '"></audio>';
  }
  function errHtml(e, grouped) {
    return '<div class="sp-err' + (e.fixed ? ' fixed' : '') + '"><div class="sp-err-h">' + (grouped === true ? '<small class="muted">Phần ' + e.part + ' · ' + esc(S.part(e.part).de) + '</small>' : '<span class="tag">' + esc(e.code) + '</span><small class="muted">' + esc(S.CODES[e.code] || '') + (e.part ? ' · Phần ' + e.part : '') + '</small>') +
      (e.id ? '<button type="button" class="sp-fix' + (e.fixed ? ' on' : '') + '" data-sp-fix="' + e.id + '">' + ic('check') + (e.fixed ? 'Đã sửa' : 'Đánh dấu đã sửa') + '</button>' : '') + '</div>' +
      '<p class="w">' + window.TWErrCore.mark(esc, e.wrong, e.correct) + '</p>' + (e.correct ? '<p class="r">' + esc(e.correct) + ' ' + say(e.correct) + '</p>' : '') + (e.note ? '<small>' + esc(e.note) + '</small>' : '') + '</div>';
  }
  async function delAttempt(btn) {
    if (!btn.classList.contains('armed')) { btn.classList.add('armed'); btn.innerHTML = ic('trash-2') + 'Bấm lần nữa để xoá'; return; }
    var id = cur.att.id;
    var r = await db().from('sprechen_attempts').delete().eq('id', id);
    if (r.error) return toast(A().err(r.error));
    attempts = attempts.filter(function (a) { return a.id !== id; });
    errCounts = null;
    recDel(id);
    toast('Đã xoá lượt chấm');
    openPart(cur.n, cur.task);
  }

  // ---------- Sổ lỗi nói ----------
  var ef = 'open', errList = [];
  async function openErrors() {
    stopAll();
    A().show('sp-err-view'); window.scrollTo(0, 0);
    $('spe-body').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tải…</p>';
    var r = await db().from('sprechen_errors').select('*').order('created_at', { ascending: false }).limit(1000);
    if (r.error) { $('spe-body').innerHTML = '<div class="msg err">' + esc(A().err(r.error)) + '</div>'; return; }
    errList = r.data || [];
    renderErrors();
  }
  function renderErrors() {
    document.querySelectorAll('[data-sp-ef]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-sp-ef') === ef); });
    var list = errList.filter(function (e) { return ef === 'all' || (ef === 'fixed' ? e.fixed : !e.fixed); });
    if (!list.length) { $('spe-body').innerHTML = '<p class="muted" style="margin:8px 6px">' + (ef === 'open' ? 'Không còn lỗi nào chưa sửa. Giỏi lắm!' : 'Chưa có lỗi nào ở mục này.') + '</p>'; return; }
    var groups = {};
    list.forEach(function (e) { (groups[e.code] = groups[e.code] || []).push(e); });
    $('spe-body').innerHTML = Object.keys(groups).sort(function (a, b) { return groups[b].length - groups[a].length; }).map(function (c) {
      return '<details class="sp-eg" open><summary><span class="tag">' + esc(c) + '</span><b>' + esc(S.CODES[c] || c) + '</b><span class="count">' + groups[c].length + '</span></summary>' + groups[c].map(function (e) { return errHtml(e, true); }).join('') + '</details>';
    }).join('');
  }
  async function toggleFix(id, btn) {
    var e = errList.filter(function (x) { return x.id === id; })[0];
    var val = e ? !e.fixed : !btn.classList.contains('on');
    var r = await db().from('sprechen_errors').update({ fixed: val }).eq('id', id);
    if (r.error) return toast(A().err(r.error));
    if (e) { e.fixed = val; renderErrors(); }
    else { btn.classList.toggle('on', val); btn.innerHTML = ic('check') + (val ? 'Đã sửa' : 'Đánh dấu đã sửa'); btn.closest('.sp-err').classList.toggle('fixed', val); }
    errCounts = null;
  }

  // ---------- Sự kiện ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-sp-part],[data-sp-say],[data-sp-add],[data-sp-sup],[data-sp-task],[data-sp-att],[data-sp-map],[data-sp-home],[data-sp-errors],[data-sp-ef],[data-sp-fix],[data-sp-again],[data-sp-back-part],#spp-prep,#spp-rec,#spp-pnext,#spp-prep-again,#spp-share,#spp-dl,#spp-redo,#spp-copy,#spp-grade,#spr-del');
    if (!t) return;
    if (t.hasAttribute('data-sp-part')) return openPart(+t.getAttribute('data-sp-part'));
    if (t.hasAttribute('data-sp-say')) { if (window.twSpeak) window.twSpeak(t.getAttribute('data-sp-say')); return; }
    if (t.hasAttribute('data-sp-add')) {
      var w = t.getAttribute('data-sp-add').replace(/…/g, '').replace(/\s+/g, ' ').trim();
      var r = A().addToPrep(w);
      toast(r.status === 'added' ? 'Đã thêm vào danh sách Chuẩn bị từ (' + r.count + ')' : r.status === 'in_list' ? 'Đã có trong danh sách Chuẩn bị từ' : 'Chưa thêm được');
      return;
    }
    if (t.hasAttribute('data-sp-sup')) { pref.support[cur.n] = t.getAttribute('data-sp-sup'); savePref(); stopPrep(); return renderPart(); }
    if (t.hasAttribute('data-sp-att')) return openAttempt(t.getAttribute('data-sp-att'));
    if (t.hasAttribute('data-sp-map')) { stopAll(); A().show('sp-view'); errCounts ? renderMap() : loadErrCounts().then(renderMap, renderMap); return; }
    if (t.hasAttribute('data-sp-home')) { stopAll(); return A().home(); }
    if (t.hasAttribute('data-sp-errors')) return openErrors();
    if (t.hasAttribute('data-sp-ef')) { ef = t.getAttribute('data-sp-ef'); return renderErrors(); }
    if (t.hasAttribute('data-sp-fix')) return toggleFix(t.getAttribute('data-sp-fix'), t);
    if (t.hasAttribute('data-sp-again') || t.hasAttribute('data-sp-back-part')) return openPart(cur.n, cur.task);
    if (t.hasAttribute('data-sp-task')) return openPart(cur.n, t.getAttribute('data-sp-task'));
    switch (t.id) {
      case 'spp-prep': return startPrep();
      case 'spp-rec': return toggleRec();
      case 'spp-pnext': { var p = thePart(cur.n); if (partnerIdx < p.partner.length) { partnerIdx++; window.twSpeak && window.twSpeak(p.partner[partnerIdx - 1]); paintPartner(); } return; }
      case 'spp-prep-again': { var q = thePart(cur.n); if (partnerIdx) window.twSpeak && window.twSpeak(q.partner[partnerIdx - 1]); return; }
      case 'spp-share': return shareRec();
      case 'spp-dl': return downloadRec();
      case 'spp-redo': rec.blob = null; if (rec.url) { URL.revokeObjectURL(rec.url); rec.url = null; } recDel('draft-' + dk()); paintAfter(); paintPrompt(); $('spp-time').textContent = '0:00'; $('spp-tfill').style.width = '0'; return;
      case 'spp-copy': return A().copyText(curPrompt()).then(function (ok) { toast(ok ? 'Đã copy Prompt Giám khảo' : 'Không copy được, hãy mở "Xem nội dung prompt"'); });
      case 'spp-grade': return grade();
      case 'spr-del': return delAttempt(t);
    }
  });
  document.addEventListener('input', function (e) {
    var id = e.target.id;
    if (id === 'spp-notes') { pref.notes[dk()] = e.target.value; savePref(); checkNotes(); }
    else if (id === 'spp-result') { pref.result[dk()] = e.target.value; savePref(); }
    else if (id === 'spp-typed') { pref.typed[dk()] = e.target.value; savePref(); paintPrompt(); }
  });

  window.TWSprechenUi = { open: open, openTask: openTask, leave: stopAll };
})();
