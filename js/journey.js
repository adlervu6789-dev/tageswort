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
  var ART = [1, 2]; // Các giới đã có tranh huy hiệu, giới còn lại hiện biểu tượng tạm.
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
  // Trả về các khóa của js/tale.js: '1-3' huy hiệu, '1-an' Ấn, 't-2' danh hiệu.
  function news(old, j) {
    if (!old) return [];
    var out = [];
    REALMS.forEach(function (r, i) {
      var n = i + 1, got = mine(j, n).sort(), had = got.filter(function (k) { return old.b.indexOf(n + '-' + k) >= 0; });
      got.forEach(function (k) { if (had.indexOf(k) < 0) out.push(n + '-' + k); });
      if (had.length < 5 && got.length === 5) out.push(n + '-an');
    });
    if (j.title > old.t) out.push('t-' + j.title);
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
    // Máy mới của người đã có nhiều huy hiệu: không mở lại từng truyện cũ.
    if (!old && list.length > 2) list = [];
    queue(((old && old.q) || []).concat(list));
    unlock();
    if (list.length && !root.TWTale.isOpen()) root.TWUi.toast('Có câu chuyện mới đang chờ bạn ở Cửu Giới');
  }
  // Hàng chờ những truyện chưa xem (q), lưu trên máy để không mất khi đang học dở.
  function queue(q) {
    try { localStorage.setItem('tw_journey_' + owner, JSON.stringify({ b: J.badges.map(function (b) { return b.realm + '-' + b.n; }), t: J.title, q: q })); } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
  }
  function waiting() { try { return JSON.parse(localStorage.getItem('tw_journey_' + owner)).q || []; } catch (e) { return []; } }
  // Mở truyện đang chờ. Chỉ mở ở màn nghỉ (Cửu Giới, trong một giới, Hồ sơ), không cắt ngang lúc học.
  function unlock() {
    if (!ready() || root.TWTale.isOpen() || document.querySelector('.modal:not([hidden])')) return;
    var el = document.querySelector('#main > section:not(.hidden)');
    if (!el || !/^(home|realm|hs)-view$/.test(el.id)) return;
    root.TWTale.open(waiting(), { seen: function (key) { queue(waiting().filter(function (k) { return k !== key; })); } });
  }
  function ready() { return J && owner === uid(); }

  function paint() {
    if (!ready()) return;
    $('hoso-info').textContent = title(J.title) + ' · ' + counts(J.badges.length, J.seals);
    paintRealm(); paintHoso();
  }
  function seal(n, on, w) { return '<img class="seal' + (on ? ' on' : '') + '" src="img/cuu-gioi/an-' + n + '-' + (w > 96 ? 384 : 192) + '.webp" width="' + w + '" height="' + w + '" alt="" loading="lazy">'; }
  function dots(n, got) { return '<span class="dots" role="img" aria-label="' + got.length + ' trên 5 huy hiệu">' + REALMS[n - 1].b.map(function (x, k) { return '<i' + (got.indexOf(k + 1) >= 0 ? ' class="on"' : '') + '></i>'; }).join('') + '</span>'; }
  // Trong một giới: Ấn và 5 huy hiệu. Huy hiệu chưa mở hiện tranh xám mờ, giống Ấn.
  function badge(realm, n, on) {
    if (ART.indexOf(realm) < 0) return '<span class="jb-c">' + ic(on ? 'star' : 'lock') + '</span>';
    return '<span class="jb-a"><img class="seal' + (on ? ' on' : '') + '" src="img/cuu-gioi/hh-' + realm + '-' + n + '-192.webp" width="80" height="80" alt="" loading="lazy">' + (on ? '' : '<i>' + ic('lock') + '</i>') + '</span>';
  }
  function paintRealm() {
    var n = A().realm(), box = $('realm-badges');
    box.hidden = !n || !ready();
    if (box.hidden) return;
    var R = REALMS[n - 1], got = mine(J, n), full = got.length === 5, test = A().isOwner(); // chủ app xem thử được mọi truyện
    box.innerHTML = '<h2 class="h-sec">Huy hiệu của ' + R.name + '</h2><div class="card jb"><div class="jb-s">' + (full || test ? '<button type="button" class="jb-o" data-tale="' + n + '-an" aria-label="Câu chuyện của ' + esc(R.seal) + '">' + seal(n, full, 104) + '</button>' : seal(n, full, 104)) + '<div><small class="muted">Ấn của giới</small><h3>' + esc(R.seal) + '</h3><p>' +
      (full ? 'Đã nhận. Bạn có đủ 5 huy hiệu.' : 'Học và luyện trong giới này để mở từng huy hiệu. Đủ 5 thì nhận Ấn.') + '</p></div></div><div class="jb-g">' + R.b.map(function (name, i) {
      var on = got.indexOf(i + 1) >= 0;
      var tag = on || test ? ['button type="button" data-tale="' + n + '-' + (i + 1) + '"', 'button'] : ['div', 'div'];
      return '<' + tag[0] + ' class="jb-i' + (on ? ' on' : '') + '">' + badge(n, i + 1, on) + '<b>' + esc(name) + '</b><small>' + (on ? 'Đã nhận' : 'Chưa mở') + '</small></' + tag[1] + '>';
    }).join('') + '</div>' + (test ? '<p class="jb-h">Tài khoản quản trị: chạm vào huy hiệu hoặc Ấn để xem thử lúc mở khóa.</p>' : got.length ? '<p class="jb-h">Chạm vào huy hiệu đã nhận để đọc lại câu chuyện.</p>' : '') + '<button type="button" class="btn sec" data-board="' + n + '">' + ic('trophy') + 'Bảng xếp hạng của ' + R.name + '</button></div>';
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
      if (all) $('wh-note').textContent = rows.length ? lead(rows.filter(function (x) { return x.pos <= 20; }).length) : '';
      $('wh-body').innerHTML = !all ? realmBoard(rows) : rows.length ? hall(rows) : emptyHall();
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
    var b = e.target.closest && e.target.closest('[data-board], [data-to-realm], [data-tale]');
    if (!b) return;
    if (b.hasAttribute('data-tale')) return root.TWTale.open([b.getAttribute('data-tale')], { read: !A().isOwner() });
    if (b.hasAttribute('data-board')) openBoard(+b.getAttribute('data-board')); else A().openRealm(+b.getAttribute('data-to-realm'));
  });

  api.hasArt = function (n) { return ART.indexOf(n) >= 0; };
  // Có bao nhiêu huy hiệu của giới khi vừa nhận huy hiệu này. Xem thử thì tính theo thứ tự trong giới.
  api.count = function (n, key) {
    var q = waiting(), left = q.slice(q.indexOf(key) + 1).filter(function (k) { return /^\d-\d$/.test(k) && +k[0] === n; }).length;
    return A().isOwner() ? +key[2] : mine(J, n).length - (q.indexOf(key) < 0 ? 0 : left);
  };
  api.load = load; api.unlock = unlock; api.paintRealm = paintRealm; api.paintHoso = paintHoso;
  root.TWJourney = api;
})(typeof window !== 'undefined' ? window : globalThis);
