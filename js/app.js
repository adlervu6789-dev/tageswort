// Trang chủ + màn hình Chuẩn bị phiên (bước 2).
(function () {
  'use strict';
  var P = window.TWPrompts;
  var $ = function (id) { return document.getElementById(id); };
  var db, session, settings = { words_per_session: 12 };
  var parsed = [];          // từ đã tách, đang xem trước
  var knownWords = null;    // mọi từ đã có (Kho từ + hàng chờ) → để tự loại từ trùng khi chuẩn bị
  var DRAFT_KEY = 'tw_prep_draft';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function say(id, text, ok) {
    var el = $(id);
    el.textContent = text || '';
    el.className = 'msg' + (text ? (ok ? ' ok' : ' err') : '');
  }
  function show(view) {
    window.twShow(view);
    $('main').classList.toggle('wide', view === 'prep-view' || view === 'learn-view' || view === 'review-view' || view === 'bank-view' || view === 'word-view' || /^(verbs|verb|vrv|lesen|lesen-do|sp|sp-part|sp-result|sp-err|gr|gr-day|gr-run|gr-result|gr-err|gr-rep|nap|nap-done|hs)-view$/.test(view));
    window.scrollTo(0, window.TWMotion ? window.TWMotion.scrollFor(view) : 0);
  }
  function err(e) { return window.twError(e); }

  // ---------- Bản nháp (giữ lại khi lỡ tải lại trang) ----------
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        list: $('word-list').value, result: $('ai-result').value, parsed: parsed
      }));
    } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
  }
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (!d) return;
      $('word-list').value = d.list || '';
      $('ai-result').value = d.result || '';
      parsed = Array.isArray(d.parsed) ? d.parsed : [];
    } catch (e) { /* bỏ qua */ }
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }

  // ---------- Trang chủ ----------
  var DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var DAYS_LONG = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  // 7 ngày qua + tỉ lệ nhớ 30 ngày + chuỗi ngày học + lỗi hay gặp nhất (30 ngày).
  async function loadWeek() {
    var since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 29);
    var r = await Promise.all([
      db.from('reviews').select('reviewed_at, correct, mode').neq('question_type', 'tra_cuu').gte('reviewed_at', since.toISOString()).limit(5000),
      db.from('sentences').select('created_at, error_codes').eq('result', 'sai').gte('created_at', since.toISOString()).limit(2000),
      db.from('words').select('updated_at').neq('status', 'moi').gte('updated_at', since.toISOString()).limit(2000)
    ]);
    if (r[0].error) throw r[0].error;
    var per = {}, ok = 0, n = 0;
    // Tỉ lệ nhớ chỉ tính lượt ôn theo lịch (luyện tự do không làm sai tỉ lệ).
    r[0].data.forEach(function (x) { var k = dayKey(new Date(x.reviewed_at)); per[k] = (per[k] || 0) + 1; if (x.mode !== 'tu_do') { n++; if (x.correct) ok++; } });
    (r[2].data || []).forEach(function (x) { var k = dayKey(new Date(x.updated_at)); if (!per[k]) per[k] = 0.5; });
    $('stat-rate').textContent = n ? Math.round(ok / n * 100) + '%' : '–';
    var bars = '', days = '', max = 1, vals = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date(); d.setDate(d.getDate() - i);
      var v = Math.floor(per[dayKey(d)] || 0); vals.push({ v: v, d: d, now: i === 0 }); if (v > max) max = v;
    }
    vals.forEach(function (x) {
      bars += '<i class="' + (x.now ? 'now' : '') + '" style="height:' + Math.max(4, Math.round(x.v / max * 100)) + '%" title="' + x.v + ' lượt ôn"></i>';
      days += '<span class="' + (x.now ? 'now' : '') + '">' + DAYS[x.d.getDay()] + '</span>';
    });
    $('week-bars').innerHTML = bars; $('week-days').innerHTML = days;
    var streak = 0, c = new Date();
    if (!per[dayKey(c)]) c.setDate(c.getDate() - 1); // hôm nay chưa học: tính tới hôm qua
    while (per[dayKey(c)] && streak < 30) { streak++; c.setDate(c.getDate() - 1); }
    $('streak-days').textContent = streak + ' ngày';
    var codes = {};
    (r[1].data || []).forEach(function (x) { (x.error_codes || []).forEach(function (k) { codes[k] = (codes[k] || 0) + 1; }); });
    var top = Object.keys(codes).sort(function (a, b) { return codes[b] - codes[a]; })[0];
    $('top-error').hidden = !top;
    if (top) $('top-error-tag').textContent = top + ' · ' + codes[top] + ' lần';
  }

  async function loadHome() {
    show('home-view');
    say('home-msg', '');
    var now = new Date();
    $('home-date').textContent = DAYS_LONG[now.getDay()] + ', ' + now.getDate() + '/' + (now.getMonth() + 1);
    $('who-email').textContent = session.user.email;
    try {
      var up = await db.from('settings').upsert({ user_id: session.user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
      if (up.error) throw up.error;
      var st = await db.from('settings').select('*').maybeSingle();
      if (st.error) throw st.error;
      if (st.data) settings = st.data;

      var today = window.TWSrs.localDate(0);
      var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
      var doneToday = await db.from('reviews').select('id', { count: 'exact', head: true })
        .neq('question_type', 'tra_cuu').eq('mode', 'lich').gte('reviewed_at', dayStart.toISOString());
      if (doneToday.error) throw doneToday.error;
      var all = await db.from('words').select('id', { count: 'exact', head: true }).neq('status', 'moi');
      if (all.error) throw all.error;
      var due = await db.from('words').select('id', { count: 'exact', head: true }).neq('status', 'moi').lte('due_date', today);
      if (due.error) throw due.error;
      $('stat-words').textContent = all.count || 0;
      $('bank-entry-info').textContent = Math.min(all.count || 0, 99999) + ' từ bạn đã nạp vào kho';
      $('stat-due').textContent = due.count || 0;
      var cap = settings.max_reviews_per_day || 100, done = doneToday.count || 0, left = Math.max(0, cap - done);
      var n = due.count || 0;
      $('review-info').textContent = n ? n + ' từ đến hạn · ~' + Math.max(1, Math.round(Math.min(n, left) * 20 / 60)) + ' phút' +
        (done ? ' · đã ôn ' + done + '/' + cap + ' lượt' : '') : 'chưa có từ đến hạn';
      $('review-backlog').hidden = !(n > left);
      $('review-backlog').textContent = n > left ? 'Tồn đọng: ' + (n - left) + ' từ không kịp ôn hôm nay (tối đa ' + cap + ' lượt/ngày), sẽ dồn sang mai.' : '';
      $('review-start').disabled = false; // Ôn tập luôn mở; chỉ có từ đến hạn theo lịch ôn mới xuất hiện
      fillSettings();
      if (window.TWVerbs) window.TWVerbs.homeInfo();
      if (window.TWCommunity) window.TWCommunity.checkNew();
      if (window.TWRank) window.TWRank.load().then(function () { if (window.TWProfile) return window.TWProfile.loadMine(); }).catch(function (e) { $('rank-card').innerHTML = '<p class="muted small">Chưa tải được hạng: ' + esc(err(e)) + '</p>'; });
      await loadQueue();
      loadWeek().catch(function () {});
      window.TWTime.load(db, $('time-board')).catch(function (e) { $('time-board').innerHTML = '<p class="muted small" style="margin:0">Chưa tải được thời gian học: ' + esc(err(e)) + '</p>'; });
    } catch (e) {
      say('home-msg', err(e));
    }
  }

  // ---------- Hàng chờ: từ đã chuẩn bị nhưng chưa ghi nhận câu (chưa vào Kho từ) ----------
  var QUEUE_WARN_DAYS = 3, QUEUE_WARN_COUNT = 24;
  // Hàng chờ: tự xoá từ trùng với Kho từ hoặc trùng với từ chờ cũ hơn (giữ bản cũ nhất). Từ trong Kho từ không bị đụng tới.
  var queueChecked = false, queueOpen = {};
  async function cleanQueue() {
    if (queueChecked) return 0;
    queueChecked = true;
    var all = await db.from('words').select('id, word, status, created_at').order('created_at', { ascending: true }).limit(20000);
    if (all.error) return 0;
    var bank = all.data.filter(function (w) { return w.status !== 'moi'; }).map(function (w) { return w.word; });
    var r = P.dedupe(all.data.filter(function (w) { return w.status === 'moi'; }), bank, function (w) { return w.word; });
    if (!r.dropped.length) return 0;
    var ids = r.dropped.map(function (d) { return d.item.id; });
    var del = await db.from('words').delete().in('id', ids).eq('status', 'moi');
    if (del.error) return 0;
    var old = r.dropped.filter(function (d) { return d.reason === 'old'; }).length;
    window.TWUi.toast('Đã tự loại ' + ids.length + ' từ trùng khỏi hàng chờ');
    say('home-msg', 'Đã tự loại ' + ids.length + ' từ trùng khỏi hàng chờ: ' + r.dropped.map(function (d) { return d.item.word; }).slice(0, 8).join(', ') + (ids.length > 8 ? '…' : '') + '.', true);
    return ids.length;
  }
  async function loadQueue() {
    await cleanQueue().catch(function () {});
    var res = await db.from('words').select('id, word, meaning, created_at').eq('status', 'moi').order('created_at', { ascending: true });
    if (res.error) throw res.error;
    var going = await db.from('learn_sessions').select('id', { count: 'exact', head: true }).eq('status', 'dang_hoc');
    if (going.error) throw going.error;
    var q = res.data, n = q.length, live = liveState(), pr = learnPrefs();
    var resume = !!going.count && n > 0 && !!live;
    $('stat-ready').textContent = n ? '· ' + n : '';
    $('go-learn').setAttribute('data-has-queue', n ? '1' : '');
    if (n) {
      $('learn-title').textContent = resume ? 'Học tiếp phiên' : 'Học hàng chờ';
      $('learn-info').textContent = n + ' từ chờ đặt câu · ' + MODE_NAME[pr.mode];
    } else {
      $('learn-title').textContent = 'Học hàng chờ';
      $('learn-info').textContent = 'Hàng chờ trống';
    }
    var oldest = n ? new Date(q[0].created_at) : null;
    var days = oldest ? Math.floor((Date.now() - oldest.getTime()) / 86400000) : 0;
    var warn = n > QUEUE_WARN_COUNT || days > QUEUE_WARN_DAYS;
    $('queue-warn').hidden = !warn;
    if (warn) $('queue-warn').textContent = 'Tồn đọng: ' + n + ' từ chưa đặt câu' +
      (days > QUEUE_WARN_DAYS ? ', từ cũ nhất đã chờ ' + days + ' ngày' : '') +
      '. Các từ này chưa vào Kho từ nên chưa được ôn. Hãy học cho hết hàng chờ trước khi chuẩn bị thêm.';
    $('panel-learn').hidden = !n;
    // Hàng chờ chia khối theo ngày nạp (cũ nhất trước, đúng thứ tự phiên học lấy từ).
    // Mỗi khối là 1 dòng thu gọn: tên ngày + số từ; bấm để mở danh sách từ, mỗi từ có nút xoá.
    var groups = [], byDay = {};
    q.forEach(function (w) {
      var d = new Date(w.created_at), key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      if (!byDay[key]) { byDay[key] = { key: key, d: d, items: [] }; groups.push(byDay[key]); }
      byDay[key].items.push(w);
    });
    groups.sort(function (a, b) { return a.d - b.d; });
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var WD = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    $('queue-list').innerHTML = groups.map(function (g) {
      var d0 = new Date(g.d); d0.setHours(0, 0, 0, 0);
      var age = Math.round((today - d0) / 86400000);
      var dm = g.d.getDate() + '/' + (g.d.getMonth() + 1);
      var name = age === 0 ? 'Hôm nay' : age === 1 ? 'Hôm qua' : WD[g.d.getDay()] + ', ' + dm;
      var sub = (age <= 1 ? WD[g.d.getDay()] + ', ' + dm : 'Chờ ' + age + ' ngày') + ' · ' + g.items.length + ' từ';
      var old = age > QUEUE_WARN_DAYS, open = !!queueOpen[g.key];
      return '<div class="qd' + (old ? ' old' : '') + (open ? ' open' : '') + '" data-qday="' + g.key + '">' +
        '<button type="button" class="qd-h" aria-expanded="' + open + '">' +
          '<span class="qd-n">' + g.items.length + '</span>' +
          '<span class="qd-t"><b>' + name + '</b><small>' + sub + '</small></span>' +
          '<svg class="ic qd-chev"><use href="#i-chevron-right"/></svg></button>' +
        '<div class="qd-body"><div class="qd-in">' + g.items.map(function (w) {
          return '<div class="qw"><span class="qw-t"><b>' + esc(w.word) + '</b>' + (w.meaning ? '<small>' + esc(w.meaning) + '</small>' : '') + '</span>' +
            '<button type="button" class="qw-del" data-del-word="' + w.id + '" aria-label="Xoá ' + esc(w.word) + ' khỏi hàng chờ">' +
            '<svg class="ic"><use href="#i-trash-2"/></svg><span>Xoá</span></button></div>';
        }).join('') + '</div></div></div>';
    }).join('');
    $('queue-note').textContent = n ? 'Từ cũ nhất chờ từ ngày ' + oldest.getDate() + '/' + (oldest.getMonth() + 1) + ' · Chế độ học: ' + MODE_NAME[pr.mode] + ' (đổi trong Cài đặt)' : '';
  }
  $('go-learn').onclick = function () {
    if (!this.getAttribute('data-has-queue')) return openPrep();
    window.TWLearn.start(learnPrefs().mode);
  };

  function liveState() { try { return JSON.parse(localStorage.getItem('tw_live_session') || 'null'); } catch (e) { return null; } }
  var MODE_NAME = { flex: 'Linh hoạt', focus: 'Siêu tập trung' };
  // Chế độ học: lấy từ Cài đặt (tài khoản); nếu chưa có thì từ trình duyệt; mặc định Linh hoạt.
  function localPref(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function learnPrefs() {
    var m = settings.learn_mode || localPref('tw_mode_pref');
    return { mode: m === 'focus' ? 'focus' : 'flex' };
  }

  // Bấm tiêu đề khối: mở/thu danh sách. Xoá 2 chạm: chạm 1 hiện nút đỏ "Xoá", chạm 2 mới xoá.
  function disarm(except) {
    document.querySelectorAll('.qw-del.armed').forEach(function (x) { if (x !== except) x.classList.remove('armed'); });
  }
  document.addEventListener('click', function (e) { if (!e.target.closest('.qw-del')) disarm(null); });
  $('queue-list').addEventListener('click', async function (e) {
    var h = e.target.closest('.qd-h');
    if (h) {
      var box = h.parentNode, key = box.getAttribute('data-qday'), on = !box.classList.contains('open');
      box.classList.toggle('open', on);
      h.setAttribute('aria-expanded', on);
      if (on) queueOpen[key] = 1; else delete queueOpen[key];
      return;
    }
    var b = e.target.closest('[data-del-word]');
    if (!b) return;
    disarm(b);
    if (!b.classList.contains('armed')) { b.classList.add('armed'); return; }
    b.disabled = true;
    var row = b.closest('.qw');
    try {
      var r = await db.from('words').delete().eq('id', b.getAttribute('data-del-word')).eq('status', 'moi');
      if (r.error) throw r.error;
      row.classList.add('gone');
      setTimeout(function () { loadQueue().catch(function (ex) { say('home-msg', err(ex)); }); }, 220);
    } catch (ex) { b.disabled = false; say('home-msg', err(ex)); }
  });

  // ---------- Chuẩn bị phiên ----------
  function listWords() {
    return $('word-list').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function updateCount() {
    var n = listWords().length, need = settings.words_per_session;
    $('list-count').textContent = n + '/' + need;
    $('list-count').classList.toggle('full', n === need);
    $('p1-text').textContent = P.prompt1(listWords());
  }

  async function openPrep() {
    show('prep-view');
    say('prep-msg', '');
    loadDraft();
    updateCount();
    renderPreview();
    try {
      await loadKnown();
      var a = cleanList(), b = cleanParsed();
      var t = dupText(a, 'danh sách từ', b);
      if (t) say('prep-msg', t, true);
      renderPreview();
    } catch (e) { say('prep-msg', err(e)); }
  }

  // ---------- Tự loại từ trùng (không hỏi lại người dùng) ----------
  async function loadKnown() {
    var res = await db.from('words').select('word').limit(20000);
    if (res.error) throw res.error;
    knownWords = res.data.map(function (w) { return w.word; });
  }
  // Ô số 1: bỏ từ đã có trong Kho từ/hàng chờ hoặc gõ lặp. Trả về danh sách bị loại.
  function cleanList() {
    if (!knownWords) return [];
    var lines = listWords(), r = P.dedupe(lines, knownWords);
    if (!r.dropped.length) return [];
    $('word-list').value = r.keep.join('\n'); updateCount(); saveDraft();
    return r.dropped;
  }
  // Kết quả AI đã tách: bỏ từ trùng với Kho từ/hàng chờ hoặc trùng nhau trong danh sách.
  function cleanParsed() {
    if (!knownWords || !parsed.length) return [];
    var r = P.dedupe(parsed, knownWords, function (w) { return w.word; });
    if (!r.dropped.length) return [];
    parsed = r.keep; saveDraft();
    return r.dropped;
  }
  function dupText(drops, where, drops2) {
    var all = drops.concat(drops2 || []);
    if (!all.length) return '';
    var old = all.filter(function (d) { return d.reason === 'old'; }).length;
    var names = all.map(function (d) { var w = typeof d.item === 'string' ? d.item : d.item.word; return w; });
    return 'Đã tự loại ' + all.length + ' từ trùng' +
      (old ? ' (' + old + ' từ đã có trong Kho từ hoặc hàng chờ' + (all.length - old ? ', ' + (all.length - old) + ' từ lặp lại' : '') + ')' : ' (lặp lại trong ' + where + ')') +
      ': ' + names.slice(0, 8).join(', ') + (names.length > 8 ? '…' : '') + '.';
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (x) {}
      document.body.removeChild(ta);
      return ok;
    }
  }

  // ---------- Thêm từ chưa có (từ ô tìm kiếm) vào danh sách chuẩn bị ----------
  // Ghi thẳng vào bản nháp danh sách từ (ô số 1 của màn Chuẩn bị). Không đụng tới kho từ.
  function addToPrep(word) {
    var prepOpen = !$('prep-view').classList.contains('hidden');
    var d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
    d = d || {};
    var r = P.addToList(prepOpen ? $('word-list').value : (d.list || ''), word);
    if (!r.added) return { status: 'in_list', count: r.count };
    if (prepOpen) { $('word-list').value = r.text; updateCount(); saveDraft(); }
    else {
      d.list = r.text;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (e) { return { status: 'fail' }; }
    }
    return { status: 'added', count: r.count, hasResult: !!(prepOpen ? $('ai-result').value.trim() : d.result) };
  }
  // Ô gợi ý hiện dưới ô tìm kiếm khi từ chưa có trong kho.
  // Chấp nhận cả dạng từ điển: "Aufnahmeprüfung, -en (f.)" → "Aufnahmeprüfung"; "der Antrag, ¨-e" → "der Antrag".
  function cleanQuery(q) {
    return String(q || '').split(',')[0].replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[.;:!?]+$/, '').trim().replace(/\s+/g, ' ');
  }
  function addBox(q, state) {
    q = cleanQuery(q);
    if (!P.looksGerman(q)) return '';
    if (state === 'queue') return '<div class="add-prep" data-add-box><div>"<b>' + esc(q) + '</b>" đã có trong <b>hàng chờ</b>, đang chờ bạn đặt câu. Mở Trang chủ → Học hàng chờ để học.</div></div>';
    return '<div class="add-prep" data-add-box>' +
      '<div>"<b>' + esc(q) + '</b>" chưa có trong kho từ.</div>' +
      '<button type="button" class="btn sm" data-add-prep="' + esc(q) + '">' + window.TWIcon('plus') + 'Thêm vào danh sách chuẩn bị</button></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add-prep]');
    if (b) {
      var r = addToPrep(b.getAttribute('data-add-prep'));
      var box = b.closest('[data-add-box]');
      var go = ' <button type="button" class="link" data-goto-prep>Mở Chuẩn bị phiên →</button>';
      if (r.status === 'fail') box.innerHTML = '<div class="msg err" style="display:block">Trình duyệt chặn lưu tạm, không thêm được. Hãy gõ từ trực tiếp ở màn Chuẩn bị.</div>';
      else box.innerHTML = '<div>' + (r.status === 'added'
        ? 'Đã thêm "<b>' + esc(b.getAttribute('data-add-prep')) + '</b>" vào danh sách chuẩn bị (' + r.count + ' từ).'
        : 'Từ này đã có sẵn trong danh sách chuẩn bị (' + r.count + ' từ).') +
        (r.hasResult ? '<div class="muted small">Danh sách đã có kết quả AI: nhớ copy lại Prompt 1 để tra cả từ mới.</div>' : '') +
        go + '</div>';
      return;
    }
    if (e.target.closest('[data-goto-prep]')) {
      $('search-modal').hidden = true;
      openPrep();
    }
  });

  $('word-list').addEventListener('input', function () { updateCount(); saveDraft(); });
  // Gõ xong (rời ô) thì tự loại từ trùng ngay.
  $('word-list').addEventListener('change', function () {
    var t = dupText(cleanList(), 'danh sách từ');
    if (t) { say('prep-msg', t, true); window.TWUi.toast(t.split(' (')[0].split(':')[0]); }
  });
  $('ai-result').addEventListener('input', saveDraft);

  $('copy-p1').onclick = async function () {
    var t = dupText(cleanList(), 'danh sách từ');
    var words = listWords();
    if (t && !words.length) return say('prep-msg', t + ' Không còn từ mới nào để tra.', true);
    if (!words.length) return say('prep-msg', 'Nhập ít nhất 1 từ ở ô số 1 trước.');
    var ok = await copyText(P.prompt1(words));
    say('prep-msg', (t ? t + ' ' : '') + (ok ? 'Đã copy prompt với ' + words.length + ' từ. Mở công cụ AI (Gemini, ChatGPT…) và dán vào.' : 'Không copy được. Mở "Xem nội dung prompt" và copy tay.'), ok);
  };

  $('parse-btn').onclick = function () {
    var text = $('ai-result').value;
    if (!text.trim()) return say('prep-msg', 'Chưa dán câu trả lời của AI.');
    var found = P.parseWords(text);
    if (!found.length) return say('prep-msg', 'Không tìm thấy khối ###TAGESWORT### nào. Hãy copy bằng nút Copy ở góc khung code của AI rồi dán lại.');
    parsed = found;
    var t = dupText(cleanParsed(), 'kết quả AI');
    saveDraft();
    renderPreview();
    if (!parsed.length) return say('prep-msg', t + ' Không còn từ mới nào để lưu.', true);
    var bad = parsed.filter(function (w) { return w.problems.length; }).length;
    say('prep-msg', 'Tách được ' + parsed.length + ' từ mới' + (bad ? ', ' + bad + ' từ cần sửa (viền đỏ).' : '.') + (t ? ' ' + t : ''), !bad);
    if (t) window.TWUi.toast(t.split(' (')[0].split(':')[0]);
    $('preview-step').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  var FIELDS = [
    ['word', 'Từ vựng (mạo từ, số nhiều)', 'full'],
    ['ipa', 'IPA', ''],
    ['meaning', 'Nghĩa phổ biến nhất', ''],
    ['prep_kasus', 'Giới từ + Kasus', 'full'],
    ['example', 'Câu mẫu', 'full'],
    ['example_vi', 'Nghĩa câu mẫu', 'full'],
    ['suggest_vi', 'Câu gợi ý để bạn dịch (tiếng Việt)', 'full'],
    ['hint', 'Từ gợi ý cho câu (ngăn bằng ;)', 'full']
  ];


  function renderPreview() {
    $('preview-step').hidden = !parsed.length;
    if (!parsed.length) return;
    var need = settings.words_per_session;
    $('preview-count').textContent = parsed.length + '/' + need + ' từ';
    $('preview-count').classList.toggle('full', parsed.length === need);
    $('preview').innerHTML = parsed.map(function (w, i) {
      w.problems = P.checkWord(w);
      var typeOpts = P.WORD_TYPES.map(function (t) {
        return '<option' + (t === w.word_type ? ' selected' : '') + '>' + esc(t) + '</option>';
      }).join('');
      if (w.word_type && P.WORD_TYPES.indexOf(w.word_type) < 0) typeOpts = '<option selected>' + esc(w.word_type) + '</option>' + typeOpts;
      if (!w.word_type) typeOpts = '<option value="" selected>— chọn —</option>' + typeOpts;
      return '<div class="wcard' + (w.problems.length ? ' bad' : '') + '" data-i="' + i + '">' +
        '<div class="wcard-h"><span class="num">' + (i + 1) + '</span><b>' + esc(w.word || '(chưa có từ)') + '</b>' +
        '<button class="del" title="Bỏ từ này" aria-label="Bỏ từ này" data-remove="' + i + '">' + window.TWIcon('x') + '</button></div>' +
        '<div class="grid2"><div class="full"><label>Loại từ</label><select data-f="word_type">' + typeOpts + '</select></div>' +
        FIELDS.map(function (f) {
          return '<div class="' + f[2] + '"><label>' + f[1] + '</label><input data-f="' + f[0] + '" value="' + esc(w[f[0]]) + '"></div>';
        }).join('') + '</div>' +
        (w.problems.length ? '<ul class="probs">' + w.problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' : '') +
        '</div>';
    }).join('');
  }

  // Sửa tay: cập nhật dữ liệu, chỉ vẽ lại khi rời ô (để không mất con trỏ khi gõ).
  $('preview').addEventListener('input', function (e) {
    var f = e.target.getAttribute('data-f');
    var card = e.target.closest('.wcard');
    if (!f || !card) return;
    parsed[+card.getAttribute('data-i')][f] = e.target.value.trim();
    saveDraft();
  });
  $('preview').addEventListener('change', function () { renderPreview(); });
  $('preview').addEventListener('click', function (e) {
    var i = e.target.getAttribute('data-remove');
    if (i == null) return;
    parsed.splice(+i, 1);
    saveDraft();
    renderPreview();
  });

  $('save-btn').onclick = async function () {
    renderPreview();
    var blocking = parsed.filter(function (w) { return !w.word || !w.meaning || !w.example; });
    if (blocking.length) return say('prep-msg', 'Còn ' + blocking.length + ' từ thiếu từ/nghĩa/câu mẫu. Sửa hoặc bỏ (✕) trước khi lưu.');
    var btn = $('save-btn');
    btn.disabled = true;
    try {
      // Kiểm tra lại với dữ liệu mới nhất (có thể vừa thêm từ ở máy khác) rồi tự loại trùng.
      await loadKnown();
      var t = dupText(cleanParsed(), 'kết quả AI');
      if (!parsed.length) { renderPreview(); return say('prep-msg', t + ' Không còn từ mới nào để lưu.', true); }
      // Từ mới vào hàng chờ (chưa vào Kho từ cho đến khi được ghi nhận câu trong phiên học).
      var rows = parsed.map(function (w) {
        return { word_type: w.word_type || null, word: w.word, ipa: w.ipa || null,
                 meaning: w.meaning, prep_kasus: w.prep_kasus || null, example: w.example, example_vi: w.example_vi || null,
                 suggest_vi: P.packSuggest(w.suggest_vi, w.hint) || null };
      });
      var ins = await db.from('words').insert(rows);
      if (ins.error) throw ins.error;
      var n = rows.length;
      queueChecked = false;
      parsed = []; $('word-list').value = ''; $('ai-result').value = '';
      clearDraft();
      await loadHome();
      window.TWUi.toast('Đã thêm ' + n + ' từ vào hàng chờ' + (t ? ' · ' + t.split(' (')[0].split(':')[0].replace('Đã tự loại', 'đã loại') : ''));
    } catch (e) {
      say('prep-msg', err(e));
    } finally {
      btn.disabled = false;
    }
  };

  // ---------- Xoá dữ liệu do người dùng chọn ----------
  $('reset-btn').onclick = async function () {
    if ($('reset-confirm').value.trim().toUpperCase() !== 'XOA') return say('reset-data-msg', 'Gõ đúng chữ XOA để xác nhận.');
    var kind = document.querySelector('input[name="reset-kind"]:checked').value;
    var uid = session.user.id, btn = $('reset-btn');
    btn.disabled = true;
    try {
      var r;
      r = await db.from('reviews').delete().eq('user_id', uid); if (r.error) throw r.error;
      r = await db.from('sentences').delete().eq('user_id', uid); if (r.error) throw r.error;
      if (kind === 'all') {
        r = await db.from('words').delete().eq('user_id', uid); if (r.error) throw r.error;
        r = await db.from('learn_sessions').delete().eq('user_id', uid); if (r.error) throw r.error;
      } else {
        r = await db.from('words').update({ status: 'moi', due_date: null, ease: 2.5, interval_days: 0, reps: 0, lapses: 0, learn_seconds: null })
          .eq('user_id', uid); if (r.error) throw r.error;
        // Không còn câu nào nên mọi từ quay về hàng chờ; xoá các phiên cũ.
        r = await db.from('learn_sessions').delete().eq('user_id', uid); if (r.error) throw r.error;
      }
      try { localStorage.removeItem('tw_live_session'); } catch (x) {}
      $('reset-confirm').value = '';
      await loadHome();
      window.TWUi.toast(kind === 'all' ? 'Đã xoá toàn bộ dữ liệu' : 'Đã xoá lịch sử học, kho từ vẫn giữ nguyên');
    } catch (e) {
      say('reset-data-msg', err(e));
    } finally { btn.disabled = false; }
  };

  // ---------- Chế độ học (đổi lúc nào cũng được, lưu ngay) ----------
  var HINT_MODE = {
    flex: 'Được tạm dừng, ra menu, bỏ qua từ (từ bỏ qua quay lại hàng chờ). Đồng hồ chỉ chạy khi bạn đang thao tác.',
    focus: 'Phải đặt câu, chấm và ghi nhận hết các từ đã chuẩn bị mới xong phiên. Không tạm dừng, không thoát; vẫn tra cứu được. Đóng trang thì đồng hồ dừng. Khi bật Đấu xếp hạng: Luyện Rank cộng x2, trừ x1.5.'
  };
  function paintModes() {
    var pr = learnPrefs();
    document.querySelectorAll('[data-set-mode]').forEach(function (b) {
      var on = b.getAttribute('data-set-mode') === pr.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    $('hint-mode').textContent = HINT_MODE[pr.mode];
  }
  async function saveMode(field, value) {
    var old = settings[field];
    settings[field] = value;
    try { localStorage.setItem('tw_mode_pref', value); } catch (x) {}
    paintModes();
    var upd = {}; upd[field] = value;
    var r = await db.from('settings').update(upd).eq('user_id', session.user.id);
    if (r.error) {
      // Chưa lưu được lên tài khoản: vẫn dùng trên trình duyệt này.
      if (old === undefined) delete settings[field]; else settings[field] = old;
      paintModes();
      return say('mode-msg', 'Chưa lưu lên tài khoản được (' + err(r.error) + '). Lựa chọn vẫn dùng trên trình duyệt này.');
    }
    say('mode-msg', '');
    if (window.TWRank) window.TWRank.paint();
    window.TWUi.toast(value === 'focus' && window.TWRank && window.TWRank.on() ? 'Đã bật Siêu tập trung · Luyện Rank x2' : 'Đã lưu. Áp dụng khi bắt đầu hoặc học tiếp phiên');
    loadQueue().catch(function () {});
  }
  // Gắn trực tiếp vào nhóm nút Chế độ học (trang Cài đặt có nhiều khung .mode-box).
  document.querySelector('[data-set-mode]').parentNode.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-set-mode]');
    if (b) saveMode('learn_mode', b.getAttribute('data-set-mode'));
  });

  // ---------- Cài đặt học ----------
  function fillSettings() {
    paintModes();
    $('set-max').value = settings.max_reviews_per_day || 100;
    $('set-wps').value = settings.words_per_session || 12;
    $('set-trend').value = Math.round((settings.trend_threshold || 0.2) * 100);
  }
  $('set-save').onclick = async function () {
    var max = parseInt($('set-max').value, 10), wps = parseInt($('set-wps').value, 10), tr = parseInt($('set-trend').value, 10);
    if (!(max >= 1 && max <= 1000) || !(wps >= 1 && wps <= 50) || !(tr >= 5 && tr <= 100))
      return say('set-msg', 'Giá trị chưa hợp lệ: lượt ôn 1–1000, số từ gợi ý 1–50, ngưỡng 5–100%.');
    this.disabled = true;
    var r = await db.from('settings').update({ max_reviews_per_day: max, words_per_session: wps, trend_threshold: tr / 100 })
      .eq('user_id', session.user.id).select().maybeSingle();
    this.disabled = false;
    if (r.error) return say('set-msg', err(r.error));
    if (r.data) settings = r.data;
    say('set-msg', '');
    window.TWUi.toast('Đã lưu cài đặt');
  };

  // ---------- Giao diện: Sáng / Tối / Tự động theo giờ ----------
  function paintTheme() {
    var t = window.TWTheme.prefs(), k = window.TWTheme.skin();
    document.querySelectorAll('[data-skin-pick]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-skin-pick') === k)); });
    $('theme-classic').hidden = !!k;
    document.querySelectorAll('[data-theme-mode]').forEach(function (b) {
      var on = b.getAttribute('data-theme-mode') === t.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-auto-row]').forEach(function (r) { r.hidden = t.mode !== 'auto'; });
    $('theme-light').value = t.light; $('theme-dark').value = t.dark;
    $('theme-note').textContent = t.mode === 'auto' ? 'Tự động: đổi theo giờ trên điện thoại của bạn. Lưu trên thiết bị này.' :
      'Lựa chọn này lưu trên thiết bị này.';
  }
  document.querySelector('.skin-pick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin-pick]');
    if (!b) return;
    window.TWTheme.setSkin(b.getAttribute('data-skin-pick'));
    paintTheme();
  });
  document.querySelector('.theme-pick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-mode]');
    if (!b) return;
    window.TWTheme.setMode(b.getAttribute('data-theme-mode'));
    paintTheme();
  });
  ['theme-light', 'theme-dark'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      window.TWTheme.setTimes($('theme-light').value, $('theme-dark').value);
      paintTheme();
      window.TWUi.toast('Đã lưu giờ đổi nền');
    });
  });

  // ---------- Điều hướng: thanh tab dưới ----------
  function openSettings() {
    show('settings-view');
    $('who-email').textContent = session.user.email;
    fillSettings();
    paintTheme();
    if (window.TWAdmin) window.TWAdmin.load();
    if (window.TWRank) window.TWRank.load().then(window.TWRank.paintSettings).then(function () { if (window.TWProfile) return window.TWProfile.loadMine(); }).catch(function (e) { say('rank-set-msg', err(e)); });
  }
  function leaving() {
    if (window.TWVerbs && window.TWVerbs.leave) window.TWVerbs.leave();
    if (window.TWNotes) window.TWNotes.leave();
  }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b || !session) return;
    var t = b.getAttribute('data-tab');
    if (t !== 'verbs') leaving();
    if (window.TWLesenUi) window.TWLesenUi.leave();
    if (window.TWSprechenUi) window.TWSprechenUi.leave();
    if (window.TWGrammarUi) window.TWGrammarUi.leave();
    if (t === 'home') return loadHome();
    if (t === 'guide') return show('guide-view');
    if (t === 'notes') return window.TWNotes.open();
    if (t === 'community') return window.TWCommunity.open();
    if (t === 'settings') return openSettings();
  });
  // Menu Trang chủ
  $('farm-start').onclick = function () { window.TWReview.start('tu_do'); };
  $('open-bank').onclick = function () { window.TWBank.open(); };
  $('open-verb-review').onclick = function () { leaving(); window.TWVerbs.open('review'); };
  $('open-feedback').onclick = function () { window.TWFeedback.open(); };
  $('open-errors').onclick = function () { window.TWErrors.open(); };
  $('open-lesen').onclick = function () { window.TWLesenUi.open(); };
  $('open-grammar').onclick = function () { window.TWGrammarUi.open(); };
  $('open-sprechen').onclick = function () { window.TWSprechenUi.open(); };
  $('open-nap').onclick = function () { window.TWNapUi.open(); };
  $('open-hoso').onclick = function () { window.TWHoSo.open(); };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav]');
    if (b && b.getAttribute('data-nav') === 'prep') openPrep();
  });
  $('top-error').onclick = function () { window.TWErrors.open(); };
  $('prep-back').onclick = loadHome;

  window.TWApp = {
    esc: esc, say: say, show: show, copyText: copyText, err: err, addBox: addBox, cleanQuery: cleanQuery, addToPrep: addToPrep, openPrep: function () { return openPrep(); },
    home: function () { return loadHome(); },
    settingsView: openSettings,
    db: function () { return db; },
    session: function () { return session; },
    settings: function () { return settings; },
    start: function (s) {
      var sameUser = session && session.user.id === s.user.id;
      session = s; db = window.twDb;
      // Phiên đăng nhập tự làm mới (mỗi giờ) không được kéo người dùng về trang chủ.
      var inApp = ['home-view', 'settings-view', 'prep-view', 'learn-view', 'summary-view', 'errors-view', 'review-view', 'rv-summary-view', 'bank-view', 'word-view', 'verbs-view', 'verb-view', 'vrv-view', 'vrv-summary-view', 'rank-view', 'guide-view', 'notes-view', 'note-view', 'feedback-view', 'community-view', 'notif-view', 'lesen-view', 'lesen-do-view', 'sp-view', 'sp-part-view', 'sp-result-view', 'sp-err-view', 'gr-view', 'gr-day-view', 'nap-view', 'nap-done-view', 'hs-view', 'gr-run-view', 'gr-result-view', 'gr-err-view', 'gr-rep-view', 'gr-prac-view', 'gr-prof-view', 'gr-topic-view'].some(function (v) { return !$(v).classList.contains('hidden'); });
      if (sameUser && inApp) return;
      loadHome();
    }
  };
})();
