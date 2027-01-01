// Bong bóng "Tra từ / Báo lỗi / Góp ý": có ở mọi màn hình; màn đăng nhập chỉ có Báo lỗi và Góp ý. Kéo đi chỗ khác được, chạm thì mở khung gửi ngay trên màn đang dùng.
// Gửi qua hàm gop_y_gui (migration 0047); máy chủ giới hạn số lần gửi, cỡ và loại ảnh. Quản trị viên đọc ở màn Góp ý (js/feedback.js).
// Tên trong file này tránh chữ "feedback", "report" vì bộ chặn quảng cáo hay ẩn hoặc chặn các tên đó.
(function (root) {
  'use strict';
  // Tên màn hình gửi kèm. Thêm màn mới vào index.html thì thêm tên ở đây (tests/gop-y.test.js kiểm tra).
  var SCREENS = {
    'loading': 'Màn chờ tải', 'auth-view': 'Đăng nhập', 'reset-view': 'Đặt mật khẩu mới', 'home-view': 'Cửu Giới', 'admin-view': 'Quản trị', 'qt-notes-view': 'Sổ tay quản trị',
    'qt-learners-view': 'Người học', 'qt-learner-view': 'Một người học', 'qt-realm-view': 'Quản trị một giới', 'walhalla-view': 'Walhalla', 'about-view': 'Về Tageswort',
    'realm-view': 'Trang của giới', 'garden-view': 'Vườn của bạn', 'care-view': 'Chăm cây', 'ket-view': 'Kết trái', 'reflex-view': 'Phản xạ nhanh', 'hai-view': 'Hái quả',
    'guide-view': 'Hướng dẫn', 'notes-view': 'Sổ tay', 'note-view': 'Một ghi chú', 'feedback-view': 'Góp ý', 'community-view': 'Valkyrie', 'notif-view': 'Thông báo',
    'settings-view': 'Cài đặt', 'photo-view': 'Chụp ảnh thêm từ', 'prep-view': 'Chuẩn bị từ', 'gr-view': 'Ngữ pháp', 'gr-day-view': 'Ngữ pháp: một ngày học', 'gr-run-view': 'Ngữ pháp: làm bài',
    'gr-result-view': 'Ngữ pháp: kết quả', 'gr-prac-view': 'Ngữ pháp: luyện tập', 'gr-prof-view': 'Ngữ pháp: hồ sơ', 'gr-look-view': 'Tra cứu ngữ pháp', 'gr-topic-view': 'Ngữ pháp: một chủ đề',
    'gr-err-view': 'Ngữ pháp: lỗi sai', 'gr-rep-view': 'Ngữ pháp: báo cáo', 'sp-view': 'Luyện nói', 'sp-part-view': 'Luyện nói: làm bài', 'sp-result-view': 'Luyện nói: kết quả',
    'sp-err-view': 'Luyện nói: lỗi sai', 'nap-view': 'Nạp câu hỏi', 'nap-done-view': 'Nạp câu hỏi: xong', 'hs-view': 'Hồ sơ năng lực', 'lesen-view': 'Luyện đọc', 'lesen-do-view': 'Luyện đọc: làm bài',
    'learn-view': 'Học từ, đặt câu', 'review-view': 'Ôn từ', 'rv-summary-view': 'Ôn từ: kết quả', 'errors-view': 'Sổ lỗi', 'err-run-view': 'Sổ lỗi: làm lại', 'seed-view': 'Kho Tageswort',
    'bank-view': 'Kho từ', 'word-view': 'Chi tiết một từ', 'summary-view': 'Gieo xong', 'verbs-view': 'Động từ', 'verb-view': 'Chi tiết động từ', 'vrv-view': 'Ôn động từ', 'vrv-summary-view': 'Ôn động từ: kết quả'
  };
  // Loại máy và trình duyệt, viết cho người đọc: "iPhone, iOS 18.5 · Safari · 390×844".
  function device(ua, touch) {
    var m, os = (m = /iPhone.*? OS ([\d_]+)/.exec(ua)) ? 'iPhone, iOS ' + m[1].replace(/_/g, '.')
      : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'iPad'
      : (m = /Android ([\d.]+)(?:; ([^;)]+))?/.exec(ua)) ? 'Android ' + m[1] + (m[2] && m[2].trim() !== 'K' ? ', ' + m[2].trim() : '')
      : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    var apps = [[/FBAN|FBAV/, 'trong app Facebook'], [/Instagram/, 'trong app Instagram'], [/Zalo/, 'trong app Zalo'], [/Edg\w*\/([\d]+)/, 'Edge'], [/SamsungBrowser\/([\d]+)/, 'Samsung Internet'], [/(?:OPR|OPT)\/([\d]+)/, 'Opera'],
      [/(?:CriOS|Chrome)\/([\d]+)/, 'Chrome'], [/(?:FxiOS|Firefox)\/([\d]+)/, 'Firefox'], [/Version\/([\d.]+).*Safari/, 'Safari']], br = '';
    apps.some(function (a) { m = a[0].exec(ua); if (m) br = a[1] + (m[1] ? ' ' + m[1] : ''); return !!m; });
    return os && br ? os + ' · ' + br : ua.slice(0, 200);
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { SCREENS: SCREENS, device: device }; return; }

  var KEY = 'tw_bong_bong', MAX = 400 * 1024;
  var tab = 'loi', shot = null, busy = false, back = null;
  var HINT = { loi: 'Lỗi xảy ra thế nào? Bạn đã bấm gì, app hiện ra sao?', y_tuong: 'Bạn muốn chức năng nào tốt hơn, hoặc cần thêm gì?' };

  var dot = document.createElement('button');
  dot.type = 'button'; dot.className = 'gy-dot'; dot.setAttribute('aria-label', 'Tra từ, báo lỗi hoặc góp ý'); dot.setAttribute('aria-haspopup', 'dialog');
  dot.innerHTML = root.TWIcon('message-circle');
  var box = document.createElement('div');
  box.className = 'modal gy-box'; box.hidden = true;
  box.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="gy-h" tabindex="-1">' +
    '<div class="grabber"></div><div class="sheet-h"><b id="gy-h"></b><button type="button" class="icon-btn" id="gy-x" aria-label="Đóng">' + root.TWIcon('x') + '</button></div>' +
    '<div class="segc" id="gy-tabs" role="group" aria-label="Chọn việc"><button type="button" data-gy="tra">Tra từ</button><button type="button" data-gy="loi">Báo lỗi</button><button type="button" data-gy="y_tuong">Góp ý</button></div>' +
    '<div id="gy-tra"><label class="gy-find">' + root.TWIcon('search') + '<input id="gy-q" type="search" placeholder="Tìm từ tiếng Đức hoặc nghĩa tiếng Việt" aria-label="Tra từ" autocomplete="off" autocapitalize="off" enterkeyhint="search"></label><div id="gy-out" class="search-results" aria-live="polite"></div></div><div id="gy-form">' +
    '<label for="gy-body" class="sr-only">Nội dung</label><textarea id="gy-body" rows="4" maxlength="2000"></textarea>' +
    '<input type="file" id="gy-file" accept="image/*" hidden><div id="gy-pic"></div>' +
    '<p class="muted small gy-note">Tageswort nhận kèm tên màn hình, loại máy và trình duyệt để tìm lỗi nhanh hơn.</p>' +
    '<button type="button" class="btn" id="gy-send" disabled>Gửi</button><div id="gy-msg" class="msg" role="status"></div></div></div>';
  document.body.appendChild(dot); document.body.appendChild(box);
  var $ = function (id) { return document.getElementById(id); }, card = box.firstElementChild;
  function say(t) { $('gy-msg').textContent = t || ''; $('gy-msg').className = 'msg' + (t ? ' err' : ''); if (t) $('gy-msg').scrollIntoView({ block: 'nearest' }); }

  // ---------- Vị trí: bám mép trái hoặc phải, nhớ trên máy ----------
  function place(left, y) { dot.classList.toggle('left', left); dot.style.setProperty('--gy-y', y); }
  try { var p = JSON.parse(localStorage.getItem(KEY)); if (p && p.y >= 0 && p.y <= 1) place(!!p.left, p.y); } catch (e) { /* chưa từng kéo */ }
  var drag = null, moved = false;
  dot.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    var r = dot.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, r: r }; moved = false;
    try { dot.setPointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ }
  });
  dot.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // rung tay khi chạm không phải là kéo
    moved = true; dot.classList.add('drag');
    dx = Math.max(4 - drag.r.left, Math.min(innerWidth - 4 - drag.r.right, dx)); dy = Math.max(4 - drag.r.top, Math.min(innerHeight - 4 - drag.r.bottom, dy));
    dot.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  });
  function drop() {
    if (!drag) return;
    drag = null; if (!moved) return;
    var r = dot.getBoundingClientRect(), left = r.left + r.width / 2 < innerWidth / 2, y = Math.round(r.top / innerHeight * 1000) / 1000;
    dot.classList.remove('drag'); dot.style.transform = ''; place(left, y);
    var to = dot.getBoundingClientRect();
    if (dot.animate && !root.TWUi.reduceMotion) dot.animate([{ transform: 'translate(' + (r.left - to.left) + 'px,' + (r.top - to.top) + 'px)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    try { localStorage.setItem(KEY, JSON.stringify({ left: left, y: y })); } catch (e) { /* trình duyệt chặn lưu tạm: chỉ nhớ tới khi tải lại */ }
    setTimeout(function () { moved = false; }, 50); // cú click đi sau khi thả tay không mở khung
  }
  dot.addEventListener('pointerup', drop); dot.addEventListener('pointercancel', drop);

  // Điện thoại: ẩn khi đang gõ chữ để không che ô nhập và bàn phím (máy tính đủ chỗ nên vẫn hiện, xem style.css).
  // Lúc đó lối vào Tra từ là nút kính lúp ở hàng phím ä ö ü ß (js/umlaut.js).
  function isText(a) { return a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|range|file|submit|color)$/.test(a.type)); }
  function typing() { var a = document.activeElement; return !!a && !box.contains(a) && isText(a); }
  function sync() { dot.classList.toggle('typing', typing()); }
  document.addEventListener('focusin', sync);
  document.addEventListener('focusout', function () { setTimeout(sync, 150); });

  // ---------- Tra từ ----------
  var timer = null, failed = false;
  function can() { return !!root.TWApp.session() && !/^(auth|reset)-view$/.test(document.body.getAttribute('data-view') || ''); }
  function results() {
    var q = $('gy-q').value;
    $('gy-out').innerHTML = failed ? '<p class="muted">Chưa mở được kho từ. Kiểm tra mạng rồi thử lại.</p><button type="button" class="btn sec sm" id="gy-again">Thử lại</button>'
      : !root.TWTra.ready() && q.trim().length > 1 ? '<p class="muted">Đang mở kho từ…</p>' : root.TWTra.html(q);
  }
  async function lookup() {
    failed = false; results();
    try { await root.TWTra.load(); } catch (e) { failed = true; }
    results();
  }

  // ---------- Khung ----------
  function where() {
    var id = document.body.getAttribute('data-view') || 'loading', n = root.TWApp.realm(), s = SCREENS[id] || id;
    if (n && id !== 'realm-view') s += ' (' + root.TWApp.backName() + ')'; else if (n) s = root.TWApp.backName();
    if (document.querySelector('.fe:not([hidden])')) s = 'Làm quen lần đầu';
    else if (!$('tale-modal').hidden) s += ', đang mở câu chuyện'; else if (!$('search-modal').hidden) s += ', đang mở Tra cứu';
    return s;
  }
  function paint() {
    box.querySelectorAll('[data-gy]').forEach(function (b) { var on = b.getAttribute('data-gy') === tab; if (b.getAttribute('data-gy') === 'tra') b.hidden = !can(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var tra = tab === 'tra'; box.classList.toggle('tra', tra); $('gy-tra').hidden = !tra; $('gy-form').hidden = tra;
    $('gy-h').textContent = tra ? 'Tra từ' : 'Gửi cho Tageswort';
    if (!tra) $('gy-body').placeholder = HINT[tab];
    $('gy-pic').innerHTML = shot ? '<div class="gy-shot"><img src="' + shot + '" alt="Ảnh sẽ gửi kèm"><span class="sp small">Đã thêm ảnh</span><button type="button" class="btn sec sm" id="gy-unpick">Bỏ ảnh</button></div>'
      : '<button type="button" class="btn sec" id="gy-pick">' + root.TWIcon('image') + 'Thêm ảnh chụp màn hình</button>';
    count();
  }
  function count() { $('gy-send').disabled = busy || $('gy-body').value.trim().length < 3; $('gy-send').textContent = busy ? 'Đang gửi…' : 'Gửi'; }
  // Bàn phím và hàng phím ä ö ü ß chiếm phần dưới màn hình: khung gửi nằm trên chúng.
  function fit() {
    if (box.hidden) return;
    var v = root.visualViewport, gap = v ? Math.max(0, innerHeight - v.offsetTop - v.height) : 0, bar = document.querySelector('.uml-bar');
    box.style.top = (v ? v.offsetTop : 0) + 'px';
    box.style.bottom = gap + (bar && !bar.hidden ? bar.offsetHeight : 0) + 'px';
    box.classList.toggle('short', box.clientHeight < 480); // bàn phím đang mở: bỏ dòng tiêu đề, nhường chỗ cho kết quả
  }
  if (root.visualViewport) { root.visualViewport.addEventListener('resize', fit); root.visualViewport.addEventListener('scroll', fit); }
  box.addEventListener('focusin', function () { setTimeout(fit, 0); }); box.addEventListener('focusout', function () { setTimeout(fit, 200); });

  // Mở ra là ở Tra từ; đang viết dở một tin thì mở lại đúng tin đó.
  function open(want) {
    if (!box.hidden) return;
    var draft = tab !== 'tra' && ($('gy-body').value.trim() || shot);
    if (!can()) { if (tab === 'tra') tab = 'loi'; } else if (want === 'tra' || !draft) tab = 'tra';
    back = document.activeElement; say(''); paint();
    root.TWUi.openSheet(box); document.body.classList.add('gy-on'); fit();
    if (tab === 'tra') { $('gy-q').focus({ preventScroll: true }); $('gy-q').select(); return lookup(); }
    (root.matchMedia('(hover: hover) and (pointer: fine)').matches ? $('gy-body') : card).focus({ preventScroll: true });
  }
  // Đóng mà chưa gửi thì chữ và ảnh vẫn còn khi mở lại.
  function close() {
    if (box.hidden) return;
    var to = back && back.isConnected && back !== document.body ? back : null; back = null;
    // Đang đặt câu thì trả con trỏ về ô câu ngay trong cú chạm, nhờ vậy bàn phím điện thoại không bị đóng.
    if (to && isText(to)) { to.focus({ preventScroll: true }); to = null; } else if (box.contains(document.activeElement)) document.activeElement.blur();
    root.TWUi.closeSheet(box, function () { document.body.classList.remove('gy-on'); if (to) to.focus({ preventScroll: true }); });
  }

  // Thu nhỏ thành JPEG; vẽ lại qua canvas nên thông tin vị trí trong ảnh cũng mất.
  function shrink(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); no(new Error('Không đọc được ảnh này. Bạn thử ảnh khác nhé.')); };
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, side = 1600, q = 0.85, out;
        do {
          var k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas'), g = c.getContext('2d');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL('image/jpeg', q);
          if (q > 0.6) q -= 0.12; else side *= 0.75;
        } while (out.length * 0.75 > MAX && side > 300);
        URL.revokeObjectURL(url);
        if (out.indexOf('data:image/jpeg') !== 0) return no(new Error('Không đọc được ảnh này. Bạn thử ảnh khác nhé.'));
        ok(out);
      };
      img.src = url;
    });
  }
  async function take(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return say('Chỉ thêm được ảnh.');
    say('');
    try { shot = await shrink(file); paint(); } catch (e) { say(e.message); }
  }
  async function send() {
    var body = $('gy-body').value.trim(), pic = shot, kind = tab;
    if (busy || body.length < 3) return;
    busy = true; count(); say('');
    var n = root.TWApp.realm(), r;
    try {
      r = await root.twDb.rpc('gop_y_gui', { p_kind: kind, p_body: body, p_page: n ? 'gioi-' + n : null, p_screen: where(),
        p_device: device(navigator.userAgent, navigator.maxTouchPoints) + ' · ' + innerWidth + '×' + innerHeight + ' · ' + location.hostname, p_image: pic ? pic.slice(pic.indexOf(',') + 1) : null });
    } catch (e) { r = { error: e }; }
    busy = false; count();
    if (r.error) {
      var m = r.error.message || '';
      return say(/qua_nhieu/.test(m) ? 'Đã có nhiều tin gửi liên tiếp. Bạn thử lại sau một giờ nhé.' : /gop_y_anh/.test(m) ? 'Ảnh này không gửi được. Bạn bỏ ảnh hoặc chọn ảnh khác nhé.' : root.twError(r.error));
    }
    $('gy-body').value = ''; shot = null; close();
    root.TWUi.toast(r.data && r.data.image === false ? 'Đã gửi phần chữ, ảnh chưa lưu được' : kind === 'loi' ? 'Đã gửi báo lỗi. Cảm ơn bạn!' : 'Đã gửi góp ý. Cảm ơn bạn!');
  }

  // Phím và cú chạm ở đây không được tới các phím tắt của bài đang làm bên dưới (Enter sang câu, 1–4 chọn đáp án).
  dot.addEventListener('keydown', function (e) { e.stopPropagation(); });
  dot.addEventListener('click', function (e) { e.stopPropagation(); if (!moved) open(); });
  box.addEventListener('keydown', function (e) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); return close(); }
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(card.querySelectorAll('button, textarea, input:not([type=file])'), function (x) { return !x.disabled && x.offsetParent; }), a = document.activeElement;
    if (e.shiftKey && (a === f[0] || a === card)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  box.addEventListener('click', function (e) {
    e.stopPropagation();
    if (root.TWTra.click(e)) return;
    var t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-gy')) { tab = t.getAttribute('data-gy'); say(''); paint(); if (tab === 'tra') { $('gy-q').focus({ preventScroll: true }); lookup(); } }
    else if (t.id === 'gy-again') lookup();
    else if (t.id === 'gy-x') close(); else if (t.id === 'gy-pick') $('gy-file').click();
    else if (t.id === 'gy-unpick') { shot = null; paint(); } else if (t.id === 'gy-send') send();
  });
  box.addEventListener('paste', function (e) {
    var f = Array.prototype.filter.call((e.clipboardData || {}).files || [], function (x) { return /^image\//.test(x.type); })[0];
    if (f) { e.preventDefault(); take(f); }
  });
  $('gy-file').onchange = function () { take(this.files[0]); this.value = ''; };
  $('gy-body').addEventListener('input', count);
  $('gy-q').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(results, 120); });
  $('gy-q').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); results(); this.blur(); } }); // cất bàn phím để xem kết quả
  $('gy-out').addEventListener('pointerdown', function (e) { e.stopPropagation(); }); // cuộn kết quả không phải là kéo khung xuống
  root.TWUi.draggableSheet(box, close);
  root.TWGopY = { open: open, can: can, inside: function (el) { return box.contains(el); } };
  paint(); sync();
})(typeof window !== 'undefined' ? window : globalThis);
