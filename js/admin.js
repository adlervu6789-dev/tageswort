// Màn Quản trị (chủ app mở từ Trang chủ) và Phân quyền quản trị (Cài đặt): chỉ quản trị viên thấy; chỉ chủ app thêm/gỡ quyền.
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
  var REALMS = ['Midgard', 'Svartalfheim', 'Jötunheim', 'Hel', 'Alfheim', 'Niflheim', 'Vanaheim', 'Muspelheim', 'Asgard'];
  function num(n, label, note) { return '<div><b>' + n + '</b><span>' + label + '</span>' + (note ? '<small>' + note + '</small>' : '') + '</div>'; }
  function hours(sec) { return sec < 3600 ? Math.round(sec / 60) + ' phút' : (Math.round(sec / 360) / 10).toLocaleString('vi-VN') + ' giờ'; }
  function todo(id, n, some, none) {
    var el = $(id); el.textContent = n ? n + ' ' + some : none; el.classList.toggle('due', !!n);
  }
  function paintHome(v) {
    $('ad-nums').innerHTML = num(v.users, 'người học', v.new_7d ? '+' + v.new_7d + ' trong 7 ngày' : 'chưa có người mới') + num(v.active_today, 'học hôm nay') +
      num(v.active_7d, 'học trong 7 ngày') + num(hours(v.seconds_7d), 'tổng giờ học, 7 ngày');
    todo('ad-feedback-n', v.feedback_new, 'góp ý mới', 'Không có góp ý mới');
    todo('ad-reports-n', v.reports, 'báo cáo chờ xem', 'Không có báo cáo nào');
    $('ad-posts-n').textContent = (v.posts ? v.posts + ' bài đang hiện' : 'Chưa có bài nào') ;
    var max = Math.max.apply(null, REALMS.map(function (_, i) { return v.realms_7d[i + 1] || 0; }));
    $('ad-realms').innerHTML = REALMS.map(function (name, i) {
      var s = v.realms_7d[i + 1] || 0;
      return '<div class="ad-r"><span>' + name + '</span><i><u style="width:' + (max && s ? Math.max(2, Math.round(s / max * 100)) : 0) + '%"></u></i><b>' + (s ? hours(s) : '–') + '</b></div>';
    }).join('');
  }
  // Trang chủ của chủ app: số liệu người dùng (thay bảng thời gian) và việc cần xử lý ở dòng Quản trị.
  var DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  async function board() {
    var r = await db().rpc('admin_overview');
    if (!A.isOwner()) return; // vừa chuyển sang vai trò Người dùng
    if (r.error) throw r.error;
    var v = r.data, a = [], days = v.days_7d, max = Math.max.apply(null, days.map(function (d) { return d.users; })) || 1;
    if (v.feedback_new) a.push(v.feedback_new + ' góp ý mới');
    if (v.reports) a.push(v.reports + ' báo cáo');
    $('open-admin-n').textContent = a.length ? a.join(' · ') : 'Số liệu, góp ý, báo cáo, phân quyền';
    $('open-admin-n').classList.toggle('due', !!a.length);
    function cell(n, t) { return '<span><b>' + n + '</b><small>' + t + '</small></span>'; }
    $('time-board').innerHTML =
      '<div class="jt-top"><small>Người dùng Tageswort</small><b>' + v.users + ' người</b></div>' +
      '<div class="jt-row jt-4">' + cell(v.new_7d, 'Mới trong 7 ngày') + cell(v.active_today, 'Học hôm nay') + cell(v.active_7d, 'Học trong 7 ngày') + cell(hours(v.seconds_7d), 'Giờ học, 7 ngày') + '</div>' +
      '<small class="jt-cap">Số người học mỗi ngày</small>' +
      '<div class="bars">' + days.map(function (d, i) {
        return '<i class="' + (i === 6 ? 'now' : '') + '" style="height:' + Math.max(4, Math.round(d.users / max * 100)) + '%" title="' + d.users + ' người"></i>';
      }).join('') + '</div>' +
      '<div class="bar-days">' + days.map(function (d, i) { return '<span class="' + (i === 6 ? 'now' : '') + '">' + DAYS[new Date(d.day + 'T12:00').getDay()] + '</span>'; }).join('') + '</div>';
  }
  async function home() {
    A.say('ad-msg', '');
    try {
      var r = await db().rpc('admin_overview');
      if (r.error) throw r.error;
      paintHome(r.data);
    } catch (e) { A.say('ad-msg', 'Chưa tải được số liệu: ' + A.err(e)); }
  }
  $('ad-feedback').onclick = function () { A.fromAdmin(true); window.TWFeedback.open(); };
  $('ad-reports').onclick = function () { window.TWCommunity.openNotif(); };
  $('ad-walhalla').onclick = function () { A.fromAdmin(true); $('open-walhalla').click(); };

  window.TWAdmin = { load: load, home: home, board: board };
})();
