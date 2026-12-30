// Trang chủ + màn hình Chuẩn bị phiên (bước 2).
(function () {
  'use strict';
  var P = window.TWPrompts;
  var $ = function (id) { return document.getElementById(id); };
  var db, session;
  var parsed = [];          // từ đã tách, đang xem trước
  var knownWords = null;    // mọi từ đã có (Kho từ + túi hạt giống) → để tự loại từ trùng khi chuẩn bị
  var DRAFT_KEY = 'tw_prep_draft';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function say(id, text, ok) {
    if (id === 'home-msg') { say('realm-msg', text, ok); say('garden-msg', text, ok); } // túi hạt giống nằm trong Vườn của bạn: báo ở mọi màn liên quan
    var el = $(id);
    el.textContent = text || '';
    el.className = 'msg' + (text ? (ok ? ' ok' : ' err') : '');
  }
  function show(view) {
    window.twShow(view);
    window.TWRealmTime.enter(view, realm);
    window.TWTale.close();
    setTimeout(window.TWJourney.unlock, 450); // vào Cửu Giới hoặc một giới: mở câu chuyện đang chờ, sau khi màn đã trượt xong
    $('main').classList.toggle('wide', view === 'prep-view' || view === 'learn-view' || view === 'review-view' || view === 'bank-view' || view === 'seed-view' || view === 'word-view' || /^(verbs|verb|vrv|lesen|lesen-do|sp|sp-part|sp-result|sp-err|gr|gr-day|gr-run|gr-result|gr-err|gr-rep|nap|nap-done|hs)-view$/.test(view));
    window.scrollTo(0, window.TWMotion ? window.TWMotion.scrollFor(view) : 0);
  }
  function err(e) { return window.twError(e); }

  // ---------- Bản nháp (giữ lại khi lỡ tải lại trang) ----------
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        list: $('word-list').value, result: $('ai-result').value, parsed: parsed, photos: window.TWPhoto.draft()
      }));
    } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
  }
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      window.TWPhoto.restore(d && d.photos);
      if (!d) return;
      $('word-list').value = d.list || '';
      $('ai-result').value = d.result || '';
      parsed = Array.isArray(d.parsed) ? d.parsed : [];
    } catch (e) { /* bỏ qua */ }
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }

  // ---------- Trang chủ ----------
  var DAYS_LONG = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  // Tỉ lệ nhớ 30 ngày (Midgard).
  async function loadMonth() {
    var since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - 29);
    var r = await db.from('reviews').select('correct, mode').neq('question_type', 'tra_cuu').gte('reviewed_at', since.toISOString()).limit(5000);
    if (r.error) throw r.error;
    // Tỉ lệ nhớ chỉ tính lượt ôn theo lịch (luyện tự do không làm sai tỉ lệ).
    var plan = r.data.filter(function (x) { return x.mode !== 'tu_do'; }), ok = plan.filter(function (x) { return x.correct; }).length;
    $('stat-rate').textContent = plan.length ? Math.round(ok / plan.length * 100) + '%' : '–';
  }

  // Chủ app dùng app như mọi người học, có thêm mục Quản trị ở Trang chủ. Quyền thật do máy chủ kiểm tra.
  // Nhớ kết quả trên máy để lần sau mở là hiện ngay.
  // Chủ app chọn vai trò trong Cài đặt: Admin (mở khóa hết, có Quản trị) hoặc Người dùng (app hiện như một người học thường).
  // Vai trò chỉ đổi những gì hiện ra trên máy này, không đổi quyền trên máy chủ.
  var owner = false, role = 'admin', fromAdmin = false, adminOf = {};
  function asAdmin() { return owner && role === 'admin'; }
  function setOwner(on) {
    owner = on; role = 'admin';
    try { if (localStorage.getItem('tw_role_' + session.user.id) === 'user') role = 'user'; } catch (e) { /* bỏ qua */ }
    paintRole();
  }
  function paintRole() {
    $('home-admin').hidden = !asAdmin();
    $('role-sec').hidden = !owner;
    document.querySelectorAll('[data-role]').forEach(function (b) {
      var on = b.getAttribute('data-role') === role;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('role-note').textContent = role === 'admin' ? 'Mở khóa mọi huy hiệu, Ấn, câu chuyện và các giới sắp mở, có thêm mục Quản trị.'
      : 'App hiện như một người học mới: chưa có huy hiệu, các giới sắp mở bị khoá, không có mục Quản trị. Vai trò này cũng không tính giờ học.';
    if (window.TWProfile) window.TWProfile.paintMe();
    window.TWOpen.paint();
    if (window.TWJourney) window.TWJourney.view();
  }
  $('role-sec').addEventListener('click', function (e) {
    var b = e.target.closest('[data-role]');
    if (!b || !owner || b.getAttribute('data-role') === role) return;
    role = b.getAttribute('data-role');
    try { localStorage.setItem('tw_role_' + session.user.id, role); } catch (x) { /* bỏ qua */ }
    paintRole();
    window.TWAdmin.load();
    refresh();
  });
  // Quyền quản trị để hiện nút xóa, báo cáo, góp ý. Máy chủ luôn tự kiểm tra lại.
  async function isAdmin() {
    if (owner && role === 'user') return false;
    var id = session.user.id;
    if (!(id in adminOf)) {
      var r = await db.rpc('is_admin');
      if (r.error) return false;
      adminOf[id] = r.data === true;
    }
    return adminOf[id];
  }
  async function checkOwner() {
    var key = 'tw_owner_' + session.user.id, r = await db.rpc('is_app_owner');
    if (r.error) return owner;
    try { localStorage.setItem(key, r.data === true ? '1' : '0'); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
    return r.data === true;
  }

  function loadHome() {
    setRealm(0);
    show('home-view');
    return refresh();
  }

  // Chín giới: mỗi ô ở Trang chủ mở menu con của giới đó. `realm` là giới đang ở (0 = Trang chủ),
  // nhờ vậy nút quay lại ở mọi màn học đưa về đúng giới vừa mở.
  var realm = 0;
  function realmTile() { return document.querySelector('.htile[data-realm="' + realm + '"]'); }
  function backName() { return realm ? realmTile().querySelector('b').firstChild.textContent.trim() : 'Cửu Giới'; }
  function setRealm(n) {
    realm = n; fromAdmin = false;
    document.body.classList.toggle('realm-1', n === 1);
    var name = backName();
    document.querySelectorAll('[data-back]').forEach(function (el) { el.textContent = name; });
    document.querySelectorAll('[data-back-label]').forEach(function (el) { el.setAttribute('aria-label', 'Về ' + name); });
  }
  function openRealm(n) {
    if (!window.TWOpen.guard(n)) return;
    setRealm(n);
    $('realm-name').textContent = backName();
    $('realm-func').textContent = realmTile().querySelector('em').textContent;
    document.querySelectorAll('[data-realm-panel]').forEach(function (el) { el.hidden = el.getAttribute('data-realm-panel') !== String(n); });
    window.TWJourney.paintRealm();
    show('realm-view');
    if (n === 1) window.TWGarden.refresh();
    if (n === 2) window.TWGrammarUi.homeInfo();
  }
  function openAdmin() { setRealm(0); show('admin-view'); return window.TWAdmin.home(); }
  $('open-admin').onclick = openAdmin;
  $('ad-back').onclick = loadHome;
  $('open-about').onclick = function () { show('about-view'); };
  $('about-back').onclick = loadHome;
  document.querySelectorAll('[data-open-tab]').forEach(function (b) {
    b.onclick = function () { $('tabbar').querySelector('[data-tab="' + b.getAttribute('data-open-tab') + '"]').click(); };
  });
  $('open-notes').onclick = function () { window.TWNotes.open(); };
  $('notes-back').onclick = loadHome;
  // Rời một bài học: về giới đang ở, hoặc Trang chủ nếu không mở từ giới nào.
  function goBack() {
    if (!realm) return loadHome();
    openRealm(realm);
    return refresh();
  }

  async function refresh() {
    say('home-msg', '');
    var now = new Date();
    $('home-date').textContent = DAYS_LONG[now.getDay()] + ', ' + now.getDate() + '/' + (now.getMonth() + 1);
    $('who-email').textContent = session.user.email;
    try {
      var today = window.TWSrs.localDate(0);
      var all = await db.from('words').select('id', { count: 'exact', head: true }).neq('status', 'moi');
      if (all.error) throw all.error;
      var due = await db.from('words').select('id', { count: 'exact', head: true }).neq('status', 'moi').lte('due_date', today);
      if (due.error) throw due.error;
      $('stat-words').textContent = all.count || 0;
      window.TWFirst.count(all.count || 0);
      $('stat-due').textContent = due.count || 0;
      $('rl-due-1').textContent = due.count ? due.count + ' từ cần ôn hôm nay' : 'Gieo từ mới, chăm cho cây lớn';
      $('rl-due-1').classList.toggle('due', !!due.count);
      if (window.TWVerbs) window.TWVerbs.homeInfo();
      window.TWErrors.homeInfo();
      if (window.TWCommunity) window.TWCommunity.checkNew();
      if (window.TWProfile) window.TWProfile.loadMine().catch(function () {});
      window.TWGarden.setQueue(await loadQueue());
      loadMonth().catch(function () {});
      window.TWJourney.load().catch(function () {});
      // Bảng đầu Trang chủ: người học xem thời gian của mình, chủ app xem số liệu người dùng.
      (asAdmin() ? window.TWAdmin.board() : window.TWTime.load(db, $('time-board'), asAdmin))
        .catch(function (e) { $('time-board').innerHTML = '<p class="muted small" style="margin:0">Chưa tải được ' + (asAdmin() ? 'số liệu người dùng' : 'thời gian học') + ': ' + esc(err(e)) + '</p>'; });
    } catch (e) {
      say('home-msg', err(e));
    }
  }

  // ---------- Túi hạt giống: từ đã chuẩn bị nhưng chưa ghi nhận câu (chưa vào Kho từ) ----------
  // Túi hạt giống: tự xoá từ trùng với Kho từ hoặc trùng với từ chờ cũ hơn (giữ bản cũ nhất). Từ trong Kho từ không bị đụng tới.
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
    window.TWUi.toast('Đã tự loại ' + ids.length + ' từ trùng khỏi túi hạt giống');
    say('home-msg', 'Đã tự loại ' + ids.length + ' từ trùng khỏi túi hạt giống: ' + r.dropped.map(function (d) { return d.item.word; }).slice(0, 8).join(', ') + (ids.length > 8 ? '…' : '') + '.', true);
    return ids.length;
  }
  async function loadQueue() {
    await cleanQueue().catch(function () {});
    var res = await db.from('words').select('id, word, meaning, created_at').eq('status', 'moi').order('created_at', { ascending: true });
    if (res.error) throw res.error;
    var q = res.data, n = q.length;
    $('panel-learn').hidden = !n;
    // Túi hạt giống chia khối theo ngày nạp (cũ nhất trước, đúng thứ tự phiên học lấy từ).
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
      var open = !!queueOpen[g.key];
      return '<div class="qd' + (open ? ' open' : '') + '" data-qday="' + g.key + '">' +
        '<button type="button" class="qd-h" aria-expanded="' + open + '">' +
          '<span class="qd-n">' + g.items.length + '</span>' +
          '<span class="qd-t"><b>' + name + '</b><small>' + sub + '</small></span>' +
          '<svg class="ic qd-chev"><use href="#i-chevron-right"/></svg></button>' +
        '<div class="qd-body"><div class="qd-in">' + g.items.map(function (w) {
          return '<div class="qw"><span class="qw-t"><b>' + esc(w.word) + '</b>' + (w.meaning ? '<small>' + esc(w.meaning) + '</small>' : '') + '</span>' +
            '<button type="button" class="qw-del" data-del-word="' + w.id + '" aria-label="Xoá ' + esc(w.word) + ' khỏi túi hạt giống">' +
            '<svg class="ic"><use href="#i-trash-2"/></svg><span>Xoá</span></button></div>';
        }).join('') + '</div></div></div>';
    }).join('');
    return n;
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
      var r = await db.from('words').delete().eq('id', b.getAttribute('data-del-word')).eq('status', 'moi').select('photo_path');
      if (r.error) throw r.error;
      window.TWPhoto.remove((r.data || []).map(function (w) { return w.photo_path; }));
      row.classList.add('gone');
      setTimeout(refresh, 220); // việc nên làm ngay ở đầu Midgard cũng đổi theo túi hạt giống
    } catch (ex) { b.disabled = false; say('home-msg', err(ex)); }
  });

  // ---------- Chuẩn bị phiên ----------
  function listWords() {
    return $('word-list').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function updateCount() {
    var all = allWords();
    $('list-count').textContent = all.length + ' từ';
    $('p1-text').textContent = P.prompt1(all, window.TWLevel.get());
    paintList();
  }
  // Từ gõ, từ quét trên ảnh có chữ (đều nằm trong ô danh sách) và tên đồ vật đã chụp.
  function allWords() { return P.dedupe(listWords().concat(window.TWPhoto.items().map(function (p) { return p.name; })), []).keep; }
  window.TWLevel.on(function (lv) { $('p1-text').textContent = P.prompt1(allWords(), lv); });
  function paintList() {
    function row(pic, name, small, del) {
      return '<div class="li" style="cursor:default">' + pic + '<span class="li-t"><b>' + esc(name) + '</b>' + (small ? '<small>' + small + '</small>' : '') + '</span>' +
        '<button type="button" class="icon-btn" ' + del + ' aria-label="Bỏ ' + esc(name) + '">' + window.TWIcon('x') + '</button></div>';
    }
    var h = window.TWPhoto.items().map(function (p, i) { return row(window.TWPhoto.thumb(p), p.name, p.failed ? '<span class="bad">Chưa lưu được ảnh</span> <button type="button" class="linkish" data-ph-retry="' + i + '">Thử lại</button>' : p.path ? 'từ ảnh đồ vật' : 'đang lưu ảnh…', 'data-ph-del="' + i + '"'); }).join('') +
      listWords().map(function (w, i) { return row('<span class="tile hc-g"><svg class="pl"><use href="#p-seed"/></svg></span>', w, '', 'data-line-del="' + i + '"'); }).join('');
    $('prep-list').innerHTML = h ? '<div class="list">' + h + '</div>' : '<p class="muted small" style="margin:0">Từ bạn gõ hoặc chụp sẽ nằm ở đây. Gợi ý khoảng 12 từ mỗi lần.</p>';
  }
  $('prep-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-line-del]'); if (!b) return;
    var l = listWords(); l.splice(+b.getAttribute('data-line-del'), 1);
    $('word-list').value = l.join('\n'); updateCount(); saveDraft();
  });
  $('way-type').onclick = function () {
    var on = $('type-box').hidden; $('type-box').hidden = !on; this.setAttribute('aria-expanded', on);
    if (on) $('word-list').focus();
  };

  async function openPrep() {
    show('prep-view'); $('prep-done').hidden = true;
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
  // Ô số 1: bỏ từ đã có trong Kho từ/túi hạt giống hoặc gõ lặp. Trả về danh sách bị loại.
  function cleanList() {
    if (!knownWords) return [];
    var lines = listWords(), r = P.dedupe(lines, knownWords);
    if (!r.dropped.length) return [];
    $('word-list').value = r.keep.join('\n'); updateCount(); saveDraft();
    return r.dropped;
  }
  // Kết quả AI đã tách: bỏ từ trùng với Kho từ/túi hạt giống hoặc trùng nhau trong danh sách.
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
      (old ? ' (' + old + ' từ đã có trong Kho từ hoặc túi hạt giống' + (all.length - old ? ', ' + (all.length - old) + ' từ lặp lại' : '') + ')' : ' (lặp lại trong ' + where + ')') +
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
    if (state === 'queue') return '<div class="add-prep" data-add-box><div>"<b>' + esc(q) + '</b>" đã có trong <b>túi hạt giống</b>, đang chờ bạn đặt câu. Mở Midgard → Gieo hạt.</div></div>';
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
    var words = allWords();
    if (t && !words.length) return say('prep-msg', t + ' Không còn từ mới nào để tra.', true);
    if (!words.length) return say('prep-msg', 'Hãy gõ hoặc chụp ít nhất 1 từ trước.');
    var ok = await copyText(P.prompt1(words, window.TWLevel.get()));
    say('prep-msg', (t ? t + ' ' : '') + (ok ? 'Đã copy prompt ' + window.TWLevel.get() + ' với ' + words.length + ' từ. Mở công cụ AI (Gemini, ChatGPT…) và dán vào.' : 'Không copy được. Mở "Xem nội dung prompt" và copy tay.'), ok);
  };

  $('parse-btn').onclick = function () {
    var text = $('ai-result').value;
    if (!text.trim()) return say('prep-msg', 'Chưa dán câu trả lời của AI.');
    var found = P.parseWords(text);
    if (!found.length) return say('prep-msg', 'Không tìm thấy khối ###TAGESWORT### nào. Hãy copy bằng nút Copy ở góc khung code của AI rồi dán lại.');
    parsed = window.TWPhoto.match(found);
    var drops = cleanParsed(), t = dupText(drops, 'kết quả AI');
    window.TWPhoto.giveToOld(drops); // từ đã có trong vườn mà vừa được chụp: gắn ảnh vào từ đó
    saveDraft();
    renderPreview();
    if (!parsed.length) return say('prep-msg', t + ' Không còn từ mới nào để lưu.', true);
    var bad = parsed.filter(function (w) { return w.problems.length; }).length;
    say('prep-msg', 'Tách được ' + parsed.length + ' từ mới' + (bad ? ', ' + bad + ' từ cần sửa (viền đỏ).' : '.') + (t ? ' ' + t : ''), !bad);
    if (t) window.TWUi.toast(t.split(' (')[0].split(':')[0]);
    $('preview-step').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  $('paste-p1').onclick = async function () {
    var t = '';
    try { t = await navigator.clipboard.readText(); } catch (e) { $('ai-result').focus(); return say('prep-msg', 'Trình duyệt không cho đọc bộ nhớ tạm. Hãy chạm giữ vào ô bên dưới rồi chọn Dán.'); }
    if (t.trim()) $('ai-result').value = t;
    saveDraft(); $('parse-btn').click();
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


  // Mỗi từ thu gọn thành từ + nghĩa + câu mẫu; bấm Sửa mới mở các ô. Từ còn thiếu thông tin thì mở sẵn.
  var editing = new Set();
  $('preview').addEventListener('toggle', function (e) {
    var c = e.target.closest('.wcard'), w = c && parsed[+c.getAttribute('data-i')]; if (!w) return;
    if (e.target.open) editing.add(w); else editing.delete(w);
  }, true);
  function renderPreview() {
    $('preview-step').hidden = !parsed.length;
    if (!parsed.length) return;
    $('preview-count').textContent = parsed.length + ' từ';
    $('preview').innerHTML = parsed.map(function (w, i) {
      w.problems = P.checkWord(w);
      var typeOpts = P.WORD_TYPES.map(function (t) {
        return '<option' + (t === w.word_type ? ' selected' : '') + '>' + esc(t) + '</option>';
      }).join('');
      if (w.word_type && P.WORD_TYPES.indexOf(w.word_type) < 0) typeOpts = '<option selected>' + esc(w.word_type) + '</option>' + typeOpts;
      if (!w.word_type) typeOpts = '<option value="" selected>— chọn —</option>' + typeOpts;
      return '<div class="wcard' + (w.problems.length ? ' bad' : '') + '" data-i="' + i + '">' +
        '<div class="wcard-h">' + (window.TWPhoto.of(w) || '<span class="num">' + (i + 1) + '</span>') + '<b>' + esc(w.word || '(chưa có từ)') + '</b>' +
        '<button class="del" title="Bỏ từ này" aria-label="Bỏ từ này" data-remove="' + i + '">' + window.TWIcon('x') + '</button></div>' +
        '<p class="wc-sum">' + sumHtml(w) + '</p><div class="sd-v"></div>' +
        '<details class="wc-ed"' + (w.problems.length || editing.has(w) ? ' open' : '') + '><summary>Sửa</summary><div class="grid2"><div class="full"><label>Loại từ</label><select data-f="word_type">' + typeOpts + '</select></div>' +
        FIELDS.map(function (f) {
          return '<div class="' + f[2] + '"><label>' + f[1] + '</label><input data-f="' + f[0] + '" value="' + esc(w[f[0]]) + '"></div>';
        }).join('') + '</div></details>' +
        '<ul class="probs">' + probHtml(w) + '</ul></div>';
    }).join('');
    verify(parsed.slice(), $('preview').querySelectorAll('.sd-v'));
  }
  // So từ sắp lưu với Kho Tageswort: khớp thì có dấu, khác thì nhắc tra lại. Không chặn lưu; mất mạng thì bỏ qua.
  function verify(list, boxes) {
    var sig = function (w) { return w.word + '|' + w.meaning; }, was = list.map(sig);
    window.TWSeed.check(list).then(function (v) { list.forEach(function (w, i) { if (sig(w) === was[i]) boxes[i].innerHTML = window.TWSeed.badge(v[i]); }); }).catch(function () { /* không hiện dấu */ });
  }
  function sumHtml(w) {
    return '<b>' + esc(w.meaning || '(chưa có nghĩa)') + '</b>' + (w.word_type ? ' <small class="muted">' + esc(w.word_type) + '</small>' : '') + (w.example ? '<span lang="de">' + esc(w.example) + '</span>' : '') + (w.example_vi ? '<small class="muted">' + esc(w.example_vi) + '</small>' : '');
  }
  function probHtml(w) { return w.problems.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join(''); }

  // Sửa tay: cập nhật dữ liệu ngay khi gõ.
  $('preview').addEventListener('input', function (e) {
    var f = e.target.getAttribute('data-f');
    var card = e.target.closest('.wcard');
    if (!f || !card) return;
    parsed[+card.getAttribute('data-i')][f] = e.target.value.trim();
    saveDraft();
  });
  // Rời ô: chỉ cập nhật đúng thẻ đó. Vẽ lại cả danh sách sẽ làm trang nhảy và cú chạm vào nút Lưu bị trượt.
  $('preview').addEventListener('change', function (e) {
    var card = e.target.closest('.wcard'), w = card && parsed[+card.getAttribute('data-i')]; if (!w) return;
    w.problems = P.checkWord(w);
    card.classList.toggle('bad', !!w.problems.length);
    card.querySelector('.wcard-h b').textContent = w.word || '(chưa có từ)';
    card.querySelector('.wc-sum').innerHTML = sumHtml(w);
    card.querySelector('.probs').innerHTML = probHtml(w);
    verify([w], [card.querySelector('.sd-v')]);
  });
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
      await window.TWPhoto.settle(); // ảnh còn đang tải lên thì chờ cho xong
      // Kiểm tra lại với dữ liệu mới nhất (có thể vừa thêm từ ở máy khác) rồi tự loại trùng.
      await loadKnown();
      var t = dupText(cleanParsed(), 'kết quả AI');
      if (!parsed.length) { renderPreview(); return say('prep-msg', t + ' Không còn từ mới nào để lưu.', true); }
      // Từ mới vào túi hạt giống (chưa vào Kho từ cho đến khi được ghi nhận câu trong phiên học).
      var rows = parsed.map(function (w) {
        return { word_type: w.word_type || null, word: w.word, ipa: w.ipa || null,
                 meaning: w.meaning, prep_kasus: w.prep_kasus || null, example: w.example, example_vi: w.example_vi || null,
                 suggest_vi: P.packSuggest(w.suggest_vi, w.hint) || null, photo_path: window.TWPhoto.pathOf(w) };
      });
      var ins = await db.from('words').insert(rows);
      if (ins.error) throw ins.error;
      var n = rows.length;
      queueChecked = false;
      window.TWPhoto.used(rows.map(function (w) { return w.photo_path; }));
      parsed = []; $('word-list').value = ''; $('ai-result').value = '';
      clearDraft();
      var left = window.TWPhoto.items().length;
      if (left) saveDraft(); // ảnh AI chưa trả lời vẫn nằm trong danh sách
      renderPreview(); updateCount(); say('prep-msg', left ? left + ' ảnh chưa có từ tiếng Đức nên vẫn ở trong danh sách.' : '', true);
      // Ở lại màn này và mời học luôn; phiên học lấy mọi từ đang ở túi hạt giống.
      var wait = await db.from('words').select('id', { count: 'exact', head: true }).eq('status', 'moi'), all = wait.error ? n : Math.max(n, wait.count || 0);
      $('prep-done-t').textContent = 'Đã lưu ' + n + ' từ' + (all > n ? '. Túi hạt giống đang có ' + all + ' từ' : '');
      $('prep-now').textContent = 'Gieo ngay ' + all + ' hạt';
      $('prep-done').hidden = false; window.scrollTo(0, 0);
      refresh();
      window.TWUi.toast('Đã thêm ' + n + ' từ vào túi hạt giống' + (t ? ' · ' + t.split(' (')[0].split(':')[0].replace('Đã tự loại', 'đã loại') : ''));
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
      r = await db.from('reflex_answers').delete().eq('user_id', uid); if (r.error) throw r.error;
      r = await db.from('fruits').delete().eq('user_id', uid); if (r.error) throw r.error;
      if (kind === 'all') {
        r = await db.from('ai_answers').delete().eq('user_id', uid).eq('area', 'vocab'); if (r.error) throw r.error;
        r = await db.from('ai_questions').delete().eq('user_id', uid).eq('area', 'vocab'); if (r.error) throw r.error;
        r = await db.from('words').delete().eq('user_id', uid); if (r.error) throw r.error;
        r = await db.from('learn_sessions').delete().eq('user_id', uid); if (r.error) throw r.error;
      } else {
        r = await db.from('words').update({ status: 'moi', due_date: null, ease: 2.5, interval_days: 0, reps: 0, lapses: 0, learn_seconds: null })
          .eq('user_id', uid); if (r.error) throw r.error;
        // Không còn câu nào nên mọi từ quay về túi hạt giống; xoá các phiên cũ.
        r = await db.from('learn_sessions').delete().eq('user_id', uid); if (r.error) throw r.error;
      }
      try { localStorage.removeItem('tw_live_session'); } catch (x) {}
      if (kind === 'all') {
        clearDraft(); parsed = []; $('word-list').value = ''; $('ai-result').value = '';
        await window.TWPhoto.removeAll();
        await window.TWNapUi.load();
      }
      knownWords = null;
      $('reset-confirm').value = ''; say('reset-data-msg', '');
      await loadHome();
      window.TWUi.toast(kind === 'all' ? 'Đã xoá toàn bộ từ vựng. Bạn bắt đầu lại từ đầu.' : 'Đã xoá lịch sử học từ. Mọi từ đã về Túi hạt giống.');
    } catch (e) {
      say('reset-data-msg', err(e));
    } finally { btn.disabled = false; }
  };

  // ---------- Giao diện: chủ đề ----------
  function paintTheme() {
    var t = window.TWTheme.prefs(), k = window.TWTheme.choice();
    document.querySelectorAll('[data-skin-pick]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-skin-pick') === k)); });
    $('theme-times').hidden = k !== 'auto';
    $('theme-light').value = t.light; $('theme-dark').value = t.dark;
  }
  document.querySelector('.skin-pick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin-pick]');
    if (!b) return;
    window.TWTheme.setSkin(b.getAttribute('data-skin-pick'));
    paintTheme();
  });
  ['theme-light', 'theme-dark'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      window.TWTheme.setTimes($('theme-light').value, $('theme-dark').value);
      paintTheme();
      window.TWUi.toast('Đã lưu giờ đổi chủ đề');
    });
  });

  // ---------- Điều hướng: thanh tab dưới ----------
  function openSettings() { fromAdmin = false;
    show('settings-view');
    $('who-email').textContent = session.user.email;
    paintTheme();
    if (window.TWAdmin) window.TWAdmin.load();
    if (window.TWProfile) window.TWProfile.loadMine().catch(function (e) { say('pf-msg', err(e)); });
  }
  function leaving() {
    if (window.TWVerbs && window.TWVerbs.leave) window.TWVerbs.leave();
    if (window.TWNotes) window.TWNotes.leave();
  }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b || !session) return;
    var t = b.getAttribute('data-tab');
    leaving();
    if (window.TWLesenUi) window.TWLesenUi.leave();
    if (window.TWSprechenUi) window.TWSprechenUi.leave();
    if (window.TWGrammarUi) window.TWGrammarUi.leave();
    setRealm(0);
    if (t === 'home') return loadHome();
    if (t === 'guide') return show('guide-view');
    if (t === 'community') return window.TWCommunity.open();
    if (t === 'settings') return openSettings();
  });
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-me]')) $('tabbar').querySelector('[data-tab="settings"]').click(); });
  // Chín giới và menu con
  $('bank-farm').onclick = function () { window.TWGarden.openCare(); };
  $('mg-feedback').onclick = function () { window.TWFeedback.open(); };
  $('mg-help').onclick = function () { $('tabbar').querySelector('[data-tab="guide"]').click(); setTimeout(function () { $('guide-midgard').scrollIntoView({ block: 'start' }); }, 60); };
  $('open-plan').onclick = function () { $('tabbar').querySelector('[data-tab="guide"]').click(); setTimeout(function () { $('guide-plan').scrollIntoView({ block: 'start' }); }, 60); };
  $('open-bank').onclick = function () { window.TWBank.open(); };
  $('open-verb-review').onclick = function () { leaving(); window.TWVerbs.open('review'); };
  $('open-feedback').onclick = function () { window.TWFeedback.open(); };
  $('open-verb-next').onclick = function () { leaving(); window.TWVerbs.learnNext(); };
  $('open-errors').onclick = function () { window.TWErrors.open(); };
  $('open-err-redo').onclick = function () { window.TWErrors.redo(); };
  $('open-sim').onclick = function () { window.TWSprechenUi.openTask(21); };
  $('open-grammar').onclick = function () { window.TWGrammarUi.open(); };
  $('open-gram-prac').onclick = function () { window.TWGrammarUi.go('prac'); };
  $('open-gram-err').onclick = function () { window.TWGrammarUi.go('err'); };
  $('open-gram-look').onclick = function () { window.TWGrammarUi.go('look'); };
  $('open-sprechen').onclick = function () { window.TWSprechenUi.open(); };
  $('open-hoso').onclick = function () { window.TWHoSo.open(); };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nav]');
    if (b && b.getAttribute('data-nav') === 'prep') openPrep();
    var r = e.target.closest('[data-realm]');
    if (r) openRealm(+r.getAttribute('data-realm'));
    var l = e.target.closest('[data-lesen]');
    if (l) window.TWLesenUi.open(null, l.getAttribute('data-lesen'));
  });
  $('top-error').onclick = function () { window.TWErrors.open(this.getAttribute('data-code')); };
  $('prep-back').onclick = goBack; $('prep-later').onclick = goBack;
  $('prep-now').onclick = function () { window.TWLearn.start(); };
  $('realm-back').onclick = loadHome;

  window.TWApp = {
    esc: esc, say: say, show: show, copyText: copyText, err: err, addBox: addBox, cleanQuery: cleanQuery, addToPrep: addToPrep, openPrep: function () { return openPrep(); }, prepChanged: function () { updateCount(); saveDraft(); }, prepWords: allWords, showPrep: function () { show('prep-view'); updateCount(); },
    setLines: function (list) { list.forEach(function (w) { $('word-list').value = P.addToList($('word-list').value, w).text; }); updateCount(); saveDraft(); },
    recheck: function () { queueChecked = false; }, // vừa thêm từ: lần mở sau lọc trùng lại túi hạt giống
    home: function () { return goBack(); }, realm: function () { return realm; }, openRealm: openRealm, backName: backName,
    // Ô báo của màn đang mở: trong một giới, ở Trang chủ, hoặc '' nếu đang ở màn khác.
    msgId: function () { return !$('realm-view').classList.contains('hidden') ? 'realm-msg' : !$('home-view').classList.contains('hidden') ? 'home-msg' : ''; },
    settingsView: openSettings,
    // Chủ app đang ở vai trò Admin.
    isOwner: asAdmin,
    // Tài khoản của chủ app, dù đang ở vai trò nào: không tính giờ học.
    ownerAccount: function () { return owner; },
    isAdmin: isAdmin,
    // Màn mở từ Quản trị (Góp ý, Walhalla) quay lại Quản trị.
    openAdmin: openAdmin, fromAdmin: function (on) { if (on) fromAdmin = true; return fromAdmin; },
    db: function () { return db; },
    session: function () { return session; },
    start: function (s) {
      var sameUser = session && session.user.id === s.user.id;
      session = s; db = window.twDb;
      // Phiên đăng nhập tự làm mới (mỗi giờ) không được kéo người dùng về trang chủ.
      var inApp = ['home-view', 'admin-view', 'realm-view', 'walhalla-view', 'about-view', 'settings-view', 'prep-view', 'photo-view', 'learn-view', 'summary-view', 'errors-view', 'err-run-view', 'review-view', 'rv-summary-view', 'bank-view', 'seed-view', 'word-view', 'garden-view', 'care-view', 'ket-view', 'reflex-view', 'hai-view', 'verbs-view', 'verb-view', 'vrv-view', 'vrv-summary-view', 'guide-view', 'notes-view', 'note-view', 'feedback-view', 'community-view', 'notif-view', 'lesen-view', 'lesen-do-view', 'sp-view', 'sp-part-view', 'sp-result-view', 'sp-err-view', 'gr-view', 'gr-look-view', 'gr-day-view', 'nap-view', 'nap-done-view', 'hs-view', 'gr-run-view', 'gr-result-view', 'gr-err-view', 'gr-rep-view', 'gr-prac-view', 'gr-prof-view', 'gr-topic-view'].some(function (v) { return !$(v).classList.contains('hidden'); });
      if (sameUser && inApp) return;
      window.TWRealm.reset(); window.TWGarden.reset();
      var known = null, uid = s.user.id;
      try { known = localStorage.getItem('tw_owner_' + uid); } catch (e) { /* bỏ qua */ }
      setOwner(known === '1');
      loadHome();
      if (asAdmin()) window.TWFirst.close(); else window.TWFirst.check(); // tài khoản mới: đặt tên, chọn avatar, hướng dẫn, Lữ Khách
      checkOwner().then(function (on) {
        if (!session || session.user.id !== uid || on === owner) return;
        setOwner(on);
        if (asAdmin()) window.TWFirst.close(); // chủ app ở vai trò Admin không qua phần làm quen
        if (!$('home-view').classList.contains('hidden')) refresh();
      }).catch(function () { /* mất mạng: giữ kết quả lần trước */ });
    }
  };
})();
