// Quản trị: tài khoản chủ app chỉ thấy các màn này. Ngoài cùng là số liệu và việc cần giải quyết, bên trong chia theo từng giới.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var owner = false, rows = [], arm = null, busy = false;
  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { return A.session().user.id; }
  function say(t, ok) { A.say('adm-msg', t, ok); }

  function paint() {
    $('adm-list').innerHTML = rows.map(function (r) {
      var right = r.is_owner ? '<span class="tag gold"><svg class="ic"><use href="#i-crown"/></svg>Chủ app</span>'
        : (owner ? '<button type="button" class="btn sec sm' + (arm === r.user_id ? ' danger-t' : '') + '" data-adm-rm="' + r.user_id + '">' + (arm === r.user_id ? 'Bấm lại để gỡ' : 'Gỡ quyền') + '</button>'
                 : '<span class="tag c-slate">Quản trị viên</span>');
      return '<div class="li adm-row"><svg class="ic"><use href="#i-shield"/></svg><span class="li-t"><b>' + esc(r.name) + (r.user_id === me() ? ' <span class="tag c-slate">Bạn</span>' : '') +
        '</b><small>' + esc(r.email || '') + '</small></span>' + right + '</div>';
    }).join('');
    $('adm-form').hidden = !owner;
    $('adm-note').textContent = owner ? 'Nhập email tài khoản Tageswort của người bạn muốn cấp quyền. Người đó phải đăng ký tài khoản trước.'
      : 'Chỉ chủ app mới thêm hoặc gỡ được quản trị viên.';
  }
  async function load() {
    if (!A.session()) return;
    try {
      var ok = await A.isAdmin();
      $('adm-sec').hidden = !ok;
      if (!ok) return;
      var o = await db().rpc('is_app_owner'); owner = !o.error && o.data === true;
      var r = await db().rpc('admin_list');
      if (r.error) return say(A.err(r.error));
      rows = r.data || []; arm = null; paint();
    } catch (e) { $('adm-sec').hidden = true; }
  }
  $('adm-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = $('adm-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('Email chưa đúng định dạng.');
    if (busy) return; busy = true; $('adm-add').disabled = true;
    var r = await db().rpc('admin_grant', { p_email: email });
    busy = false; $('adm-add').disabled = false;
    if (r.error) return say(A.err(r.error));
    $('adm-email').value = '';
    await load();
    say('Đã cấp quyền quản trị cho ' + email + '.', true);
  });
  $('adm-list').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-adm-rm]'); if (!b || busy) return;
    var id = b.getAttribute('data-adm-rm');
    if (arm !== id) { arm = id; paint(); setTimeout(function () { if (arm === id) { arm = null; paint(); } }, 4000); return; }
    busy = true;
    var r = await db().rpc('admin_revoke', { p_user: id });
    busy = false;
    if (r.error) return say(A.err(r.error));
    await load();
    say('Đã gỡ quyền quản trị.', true);
  });

  // ---------- Màn Quản trị ----------
  var FN = ['Từ vựng', 'Ngữ pháp', 'Động từ', 'Sổ lỗi', 'Luyện đọc', 'Luyện nghe', 'Luyện viết', 'Luyện nói', 'Luyện thi'];
  var REALMS = ['Midgard', 'Svartalfheim', 'Jötunheim', 'Hel', 'Alfheim', 'Niflheim', 'Vanaheim', 'Muspelheim', 'Asgard'];
  var DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], LONG = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  // Nội dung của từng giới nằm ở đâu. Midgard có kho riêng nên không cần dòng này.
  function content(n) {
    var G = window.TWGrammarData, S = window.TWSprechenData;
    return ['', (G ? Object.keys(G.TOPICS).length + ' chủ đề ngữ pháp, ' + G.DAYS.length + ' ngày học' : 'Bài ngữ pháp') + ' có sẵn trong app.', (window.TW_VERBS ? window.TW_VERBS.length : 461) + ' động từ có sẵn trong app.',
      'Sổ lỗi là dữ liệu riêng của từng người học, không có nội dung chung.', 'Bài đọc do người học tạo với AI theo chủ đề và trình độ, chưa có kho bài chung.', 'Chưa có bài học.', 'Chưa có bài học.',
      (S ? S.PARTS.length : 21) + ' phần nói có sẵn trong app.', 'Người học luyện đề đọc theo dạng Goethe, ÖSD, telc với AI.'][n - 1] + (n === 1 || n === 4 ? '' : ' Giới này chưa có chức năng nạp file.');
  }
  var V = null, F = null, K = null, S = null; // số liệu chung, góp ý chưa xong, số từ trong kho, chuỗi ngày học
  function num(n, label, note) { return '<div><b>' + n + '</b><span>' + label + '</span>' + (note ? '<small>' + note + '</small>' : '') + '</div>'; }
  function hours(sec) { return sec < 3600 ? Math.round(sec / 60) + ' phút' : (Math.round(sec / 360) / 10).toLocaleString('vi-VN') + ' giờ'; }
  function todo(el, n, unit) {
    el.textContent = n == null ? 'Chưa tải được' : n ? n + ' ' + unit + ' chờ xử lý' : 'Không có gì chờ'; el.classList.toggle('due', !!n);
  }
  function state(n) {
    var O = window.TWOpen, p = O.PLAN.filter(function (x) { return x.n === n; })[0];
    if (O.pub(n)) return 'Đang mở';
    return O.label(n) + (p && !p.ready ? ', chưa có bài' : '');
  }
  function waiting(k) { return F && F.filter(function (f) { return window.TWFeedback.fits(f, k); }).length; }
  async function loadAll() {
    var out = await Promise.all([db().rpc('admin_overview'), db().from('feedback').select('id, kind, page, status').neq('status', 'xong').order('created_at', { ascending: false }).limit(1000), db().rpc('admin_streaks')]);
    if (out[0].error) throw out[0].error; if (out[1].error) throw out[1].error;
    V = out[0].data; F = out[1].data || []; S = out[2].error ? null : out[2].data; // thiếu chuỗi ngày thì các số khác vẫn hiện
  }
  function paintHome() {
    var d = new Date(), days = V.days_7d || [], max = Math.max.apply(null, days.map(function (x) { return x.users; }).concat(1));
    $('ad-date').textContent = LONG[d.getDay()] + ', ' + d.getDate() + '/' + (d.getMonth() + 1);
    $('ad-nums').innerHTML = num(V.users, 'người học', V.new_7d ? '+' + V.new_7d + ' trong 7 ngày' : 'chưa có người mới') + num(V.active_today, 'học hôm nay') +
      num(V.active_7d, 'học trong 7 ngày') + num(hours(V.seconds_7d), 'tổng giờ học, 7 ngày');
    $('ad-streaks').innerHTML = '<p>Người đang học liên tục</p><div class="ad-nums">' + [3, 7, 14, 30].map(function (d) { return num(S ? S['d' + d] : '–', 'từ ' + d + ' ngày'); }).join('') + '</div>';
    todo($('ad-n-tu'), waiting('tu'), 'từ'); todo($('ad-n-loi'), waiting('loi'), 'lỗi'); todo($('ad-n-gop-y'), waiting('gop-y'), 'góp ý'); todo($('ad-n-bao-cao'), V.reports, 'báo cáo');
    $('ad-posts-n').textContent = V.posts ? V.posts + ' bài đang hiện. Đăng bài, xoá bài vi phạm' : 'Chưa có bài nào';
    $('ad-days').innerHTML = '<div class="bars">' + days.map(function (x, i) { return '<i class="' + (i === 6 ? 'now' : '') + '" style="height:' + Math.max(4, Math.round(x.users / max * 100)) + '%" title="' + x.users + ' người"></i>'; }).join('') + '</div>' +
      '<div class="bar-days">' + days.map(function (x, i) { return '<span class="' + (i === 6 ? 'now' : '') + '">' + DAYS[new Date(x.day + 'T12:00').getDay()] + '<br><b>' + x.users + '</b></span>'; }).join('') + '</div>';
    $('ad-realms').innerHTML = REALMS.map(function (name, i) {
      var n = i + 1, w = waiting('gioi-' + n) + (n === 1 ? waiting('tu') : 0);
      return '<button type="button" class="hrow" data-ad-realm="' + n + '"><span class="tile art"><img src="img/cuu-gioi/gioi-' + n + '-144.webp" width="40" height="40" alt=""></span><span class="h-t"><b>' + name + ' <em>' + FN[i] + '</em></b><small>' +
        state(n) + ' · ' + hours(V.realms_7d[n] || 0) + ' / 7 ngày' + (w ? ' · <span class="due">' + w + ' việc chờ</span>' : '') + '</small></span>' + window.TWIcon('chevron-right', 'chev') + '</button>';
    }).join('');
  }
  async function home() {
    A.say('ad-msg', ''); load();
    if (V && F) paintHome();
    if (window.TWCommunity) window.TWCommunity.checkNew();
    if (window.TWProfile) window.TWProfile.loadMine().catch(function () { /* chỉ mất tên và ảnh */ });
    try { await loadAll(); paintHome(); } catch (e) { A.say('ad-msg', 'Chưa tải được số liệu: ' + A.err(e)); }
  }

  // ---------- Một giới theo góc quản trị ----------
  var LV = ['A1', 'A2', 'B1'];
  function paintRealm(n) {
    $('ar-name').textContent = REALMS[n - 1]; $('ar-func').textContent = FN[n - 1];
    $('ar-nums').innerHTML = num(V ? hours(V.realms_7d[n] || 0) : '–', 'giờ học, 7 ngày') + num(state(n).split(',')[0], 'trạng thái với người học', state(n).split(', ')[1] || '');
    var kinds = n === 1 ? [['tu', 'sprout', 'Từ đóng góp cho kho', 'từ']] : [];
    $('ar-todo').innerHTML = kinds.concat([['gioi-' + n, 'message', 'Lỗi và góp ý về giới này', 'việc']]).map(function (x) {
      return '<button type="button" class="hrow" data-ad-fb="' + x[0] + '"><span class="tile hc-b">' + window.TWIcon(x[1]) + '</span><span class="h-t"><b>' + x[2] + '</b><small data-n="' + x[0] + '" data-u="' + x[3] + '"></small></span>' + window.TWIcon('chevron-right', 'chev') + '</button>';
    }).join('');
    $('ar-todo').querySelectorAll('[data-n]').forEach(function (el) { todo(el, waiting(el.getAttribute('data-n')), el.getAttribute('data-u')); });
    $('ar-kho').hidden = n !== 1; $('ar-text').hidden = n === 1; $('ar-text').textContent = content(n);
    if (n === 1) $('ar-kho-n').innerHTML = '<b>Kho Tageswort</b>' + (K ? '<table><tr><th>Trình độ</th><th>Số từ</th><th>Có gợi ý</th></tr>' + K.map(function (k) { return '<tr><td>' + k[0] + '</td><td>' + k[1].toLocaleString('vi-VN') + '</td><td>' + k[2].toLocaleString('vi-VN') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">Đang đếm…</p>');
  }
  async function loadKho() {
    function count(l, none) { var q = db().from('seed_words').select('id', { count: 'exact', head: true }); if (l) q = q.eq('level', l); return none ? q.eq('suggests', '[]') : q; }
    var r = await Promise.all(LV.reduce(function (a, l) { return a.concat([count(l), count(l, true)]); }, []));
    r.forEach(function (x) { if (x.error) throw x.error; });
    K = LV.map(function (l, i) { return [l, r[2 * i].count || 0, (r[2 * i].count || 0) - (r[2 * i + 1].count || 0)]; });
    K.push(['Tổng', K[0][1] + K[1][1] + K[2][1], K[0][2] + K[1][2] + K[2][2]]);
  }
  async function realm(n) {
    A.say('ar-msg', ''); paintRealm(n);
    try { await Promise.all([loadAll(), n === 1 ? loadKho() : null]); if (A.realm() === n) paintRealm(n); } catch (e) { A.say('ar-msg', 'Chưa tải được số liệu: ' + A.err(e)); }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ad-realm], [data-ad-fb], [data-ad-kho]'); if (!b) return;
    if (b.hasAttribute('data-ad-realm')) return A.openRealm(+b.getAttribute('data-ad-realm'));
    if (b.hasAttribute('data-ad-kho')) return window.TWSeed.open(b.getAttribute('data-ad-kho'));
    window.TWFeedback.open(b.getAttribute('data-ad-fb'));
  });
  $('ad-reports').onclick = function () { window.TWCommunity.openNotif(); };
  $('ad-walhalla').onclick = function () { A.fromAdmin(true); $('open-walhalla').click(); };

  window.TWAdmin = { load: load, home: home, realm: realm };
})();
