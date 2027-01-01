// Quản trị > Người học: ai vừa đăng ký, ai đang học, ai cần hỏi thăm. Chỉ chủ app thấy (máy chủ kiểm tra: admin_learners, 0046).
// Chỉ hiện con số và ngày giờ, không tải từ, câu hay ghi chú của người học.
(function (root) {
  'use strict';
  var AWAY = 3; // vắng từ 3 ngày trở lên
  function daysAgo(at, now) {
    var a = new Date(at), b = new Date(now || Date.now()); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 864e5);
  }
  // Nhãn trạng thái: [chữ, màu].
  function status(u, now) {
    if (!u.confirmed_at) return ['Chưa xác nhận email', 'c-slate'];
    if (!u.last_at) return ['Chưa bắt đầu', 'c-orange'];
    var n = daysAgo(u.last_at, now);
    return n >= AWAY ? ['Vắng ' + n + ' ngày', 'red'] : ['Đang học', 'green'];
  }
  // Người đăng ký sau lần xem danh sách gần nhất.
  function isNew(u, seen) { return !seen || Date.parse(u.created_at) > Date.parse(seen); }
  function when(at, now) {
    var d = new Date(at), n = daysAgo(at, now), t = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    return n === 0 ? t + ' hôm nay' : n === 1 ? t + ' hôm qua' : t + ' ngày ' + d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function nameOf(u) { return u.name || 'Chưa đặt tên'; }
  var api = { status: status, isNew: isNew, when: when, daysAgo: daysAgo };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var A = root.TWApp, $ = function (id) { return document.getElementById(id); }, esc = A.esc;
  var L = null, listY = 0; // L = { at, seen, list }
  async function load() {
    var r = await A.db().rpc('admin_learners');
    if (r.error) throw r.error;
    return r.data;
  }
  async function photos(list) { // ảnh đại diện, mỗi lần 100 người
    for (var i = 0; i < list.length; i += 100) await root.TWProfile.fetch(list.slice(i, i + 100).map(function (u) { return u.id; }));
  }
  function tag(u) { var s = status(u); return '<span class="tag ' + s[1] + '">' + s[0] + '</span>'; }
  function last(u) { return u.last_at ? 'Học gần nhất ' + when(u.last_at) : 'Chưa học buổi nào'; }

  // ---------- Dòng "Người học" ở màn Quản trị ----------
  function paintRow() {
    var n = L ? L.list.filter(function (u) { return isNew(u, L.seen); }).length : 0, b = $('ad-learn-new');
    $('ad-learn-n').textContent = !L ? 'Chưa tải được' : !L.list.length ? 'Chưa có ai đăng ký' : n ? n + ' người mới từ lần xem trước' : 'Không có người mới từ lần xem trước';
    b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
  }
  async function row() {
    try { L = await load(); } catch (e) { L = null; }
    paintRow();
  }

  // ---------- Danh sách, mới nhất ở trên ----------
  function paintList() {
    $('al-n').textContent = L.list.length ? L.list.length + ' người' : '';
    $('al-list').innerHTML = L.list.length ? '<div class="card hlist">' + L.list.map(function (u) {
      return '<button type="button" class="hrow al-r" data-learner="' + esc(u.id) + '">' + root.TWProfile.av(u.id, nameOf(u), 44) +
        '<span class="h-t"><b>' + esc(nameOf(u)) + (isNew(u, L.seen) ? ' <i class="al-new">Mới</i>' : '') + '</b><small class="al-mail">' + esc(u.email) + '</small>' +
        '<small>Đăng ký ' + when(u.created_at) + '</small><small>' + last(u) + '</small>' + tag(u) + '</span>' + root.TWIcon('chevron-right', 'chev') + '</button>';
    }).join('') + '</div>' : '<p class="card ad-text muted">Chưa có ai đăng ký.</p>';
  }
  async function open() {
    A.show('ad-learners-view'); A.say('al-msg', ''); listY = 0;
    if (L) paintList(); else $('al-list').innerHTML = '<p class="card ad-text muted">Đang tải danh sách…</p>';
    try {
      L = await load(); paintList();
      A.db().rpc('admin_learners_seen', { p_at: L.at }).then(function () {}, function () { /* lần mở sau đánh dấu lại */ });
      await photos(L.list); paintList();
    } catch (e) {
      if (!L) $('al-list').innerHTML = '';
      A.say('al-msg', 'Chưa tải được danh sách: ' + A.err(e));
    }
  }

  // ---------- Một người ----------
  function num(n, label) { return '<div><b>' + n + '</b><span>' + label + '</span></div>'; }
  function line(k, v) { return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
  function one(id) {
    var u = L && L.list.filter(function (x) { return x.id === id; })[0]; if (!u) return;
    listY = root.scrollY;
    $('au-head').innerHTML = root.TWProfile.av(u.id, nameOf(u), 72) + '<div><h1 class="lt">' + esc(nameOf(u)) + '</h1><a href="mailto:' + esc(encodeURIComponent(u.email).replace(/%40/g, '@')) + '">' + esc(u.email) + '</a>' + tag(u) + '</div>';
    $('au-nums').innerHTML = num(root.TWTime.fmt(u.seconds), 'tổng thời gian học') + num(u.streak + ' ngày', 'chuỗi đang chạy') + num(u.words, 'từ đã gieo') + num(u.sentences, 'câu đã đặt');
    $('au-info').innerHTML = line('Đăng ký', when(u.created_at)) + line('Xác nhận email', u.confirmed_at ? when(u.confirmed_at) : 'Chưa') +
      line('Học gần nhất', u.last_at ? when(u.last_at) : 'Chưa học') + line('Số ngày đã học', u.days);
    var R = root.TWOpen.ORDER.filter(function (n) { return u.realms[n]; });
    $('au-realms').innerHTML = R.length ? R.map(function (n) { return line(root.TWOpen.NAMES[n - 1], root.TWTime.fmt(u.realms[n])); }).join('') : '<p class="muted">Chưa vào giới nào.</p>';
    A.show('ad-learner-view');
  }

  $('ad-learners').onclick = open;
  $('al-back').onclick = A.openAdmin;
  $('au-back').onclick = function () { A.show('ad-learners-view'); root.scrollTo(0, listY); };
  $('al-list').addEventListener('click', function (e) { var b = e.target.closest('[data-learner]'); if (b) one(b.getAttribute('data-learner')); });
  root.TWLearners = { row: row };
})(typeof window !== 'undefined' ? window : globalThis);
