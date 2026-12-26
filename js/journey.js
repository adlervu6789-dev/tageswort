// Hành trình cửu giới: 45 huy hiệu, 9 Ấn, 7 danh hiệu và bảng Walhalla.
// Máy chủ tính tất cả (my_journey, walhalla). App không biết và không hiện điều kiện thời gian của huy hiệu.
(function (root) {
  'use strict';
  var TITLES = ['Lữ Khách', 'Người Chăm Cây', 'Học Giả', 'Sứ Giả', 'Kỵ Sĩ', 'Người Giữ Cầu', 'Huyền Thoại'];
  var REALMS = [
    { name: 'Midgard', seal: 'Lông quạ Munin', b: ['Ask và Embla', 'Ratatosk', 'Rắn Midgard', 'Hugin', 'Munin'] },
    { name: 'Svartalfheim', seal: 'Búa Mjölnir', b: ['Andvari', 'Alvíss', 'Dvalin', 'Brokk', 'Sindri'] },
    { name: 'Jötunheim', seal: 'Con mắt của Odin', b: ['Logi', 'Hugi', 'Elli', 'Utgarda-Loki', 'Mímir'] },
    { name: 'Hel', seal: 'Nhẫn Draupnir', b: ['Chó Garm', 'Módgud', 'Hermod', 'Nữ thần Hel', 'Baldr'] },
    { name: 'Alfheim', seal: 'Gươm của Freyr', b: ['Tiên ánh sáng', 'Byggvir', 'Beyla', 'Skírnir', 'Freyr'] },
    { name: 'Niflheim', seal: 'Tù và Gjallarhorn', b: ['Rắn Góinn', 'Níðhöggr', 'Audhumla', 'Ymir', 'Heimdall'] },
    { name: 'Vanaheim', seal: 'Rượu thơ Odrerir', b: ['Hönir', 'Njörd', 'Freyja', 'Kvasir', 'Bragi'] },
    { name: 'Muspelheim', seal: 'Gươm lửa của Surtr', b: ['Ngựa Alsvid', 'Sól', 'Con trai Muspell', 'Sinmara', 'Surtr'] },
    { name: 'Asgard', seal: 'Giáo Gungnir', b: ['Idun', 'Týr', 'Frigg', 'Thor', 'Odin'] }
  ];
  function title(n) { return TITLES[n - 1] || TITLES[0]; }
  function mine(j, realm) { return j.badges.filter(function (b) { return b.realm === realm; }).map(function (b) { return b.n; }); }

  // Còn thiếu gì để lên danh hiệu kế tiếp.
  function missing(next) {
    if (!next) return '';
    var out = [];
    if (next.f) out.push(next.f + ' huy hiệu nền tảng');
    if (next.s) out.push(next.s + ' huy hiệu kỹ năng');
    if (next.e) out.push(next.e + ' huy hiệu luyện thi');
    if (next.weeks_done < next.weeks) out.push(next.weeks === 1 ? 'một tuần học đủ 5 ngày' : next.weeks + ' tuần liền học đủ 5 ngày (đang có ' + next.weeks_done + ')');
    if (next.final) out.push('trận cuối Ragnarök (sắp mở)');
    var last = out.pop();
    return 'Để lên ' + title(next.title) + ', bạn còn cần ' + (out.length ? out.join(', ') + ' và ' : '') + last + '.';
  }
  // Những thứ vừa nhận, so với lần xem trước ({ b: ['1-1', …], t: danh hiệu }).
  function news(old, j) {
    if (!old) return [];
    var out = j.badges.filter(function (b) { return old.b.indexOf(b.realm + '-' + b.n) < 0; }).map(function (b) { return 'Huy hiệu mới: ' + REALMS[b.realm - 1].b[b.n - 1]; });
    REALMS.forEach(function (r, i) {
      var had = old.b.filter(function (k) { return k.charAt(0) === String(i + 1); }).length;
      if (had < 5 && mine(j, i + 1).length === 5) out.push('Nhận Ấn của ' + r.name + ': ' + r.seal);
    });
    if (j.title > old.t) out.push('Danh hiệu mới: ' + title(j.title));
    return out;
  }

  var api = { TITLES: TITLES, REALMS: REALMS, title: title, missing: missing, news: news };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  var $ = function (id) { return document.getElementById(id); };
  var J = null, owner = '', board = 0;
  function A() { return root.TWApp; }
  function esc(s) { return A().esc(s); }
  function uid() { var s = A().session(); return s && s.user.id; }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function medal(t, w) { return '<img src="img/rank/v1/H' + t + '-' + (w > 48 ? 192 : 96) + '.webp" width="' + w + '" height="' + w + '" alt="">'; }
  function tree(t) {
    var n = Math.min(4, Math.ceil(t / 2)), k = document.documentElement.getAttribute('data-skin');
    return k === 'binh-minh' || k === 'cuc-quang' ? 'img/rank/v2/CAY-' + n + '-' + k + '-768.webp' : 'img/rank/v1/CAY-' + n + '-768.webp';
  }
  function counts(b, s) { return b + ' huy hiệu' + (s ? ' · ' + s + ' Ấn' : ''); }

  async function load() {
    var id = uid(); if (!id) return;
    var r = await A().db().rpc('my_journey');
    if (r.error) throw r.error;
    if (id !== uid()) return;
    J = r.data; owner = id;
    paint(); tell();
  }
  function tell() {
    var key = 'tw_journey_' + owner, old = null;
    try { old = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { /* coi như chưa xem lần nào */ }
    var list = news(old || { b: [], t: 1 }, J);
    try { localStorage.setItem(key, JSON.stringify({ b: J.badges.map(function (b) { return b.realm + '-' + b.n; }), t: J.title })); } catch (e) { return; }
    // Máy mới của người đã có nhiều huy hiệu: không báo lại từng cái cũ.
    if (!old && list.length > 2) return;
    list.forEach(function (t, i) { setTimeout(function () { root.TWUi.toast(t); if (!i) root.TWUi.haptic('good'); }, i * 2600); });
  }
  function ready() { return J && owner === uid(); }

  function paint() {
    if (!ready()) return;
    $('hoso-info').textContent = title(J.title) + ' · ' + counts(J.badges.length, J.seals);
    paintRealm(); paintHoso();
  }
  function seal(n, on, w) { return '<img class="seal' + (on ? ' on' : '') + '" src="img/cuu-gioi/an-' + n + '-' + (w > 96 ? 384 : 192) + '.webp" width="' + w + '" height="' + w + '" alt="" loading="lazy">'; }
  function dots(n, got) { return '<span class="dots" role="img" aria-label="' + got.length + ' trên 5 huy hiệu">' + REALMS[n - 1].b.map(function (x, k) { return '<i' + (got.indexOf(k + 1) >= 0 ? ' class="on"' : '') + '></i>'; }).join('') + '</span>'; }
  // Trong một giới: Ấn và 5 huy hiệu. Biểu tượng huy hiệu là chỗ giữ, sẽ thay bằng tranh của từng nhân vật.
  function paintRealm() {
    var n = A().realm(), box = $('realm-badges');
    box.hidden = !n || !ready();
    if (box.hidden) return;
    var R = REALMS[n - 1], got = mine(J, n), full = got.length === 5;
    box.innerHTML = '<h2 class="h-sec">Huy hiệu của ' + R.name + '</h2><div class="card jb"><div class="jb-s">' + seal(n, full, 104) + '<div><small class="muted">Ấn của giới</small><h3>' + esc(R.seal) + '</h3><p>' +
      (full ? 'Đã nhận. Bạn có đủ 5 huy hiệu.' : 'Học và luyện trong giới này để mở từng huy hiệu. Đủ 5 thì nhận Ấn.') + '</p></div></div><div class="jb-g">' + R.b.map(function (name, i) {
      var on = got.indexOf(i + 1) >= 0;
      return '<div class="jb-i' + (on ? ' on' : '') + '"><span class="jb-c">' + ic(on ? 'star' : 'lock') + '</span><b>' + esc(name) + '</b><small>' + (on ? 'Đã nhận' : 'Chưa mở') + '</small></div>';
    }).join('') + '</div><button type="button" class="btn sec" data-board="' + n + '">' + ic('trophy') + 'Bảng xếp hạng của ' + R.name + '</button></div>';
  }
  // Mục Huy hiệu của Hồ sơ năng lực: danh hiệu, cây, điều còn thiếu và chín Ấn.
  function paintHoso() {
    if (!ready()) return;
    $('hs-journey').innerHTML = '<div class="card jh"><img class="jh-tree" src="' + tree(J.title) + '" alt=""><div class="jh-t">' + medal(J.title, 72) + '<div><small class="muted">Danh hiệu của bạn</small><h2>' + title(J.title) + '</h2><span class="muted small">' + J.badges.length + '/45 huy hiệu · ' + J.seals + '/9 Ấn</span></div></div>' +
      (J.next ? '<p class="jh-n">' + esc(missing(J.next)) + '</p>' : '') + '</div><h2 class="h-sec">Chín Ấn</h2><div class="card jh-r">' + REALMS.map(function (r, i) {
        var got = mine(J, i + 1);
        return '<button type="button" data-to-realm="' + (i + 1) + '">' + seal(i + 1, got.length === 5, 76) + '<b>' + r.name + '</b>' + dots(i + 1, got) + '</button>';
      }).join('') + '</div>';
  }

  // ---------- Walhalla (realm = 0) hoặc bảng của một giới ----------
  function you(x) { return x.me ? ' <em>Bạn</em>' : ''; }
  function sealIc() { return '<img class="wh-an" src="img/cuu-gioi/khung-an-96.webp" width="20" height="20" alt="">'; }
  function starIc() { return '<span class="wh-hh">' + ic('star') + '</span>'; }
  function num(n, word, icon) { return '<span class="wh-n">' + (icon || '') + '<b>' + n + '</b><span class="wh-w">' + word + '</span></span>'; }
  function meAttr(x) { return x.me ? ' id="wh-me" tabindex="-1"' : ''; }
  // Bục ba người đầu. Đọc theo thứ tự 1, 2, 3; trên màn hình hạng 1 đứng giữa.
  function podium(rows) {
    return '<ol class="wh-pod">' + rows.map(function (x) {
      return '<li class="wh-p p' + x.pos + (x.me ? ' me' : '') + '"' + meAttr(x) + '><span class="wh-f">' + root.TWProfile.av(x.user_id, x.name, 96) + '<img src="img/cuu-gioi/khung-' + x.pos + '-384.webp" alt=""></span>' +
        '<b class="wh-no"><span class="sr-only">Hạng </span>' + x.pos + '</b><b class="wh-name">' + esc(x.name) + you(x) + '</b><span class="wh-t">' + medal(x.title, 23) + '<span>' + title(x.title) + '</span></span>' +
        '<span class="wh-c">' + num(x.seals, 'Ấn', sealIc()) + num(x.badges, 'huy hiệu', starIc()) + '</span></li>';
    }).join('') + '</ol>';
  }
  function row(x, gap) {
    return (gap ? '<li class="wh-gap" aria-hidden="true">•••</li>' : '') + '<li class="wh-r' + (x.me ? ' me' : '') + '"' + meAttr(x) + '><b class="wh-pos"><span class="sr-only">Hạng </span>' + x.pos + '</b>' + root.TWProfile.av(x.user_id, x.name, 44) +
      '<span class="wh-who"><b class="wh-name">' + esc(x.name) + you(x) + '</b><span class="wh-t">' + medal(x.title, 23) + '<span>' + title(x.title) + '</span></span></span>' + num(x.seals, 'Ấn') + num(x.badges, 'huy hiệu') + '</li>';
  }
  function table(rows) {
    var rule = '<p class="wh-rule">Ưu tiên danh hiệu, số Ấn, rồi số huy hiệu.<br>Nếu bằng nhau, người đạt trước xếp trên.</p>';
    function col(list, from, note) {
      return '<div class="wh-col"><div class="wh-th" aria-hidden="true"><span>Hạng</span><span>Người học</span><span>' + sealIc() + 'Ấn</span><span>' + starIc() + 'Huy hiệu</span></div><ol>' + list.map(function (x, i) {
        var before = rows[from + i - 1]; return row(x, before && x.pos > before.pos + 1);
      }).join('') + '</ol>' + note + '</div>';
    }
    if (!rows.length) return '';
    var two = rows.length > 9;
    return '<div class="wh-tb' + (two ? ' two' : '') + '">' + col(rows.slice(0, 9), 0, two ? '' : rule) + (two ? col(rows.slice(9), 9, rule) : '') + '</div>';
  }
  function hall(rows) {
    var top = rows.filter(function (x) { return x.pos <= 3; }), rest = rows.filter(function (x) { return x.pos > 3; }), mineRow = rows.some(function (x) { return x.me; });
    return podium(top) + (rest.length ? '<div class="wh-h"><h2>Bảng xếp hạng</h2>' + (mineRow ? '<button type="button" id="wh-find">' + ic('arrow-down') + 'Vị trí của bạn</button>' : '') + '</div>' : '') + table(rest) +
      (mineRow || A().isOwner() ? '' : '<p class="muted small jw-m">Bạn sẽ có tên ở đây khi nhận huy hiệu đầu tiên.</p>') +
      '<h2 class="wh-line wh-nine"><span>Chín Ấn</span></h2><div class="wh-seals">' + REALMS.map(function (r, i) { return '<img src="img/cuu-gioi/an-' + (i + 1) + '-192.webp" width="58" height="58" alt="' + esc(r.seal) + '" loading="lazy">'; }).join('') + '</div>';
  }
  function emptyHall() {
    return '<div class="wh-empty"><img src="img/cuu-gioi/ghe-trong-640.webp" width="245" height="245" alt=""><p>Một chỗ ngồi đang chờ bạn<br>tại Walhalla.</p><button type="button" class="btn" id="wh-home">Về ' + (A().fromAdmin() ? 'Quản trị' : 'Cửu Giới') + '</button></div>';
  }
  function realmBoard(rows) {
    return '<div class="card jw-card">' + (!rows.length ? '<p class="muted small jw-m">Chưa có ai trên bảng. Hãy là người đầu tiên nhận huy hiệu.</p>' : rows.map(function (x, i) {
      return (i && x.pos > rows[i - 1].pos + 1 ? '<div class="jw-gap" aria-hidden="true">···</div>' : '') +
        '<div class="jw' + (x.me ? ' me' : '') + '"><b class="jw-p">' + x.pos + '</b>' + root.TWProfile.av(x.user_id, x.name, 40) + '<span class="h-t"><b>' + esc(x.name) + you(x) + '</b><small>' + x.badges + '/5 huy hiệu</small></span></div>';
    }).join('') + (rows.some(function (x) { return x.me; }) ? '' : '<p class="muted small jw-m">Bạn sẽ có tên ở đây khi nhận huy hiệu đầu tiên.</p>')) + '</div>';
  }
  function lead(n) { return n + ' người học đi xa nhất qua chín giới'; }
  // TẠM: dữ liệu mẫu cho bản xem thử, gỡ trước khi lên website
  function sample() {
    return 'Lan 7 9 45|Minh 6 8 43|Anna 5 8 42|Mai Anh 5 7 39|Quốc 5 7 38|Linh 5 6 34|Tuấn 4 6 32|Hà 4 5 29|Đức 4 5 27|Vy 4 4 24|Khôi 3 4 23|Thảo 3 4 22|Người học mẫu 3 4 21|Ngọc 3 3 19|Trà My 3 3 17|Chi 2 2 14|Duy 2 2 12|Hương 2 1 9|Phúc 1 1 6|Nhi 1 0 4'.split('|').map(function (t, i) {
      var m = t.match(/^(.+) (\d) (\d) (\d+)$/);
      return { pos: i + 1, user_id: '0000' + i + '-mau', name: m[1], title: +m[2], seals: +m[3], badges: +m[4], me: i === 12 };
    });
  }
  async function openBoard(realm) {
    board = realm || 0;
    var all = !board, name = all ? 'Walhalla' : REALMS[board - 1].name, me = board, back = all ? (A().fromAdmin() ? 'Quản trị' : 'Cửu Giới') : name;
    $('walhalla-view').classList.toggle('wh', all);
    $('wh-title').innerHTML = '<span>' + esc(name) + '</span>';
    $('wh-back').querySelector('span').textContent = back;
    $('wh-back').setAttribute('aria-label', 'Về ' + back);
    $('wh-note').textContent = all ? lead(20) : 'Xếp theo số huy hiệu trong ' + name + ', rồi ai đạt trước.';
    $('wh-body').innerHTML = '<p class="muted small jw-m">Đang tải…</p>';
    A().show('walhalla-view');
    try {
      var r = await A().db().rpc('walhalla', all ? {} : { p_realm: board });
      if (r.error) throw r.error;
      var rows = r.data || [];
      await root.TWProfile.fetch(rows.map(function (x) { return x.user_id; }));
      if (me !== board) return;
      var mau = all && !rows.length && root.location.hostname.indexOf('claude-') === 0; // TẠM: chỉ bản xem thử, gỡ trước khi lên website
      if (mau) rows = sample();
      if (all) $('wh-note').textContent = rows.length ? lead(rows.filter(function (x) { return x.pos <= 20; }).length) : '';
      $('wh-body').innerHTML = (mau ? '<p class="muted small jw-m">Bản xem thử: tên và thành tích là dữ liệu mẫu.</p>' : '') + (!all ? realmBoard(rows) : rows.length ? hall(rows) : emptyHall());
    } catch (e) {
      if (me === board) $('wh-body').innerHTML = '<p class="muted small jw-m">Chưa tải được bảng xếp hạng: ' + esc(A().err(e)) + '</p>';
    }
  }
  function findMe() {
    var el = $('wh-me'), calm = root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  }
  function leaveBoard() { if (A().fromAdmin()) A().openAdmin(); else A().home(); }
  $('open-walhalla').onclick = function () { openBoard(0); };
  $('wh-back').onclick = leaveBoard;
  $('wh-body').onclick = function (e) {
    var b = e.target.closest('button');
    if (b && b.id === 'wh-find') findMe(); else if (b && b.id === 'wh-home') leaveBoard();
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-board], [data-to-realm]');
    if (!b) return;
    if (b.hasAttribute('data-board')) openBoard(+b.getAttribute('data-board')); else A().openRealm(+b.getAttribute('data-to-realm'));
  });

  api.load = load; api.paintRealm = paintRealm; api.paintHoso = paintHoso;
  root.TWJourney = api;
})(typeof window !== 'undefined' ? window : globalThis);
