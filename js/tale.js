// Màn mở khóa: câu chuyện gặp gỡ, rồi bảng chúc mừng nhận huy hiệu, Ấn hoặc danh hiệu.
// Mỗi món là một khóa: '1-3' (huy hiệu), '1-an' (Ấn), 't-2' (danh hiệu, không có truyện).
(function (root) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = null, back = null; // S = { list, i, step: 'tale' | 'win', read, seen, done }
  function J() { return root.TWJourney; }
  function esc(s) { return root.TWApp.esc(s); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }

  function info(key) {
    var p = key.split('-');
    if (p[0] === 't') return { title: +p[1], name: J().title(+p[1]) };
    var n = +p[0], R = J().REALMS[n - 1], s = p[1] === 'an';
    return { realm: n, n: s ? 0 : +p[1], where: R.name, name: s ? R.seal : R.b[p[1] - 1], tale: root.TWStories.get(n, p[1]) };
  }
  function art(x) {
    if (x.title) return '<img src="img/rank/v1/H' + x.title + '-192.webp" width="176" height="176" alt="">';
    if (!x.n) return '<img src="img/cuu-gioi/an-' + x.realm + '-384.webp" width="176" height="176" alt="">';
    if (J().hasArt(x.realm)) return '<img src="img/cuu-gioi/hh-' + x.realm + '-' + x.n + '-384.webp" width="176" height="176" alt="">';
    return '<span class="tl-soon">' + ic('star') + '</span>'; // giới chưa có tranh huy hiệu
  }
  function tale(x) {
    return '<div class="tl-top"><img src="img/cuu-gioi/gioi-' + x.realm + '-rong-960.webp" width="960" height="540" alt=""></div>' +
      '<div class="tl-body"><p class="tl-k">' + esc(x.where) + ' · ' + (x.n ? 'Cuộc gặp gỡ thứ ' + x.n : 'Ấn của giới') + '</p><h2 id="tl-h" tabindex="-1">' + esc(x.name) + '</h2>' +
      x.tale.text.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') +
      '<div class="tl-de"><div><b lang="de">„' + esc(x.tale.de) + '“</b><span>' + esc(x.tale.vi) + '</span></div><button type="button" class="icon-btn" data-tl="say" aria-label="Nghe câu tiếng Đức">' + ic('volume-2') + '</button></div></div>';
  }
  function win(x) {
    var got = x.n && !S.read ? J().count(x.realm, S.list[S.i]) : 0;
    return '<div class="tl-win"><div class="tl-art">' + art(x) + '</div><p class="tl-k">Chúc mừng!</p><h2 id="tl-h" tabindex="-1">' + esc(x.name) + '</h2><p>' +
      (x.title ? 'Bạn đã lên danh hiệu mới trên hành trình đi tìm tri thức.' : x.n ? 'Bạn đã mở khóa huy hiệu ' + esc(x.name) + '.' : 'Bạn đã đủ 5 huy hiệu và nhận Ấn của ' + esc(x.where) + '.') + '</p>' +
      (got ? '<div class="tl-n"><span class="dots" aria-hidden="true">' + [1, 2, 3, 4, 5].map(function (i) { return '<i' + (i <= got ? ' class="on"' : '') + '></i>'; }).join('') + '</span><small>' + got + '/5 huy hiệu của ' + esc(x.where) + '</small></div>' : '') + '</div>';
  }
  function paint() {
    var x = info(S.list[S.i]), last = S.i === S.list.length - 1;
    if (S.step === 'tale' && !x.tale) S.step = 'win';
    $('tl-in').innerHTML = S.step === 'tale' ? tale(x) : win(x);
    $('tl-in').className = 'tl-in ' + S.step;
    $('tl-go').textContent = S.read ? 'Đóng' : S.step === 'tale' ? (x.n ? 'Nhận huy hiệu' : 'Nhận Ấn') : last ? 'Tiếp tục hành trình' : 'Xem tiếp';
    $('tale-modal').firstElementChild.scrollTop = 0;
    $('tl-h').focus({ preventScroll: true });
    if (S.step === 'win') { root.TWUi.haptic('good'); if (S.seen) S.seen(S.list[S.i]); }
  }
  // opt.read: chỉ đọc lại truyện. opt.seen(khóa): gọi khi một món đã được trao trên màn hình.
  function open(list, opt) {
    if (S || !list.length) return;
    S = { list: list, i: 0, step: 'tale', read: !!(opt && opt.read), seen: opt && opt.seen };
    back = document.activeElement;
    $('main').inert = true; $('tabbar').inert = true;
    document.documentElement.classList.add('tl-lock');
    root.TWUi.openSheet($('tale-modal'));
    paint();
  }
  function next() {
    if (!S) return;
    if (S.read) return close();
    if (S.step === 'tale') S.step = 'win';
    else if (S.i < S.list.length - 1) { S.i++; S.step = 'tale'; }
    else return close();
    paint();
  }
  function close() {
    if (!S) return;
    // Đóng giữa chừng: món đang xem coi như đã nhận, các món sau để lần tới.
    if (S.seen && S.step === 'tale') S.seen(S.list[S.i]);
    S = null;
    $('main').inert = false; $('tabbar').inert = false;
    document.documentElement.classList.remove('tl-lock');
    root.TWUi.closeSheet($('tale-modal'));
    if (back && back.isConnected) back.focus({ preventScroll: true });
    back = null;
  }
  $('tl-go').onclick = next;
  $('tl-x').onclick = close;
  $('tl-in').onclick = function (e) {
    if (e.target.closest('[data-tl="say"]')) root.twSpeak(info(S.list[S.i]).tale.de, true);
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S) close(); });
  root.TWUi.draggableSheet($('tale-modal'), close);
  root.TWTale = { open: open, close: close, isOpen: function () { return !!S; } };
})(window);
