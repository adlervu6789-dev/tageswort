// Trang chủ + màn hình Chuẩn bị phiên (bước 2).
(function () {
  'use strict';
  var P = window.TWPrompts;
  var $ = function (id) { return document.getElementById(id); };
  var db, session, settings = { words_per_session: 12 };
  var parsed = [];          // từ đã tách, đang xem trước
  var bankKeys = {};        // khoá các từ đã có trong kho → để báo trùng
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
    $('main').classList.toggle('wide', view === 'prep-view' || view === 'learn-view' || view === 'review-view' || view === 'bank-view' || view === 'word-view' || /^(verbs|verb|vrv)-view$/.test(view));
    window.scrollTo(0, 0);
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
      db.from('reviews').select('reviewed_at, correct').neq('question_type', 'tra_cuu').gte('reviewed_at', since.toISOString()).limit(5000),
      db.from('sentences').select('created_at, error_codes').eq('result', 'sai').gte('created_at', since.toISOString()).limit(2000),
      db.from('words').select('updated_at').neq('status', 'moi').gte('updated_at', since.toISOString()).limit(2000)
    ]);
    if (r[0].error) throw r[0].error;
    var per = {}, ok = 0;
    r[0].data.forEach(function (x) { var k = dayKey(new Date(x.reviewed_at)); per[k] = (per[k] || 0) + 1; if (x.correct) ok++; });
    (r[2].data || []).forEach(function (x) { var k = dayKey(new Date(x.updated_at)); if (!per[k]) per[k] = 0.5; });
    $('stat-rate').textContent = r[0].data.length ? Math.round(ok / r[0].data.length * 100) + '%' : '–';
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
        .neq('question_type', 'tra_cuu').gte('reviewed_at', dayStart.toISOString());
      if (doneToday.error) throw doneToday.error;
      var all = await db.from('words').select('id', { count: 'exact', head: true });
      if (all.error) throw all.error;
      var due = await db.from('words').select('id', { count: 'exact', head: true }).lte('due_date', today);
      if (due.error) throw due.error;
      $('stat-words').textContent = all.count || 0;
      $('stat-due').textContent = due.count || 0;
      var cap = settings.max_reviews_per_day || 100, done = doneToday.count || 0, left = Math.max(0, cap - done);
      var n = due.count || 0;
      $('review-info').textContent = n ? n + ' từ đến hạn · khoảng ' + Math.max(1, Math.round(Math.min(n, left) * 20 / 60)) + ' phút' +
        (done ? ' · đã ôn ' + done + '/' + cap + ' lượt' : '') : 'Hôm nay chưa có từ nào đến hạn ôn';
      $('review-backlog').hidden = !(n > left);
      $('review-backlog').textContent = n > left ? 'Tồn đọng: ' + (n - left) + ' từ không kịp ôn hôm nay (tối đa ' + cap + ' lượt/ngày), sẽ dồn sang mai.' : '';
      $('review-start').disabled = !n || !left;
      fillSettings();
      if (window.TWVerbs) window.TWVerbs.homeInfo();
      await loadSessions();
      loadWeek().catch(function () {});
      window.TWTime.load(db, $('time-board')).catch(function (e) { $('time-board').innerHTML = '<p class="muted small" style="margin:0">Chưa tải được thời gian học: ' + esc(err(e)) + '</p>'; });
    } catch (e) {
      say('home-msg', err(e));
    }
  }

  async function loadSessions() {
    var res = await db.from('learn_sessions')
      .select('id, created_at, status, words(word, meaning)')
      .in('status', ['chuan_bi', 'dang_hoc']).order('created_at', { ascending: false });
    if (res.error) throw res.error;
    var box = $('session-list');
    $('stat-ready').textContent = res.data.length ? '· ' + res.data.length : '';
    sessions = res.data;
    var first = res.data.slice().sort(function (a, b) { return (b.status === 'dang_hoc') - (a.status === 'dang_hoc'); })[0];
    $('go-learn').disabled = !first;
    $('go-learn').setAttribute('data-start-session', first ? first.id : '');
    if (first) {
      var fd = new Date(first.created_at), live = liveState();
      var resume = first.status === 'dang_hoc' && live && live.sessionId === first.id;
      $('learn-title').textContent = (resume ? 'Học tiếp phiên ' : 'Học phiên ') + fd.getDate() + '/' + (fd.getMonth() + 1);
      $('learn-info').textContent = first.words.length + ' từ · ' + (learnPrefs().timer === 'bam_gio' ? 'bấm giờ chủ động' : '5 phút/từ') +
        (first.status === 'dang_hoc' ? ' · đang học dở' : ' · chưa học');
    } else {
      $('learn-title').textContent = 'Học phiên đã chuẩn bị';
      $('learn-info').textContent = 'Chưa có phiên nào. Hãy chuẩn bị phiên mới.';
    }
    $('panel-learn').hidden = res.data.length < 2;
    if (!res.data.length) { box.innerHTML = ''; return; }
    box.innerHTML = res.data.map(function (s) {
      var d = new Date(s.created_at);
      var when = 'Phiên ' + d.getDate() + '/' + (d.getMonth() + 1) + ' · ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      var n = s.words.length, mins = Math.round(n * settings.seconds_per_word / 60);
      var going = s.status === 'dang_hoc';
      return '<div class="sess"><div class="sess-h"><b>' + esc(when) + '</b>' +
        '<span class="muted small">' + n + ' từ · khoảng ' + mins + ' phút' + (going ? ' · đang học dở' : '') + '</span>' +
        (going ? '' : '<button class="del" data-del-session="' + s.id + '">Xoá</button>') + '</div>' +
        '<div class="sess-words">' + s.words.map(function (w) { return esc(w.word); }).join(' · ') + '</div>' +
        sessionButtons(s, going) + '</div>';
    }).join('');
  }
  var sessions = [];
  $('go-learn').onclick = function () {
    var id = this.getAttribute('data-start-session');
    if (!id) return openPrep();
    var pr = learnPrefs(); window.TWLearn.start(id, pr.mode, pr.timer);
  };

  function liveState() { try { return JSON.parse(localStorage.getItem('tw_live_session') || 'null'); } catch (e) { return null; } }
  var MODE_NAME = { flex: 'Linh hoạt', focus: 'Siêu tập trung' };
  var TIMER_NAME = { dem_nguoc: 'Đếm ngược 5 phút', bam_gio: 'Bấm giờ chủ động' };
  // Cách học hiện tại: lấy từ Cài đặt (tài khoản); nếu chưa có thì từ trình duyệt; mặc định linh hoạt + đếm ngược.
  function localPref(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function learnPrefs() {
    var t = settings.timer_mode || localPref('tw_timer_pref'), m = settings.learn_mode || localPref('tw_mode_pref');
    return { timer: t === 'bam_gio' ? 'bam_gio' : 'dem_nguoc', mode: m === 'focus' ? 'focus' : 'flex' };
  }
  function sessionButtons(s, going) {
    var live = liveState(), pr = learnPrefs();
    var resume = going && live && live.sessionId === s.id;
    return '<div class="sess-actions"><button class="btn sec" data-start-session="' + s.id + '">' +
      window.TWIcon('play') + (resume ? 'Học tiếp' : 'Bắt đầu học') + '</button></div>' +
      '<p class="muted sess-mode">' + MODE_NAME[pr.mode] + ' · ' + TIMER_NAME[pr.timer] +
      ' · <button type="button" class="link" data-open-settings="1">đổi trong Cài đặt</button></p>';
  }

  $('session-list').addEventListener('click', async function (e) {
    var startId = e.target.getAttribute('data-start-session');
    if (startId) { var pr = learnPrefs(); return window.TWLearn.start(startId, pr.mode, pr.timer); }
    if (e.target.getAttribute('data-open-settings')) return openSettings();
    var id = e.target.getAttribute('data-del-session');
    if (!id) return;
    if (!window.confirm('Xoá phiên này và các từ trong phiên? Không khôi phục được.')) return;
    try {
      var r1 = await db.from('words').delete().eq('session_id', id);
      if (r1.error) throw r1.error;
      var r2 = await db.from('learn_sessions').delete().eq('id', id);
      if (r2.error) throw r2.error;
      await loadHome();
    } catch (ex) { say('home-msg', err(ex)); }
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
      var res = await db.from('words').select('word');
      if (res.error) throw res.error;
      bankKeys = {};
      res.data.forEach(function (w) { bankKeys[P.wordKey(w.word)] = w.word; });
      renderPreview();
    } catch (e) { say('prep-msg', err(e)); }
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
  function addBox(q) {
    q = String(q || '').trim().replace(/\s+/g, ' ');
    if (!P.looksGerman(q)) return '';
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
        (r.hasResult ? '<div class="muted small">Danh sách đã có kết quả Gemini: nhớ copy lại Prompt 1 để tra cả từ mới.</div>' : '') +
        go + '</div>';
      return;
    }
    if (e.target.closest('[data-goto-prep]')) {
      $('search-modal').hidden = true;
      openPrep();
    }
  });

  $('word-list').addEventListener('input', function () { updateCount(); saveDraft(); });
  $('ai-result').addEventListener('input', saveDraft);

  $('copy-p1').onclick = async function () {
    var words = listWords();
    if (!words.length) return say('prep-msg', 'Nhập ít nhất 1 từ ở ô số 1 trước.');
    var ok = await copyText(P.prompt1(words));
    say('prep-msg', ok ? 'Đã copy prompt với ' + words.length + ' từ. Mở Gemini và dán vào (Ctrl+V).' : 'Không copy được. Mở "Xem nội dung prompt" và copy tay.', ok);
  };

  $('parse-btn').onclick = function () {
    var text = $('ai-result').value;
    if (!text.trim()) return say('prep-msg', 'Chưa dán câu trả lời của Gemini.');
    var found = P.parseWords(text);
    if (!found.length) return say('prep-msg', 'Không tìm thấy khối ###TAGESWORT### nào. Kiểm tra Gemini đã trả đúng khuôn chưa.');
    parsed = found;
    saveDraft();
    renderPreview();
    var bad = parsed.filter(function (w) { return w.problems.length; }).length;
    say('prep-msg', 'Tách được ' + parsed.length + ' từ' + (bad ? ', ' + bad + ' từ cần sửa (viền đỏ).' : '.'), !bad);
    $('preview-step').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  var FIELDS = [
    ['word', 'Từ vựng (mạo từ, số nhiều)', 'full'],
    ['ipa', 'IPA', ''],
    ['meaning', 'Nghĩa phổ biến nhất', ''],
    ['prep_kasus', 'Giới từ + Kasus', 'full'],
    ['example', 'Câu mẫu', 'full'],
    ['example_vi', 'Nghĩa câu mẫu', 'full']
  ];

  function duplicateNote(w, i) {
    var key = P.wordKey(w.word);
    if (!key) return '';
    if (bankKeys[key]) return 'Đã có trong kho: ' + bankKeys[key];
    for (var j = 0; j < i; j++) if (P.wordKey(parsed[j].word) === key) return 'Trùng với từ số ' + (j + 1) + ' trong danh sách này';
    return '';
  }

  function renderPreview() {
    $('preview-step').hidden = !parsed.length;
    if (!parsed.length) return;
    var need = settings.words_per_session;
    $('preview-count').textContent = parsed.length + '/' + need + ' từ';
    $('preview-count').classList.toggle('full', parsed.length === need);
    $('preview').innerHTML = parsed.map(function (w, i) {
      w.problems = P.checkWord(w);
      var dup = duplicateNote(w, i);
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
        (dup ? '<div class="warn">' + esc(dup) + '</div>' : '') +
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
    var dups = parsed.filter(function (w, i) { return duplicateNote(w, i); });
    if (dups.length && !window.confirm(dups.length + ' từ bị trùng (xem dòng ghi chú màu vàng). Vẫn lưu?')) return;

    var btn = $('save-btn');
    btn.disabled = true;
    try {
      var s = await db.from('learn_sessions').insert({}).select('id').single();
      if (s.error) throw s.error;
      var rows = parsed.map(function (w) {
        return { session_id: s.data.id, word_type: w.word_type || null, word: w.word, ipa: w.ipa || null,
                 meaning: w.meaning, prep_kasus: w.prep_kasus || null, example: w.example, example_vi: w.example_vi || null };
      });
      var ins = await db.from('words').insert(rows);
      if (ins.error) {
        await db.from('learn_sessions').delete().eq('id', s.data.id);
        throw ins.error;
      }
      var n = rows.length;
      parsed = []; $('word-list').value = ''; $('ai-result').value = '';
      clearDraft();
      await loadHome();
      window.TWUi.toast('Đã lưu ' + n + ' từ vào kho');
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
        r = await db.from('learn_sessions').update({ status: 'chuan_bi', started_at: null, ended_at: null, total_seconds: null })
          .eq('user_id', uid); if (r.error) throw r.error;
      }
      try { localStorage.removeItem('tw_live_session'); } catch (x) {}
      $('reset-confirm').value = '';
      await loadHome();
      window.TWUi.toast(kind === 'all' ? 'Đã xoá toàn bộ dữ liệu' : 'Đã xoá lịch sử học, kho từ vẫn giữ nguyên');
    } catch (e) {
      say('reset-data-msg', err(e));
    } finally { btn.disabled = false; }
  };

  // ---------- Cách học: đồng hồ + chế độ (đổi lúc nào cũng được, lưu ngay) ----------
  var HINT_TIMER = {
    dem_nguoc: 'Mỗi từ 5 phút, hết giờ tự sang từ sau.',
    bam_gio: 'Đồng hồ đếm lên; thấy đã thuộc thì tự bấm "Từ tiếp theo". Đóng trang thì đồng hồ dừng.'
  };
  var HINT_MODE = {
    flex: 'Được tạm dừng, ra menu, tra cứu. Đổi cài đặt giữa chừng: tạm dừng → Cài đặt → Học tiếp.',
    focus: 'Không dừng, không thoát; vẫn tra cứu được nhưng đồng hồ không dừng và chạy cả khi đóng trang.'
  };
  function paintModes() {
    var pr = learnPrefs();
    document.querySelectorAll('[data-set-timer]').forEach(function (b) {
      var on = b.getAttribute('data-set-timer') === pr.timer; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-set-mode]').forEach(function (b) {
      var on = b.getAttribute('data-set-mode') === pr.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    $('hint-timer').textContent = HINT_TIMER[pr.timer];
    $('hint-mode').textContent = HINT_MODE[pr.mode];
  }
  async function saveMode(field, value) {
    var old = settings[field];
    settings[field] = value;
    try { localStorage.setItem(field === 'timer_mode' ? 'tw_timer_pref' : 'tw_mode_pref', value); } catch (x) {}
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
    window.TWUi.toast('Đã lưu. Áp dụng khi bắt đầu hoặc học tiếp phiên');
    loadSessions().catch(function () {});
  }
  document.querySelector('.mode-box').addEventListener('click', function (e) {
    var t = e.target.getAttribute('data-set-timer'), m = e.target.getAttribute('data-set-mode');
    if (t) saveMode('timer_mode', t);
    else if (m) saveMode('learn_mode', m);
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
    var t = window.TWTheme.prefs();
    document.querySelectorAll('[data-theme-mode]').forEach(function (b) {
      var on = b.getAttribute('data-theme-mode') === t.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    document.querySelectorAll('[data-auto-row]').forEach(function (r) { r.hidden = t.mode !== 'auto'; });
    $('theme-light').value = t.light; $('theme-dark').value = t.dark;
    $('theme-note').textContent = t.mode === 'auto' ? 'Tự động: đổi theo giờ trên điện thoại của bạn. Lưu trên thiết bị này.' :
      'Lựa chọn này lưu trên thiết bị này.';
  }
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
  }
  function leaving() { if (window.TWVerbs && window.TWVerbs.leave) window.TWVerbs.leave(); }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b || !session) return;
    var t = b.getAttribute('data-tab');
    if (t !== 'verbs') leaving();
    if (t === 'home') return loadHome();
    if (t === 'bank') return window.TWBank.open();
    if (t === 'verbs') return window.TWVerbs.open();
    if (t === 'errors') return window.TWErrors.open();
    if (t === 'settings') return openSettings();
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav]');
    if (b && b.getAttribute('data-nav') === 'prep') openPrep();
  });
  $('top-error').onclick = function () { window.TWErrors.open(); };
  $('prep-back').onclick = loadHome;

  window.TWApp = {
    esc: esc, say: say, show: show, copyText: copyText, err: err, addBox: addBox,
    home: function () { return loadHome(); },
    settingsView: openSettings,
    db: function () { return db; },
    session: function () { return session; },
    settings: function () { return settings; },
    start: function (s) {
      var sameUser = session && session.user.id === s.user.id;
      session = s; db = window.twDb;
      // Phiên đăng nhập tự làm mới (mỗi giờ) không được kéo người dùng về trang chủ.
      var inApp = ['home-view', 'settings-view', 'prep-view', 'learn-view', 'summary-view', 'errors-view', 'review-view', 'rv-summary-view', 'bank-view', 'word-view', 'verbs-view', 'verb-view', 'vrv-view', 'vrv-summary-view'].some(function (v) { return !$(v).classList.contains('hidden'); });
      if (sameUser && inApp) return;
      loadHome();
    }
  };
})();
