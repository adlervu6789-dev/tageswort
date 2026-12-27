// Màn mở khóa: câu chuyện gặp gỡ, rồi bảng chúc mừng nhận huy hiệu, Ấn hoặc danh hiệu.
// Mỗi món là một khóa: '1-3' (huy hiệu), '1-an' (Ấn), 't-2' (đã vượt qua mức 2), 'm-2' (mức 2 vừa mở khóa).
(function (root) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = null, back = null; // S = { list, i, step: 'tale' | 'win', read, seen, done }
  function J() { return root.TWJourney; }
  function esc(s) { return root.TWApp.esc(s); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }

  function info(key) {
    var p = key.split('-');
    if (p[0] === 't') return { title: +p[1], name: J().title(+p[1]), text: [J().reached(+p[1])] };
    if (p[0] === 'm') return { title: +p[1], start: true, name: J().title(+p[1]), text: J().start(+p[1]) };
    var n = +p[0], R = J().REALMS[n - 1], s = p[1] === 'an';
    return { realm: n, n: s ? 0 : +p[1], where: R.name, name: s ? R.seal : R.b[p[1] - 1], tale: root.TWStories.get(n, p[1]) };
  }
  function art(x) {
    if (x.title) return '<img src="' + J().rankSrc(x.title, 384) + '" width="176" height="176" alt="">';
    if (!x.n) return '<img src="' + J().sealSrc(x.realm, 384) + '" width="176" height="176" alt="">';
    if (J().hasArt(x.realm)) return '<img src="img/cuu-gioi/hh-' + x.realm + '-' + x.n + '-384.webp" width="176" height="176" alt="">';
    return '<span class="tl-soon">' + ic('star') + '</span>'; // giới chưa có tranh huy hiệu
  }
  // Hai bản Việt, Đức nằm chồng cùng một chỗ, chỉ hiện một bản: đổi tiếng thì khung không nhảy và giữ chỗ đang đọc.
  function side(lang, kicker, name, text) {
    return '<div lang="' + lang + '"><p class="tl-k">' + esc(kicker) + '</p><h2>' + esc(name) + '</h2>' + text.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
  }
  function lang() { try { return localStorage.getItem('tw_tale_lang') === 'de' ? 'de' : 'vi'; } catch (e) { return 'vi'; } }
  function paintLang(l) {
    document.querySelectorAll('#tl-in [data-tl-lang]').forEach(function (b) {
      var on = b.getAttribute('data-tl-lang') === l;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('#tl-in .tl-two > div').forEach(function (d) {
      var on = d.lang === l, h = d.querySelector('h2');
      d.classList.toggle('on', on);
      if (on) { h.id = 'tl-h'; h.tabIndex = -1; } else h.removeAttribute('id'); // tên đang hiện là tiêu đề của khung
    });
  }
  function tale(x) {
    return '<div class="tl-top"><img src="img/cuu-gioi/gioi-' + x.realm + '-rong-960.webp" width="960" height="540" alt=""></div>' +
      '<div class="tl-body"><div class="segc tl-lang" role="group" aria-label="Ngôn ngữ của câu chuyện"><button type="button" data-tl-lang="vi" aria-label="Tiếng Việt">VN</button><button type="button" data-tl-lang="de" aria-label="Tiếng Đức">DE</button></div>' +
      '<div class="tl-two">' + side('vi', x.where + ' · ' + (x.n ? 'Cuộc gặp gỡ thứ ' + x.n : 'Ấn của giới'), x.name, x.tale.text) +
      side('de', x.where + ' · ' + (x.n ? 'Begegnung ' + x.n : 'Das Siegel dieser Welt'), x.tale.nameDe, x.tale.textDe) + '</div>' +
      '<div class="tl-de"><div><b lang="de">„' + esc(x.tale.de) + '“</b><span>' + esc(x.tale.vi) + '</span></div><button type="button" class="icon-btn" data-tl="say" aria-label="Nghe câu tiếng Đức">' + ic('volume-2') + '</button></div></div>';
  }
  function win(x) {
    var got = x.n && !S.read ? J().count(x.realm, S.list[S.i]) : 0;
    return '<div class="tl-win"><div class="tl-art">' + art(x) + '</div><p class="tl-k">' + (x.start ? (S.seen && x.title > 1 ? 'Đã mở khóa mức ' : 'Mức ') + x.title + ' trên 7' : !x.title ? 'Chúc mừng!' : 'Chúc mừng! Bạn đã ' + (x.title < 7 ? 'vượt qua' : 'chạm tới')) + '</p><h2 id="tl-h" tabindex="-1">' + esc(x.name) + '</h2><p>' +
      (x.title ? x.text.map(esc).join('</p><p class="tl-q">') : x.n ? 'Bạn đã mở khóa huy hiệu ' + esc(x.name) + '.' : 'Bạn đã đủ 5 huy hiệu và nhận Ấn của ' + esc(x.where) + '.') + '</p>' +
      (got ? '<div class="tl-n"><span class="dots" aria-hidden="true">' + [1, 2, 3, 4, 5].map(function (i) { return '<i' + (i <= got ? ' class="on"' : '') + '></i>'; }).join('') + '</span><small>' + got + '/5 huy hiệu của ' + esc(x.where) + '</small></div>' : '') + '</div>';
  }
  function paint() {
    var x = info(S.list[S.i]), last = S.i === S.list.length - 1;
    if (S.step === 'tale' && !x.tale) S.step = 'win';
    $('tl-in').innerHTML = S.step === 'tale' ? tale(x) : win(x);
    $('tl-in').className = 'tl-in ' + S.step;
    if (S.step === 'tale') paintLang(lang());
    $('tl-go').textContent = S.read ? 'Đóng' : S.step === 'tale' ? (x.n ? 'Nhận huy hiệu' : 'Nhận Ấn') : x.start ? (x.title === 1 ? 'Lên đường' : 'Tôi sẵn sàng') : last || x.title ? 'Tiếp tục hành trình' : 'Xem tiếp';
    $('tale-modal').firstElementChild.scrollTop = 0;
    $('tl-h').focus({ preventScroll: true });
    if (S.step === 'win') { if (!x.start) root.TWUi.haptic('good'); if (S.seen) S.seen(S.list[S.i]); }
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
    var b = e.target.closest('[data-tl-lang]'), l = b && b.getAttribute('data-tl-lang');
    if (l) {
      try { localStorage.setItem('tw_tale_lang', l); } catch (x) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
      return paintLang(l);
    }
    if (e.target.closest('[data-tl="say"]')) root.twSpeak(info(S.list[S.i]).tale.de, true);
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S) close(); });
  root.TWUi.draggableSheet($('tale-modal'), close);
  root.TWTale = { open: open, close: close, isOpen: function () { return !!S; } };
})(window);
