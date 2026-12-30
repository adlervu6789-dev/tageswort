// Hồ sơ: ảnh đại diện (kho ảnh riêng tư 'avatars', link ký tạm 1 giờ, app tự lấy link mới khi hết hạn) và tên hiển thị.
// TWProfile.av(userId, name, size) trả về HTML ảnh đại diện.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var BUCKET = 'avatars';
  var paths = {};   // user_id -> avatar_path ('' = không có)
  var names = {};   // user_id -> tên hiển thị
  var urls = {};    // avatar_path -> signed url
  var at = {};      // avatar_path -> lúc ký link
  var STALE = 50 * 60 * 1000; // link sống 60 phút, đổi sớm 10 phút

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { var s = A.session(); return s && s.user.id; }
  function hue(id) { var h = 0; id = String(id || ''); for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h; }
  function initial(n) { return (String(n || '?').replace(/^Người học\s*/, '').charAt(0) || '?').toUpperCase(); }

  function av(uid, name, size) {
    size = size || 40;
    var p = paths[uid], u = fresh(p) ? urls[p] : null;
    if (p && !u) renew(p);
    return '<span class="av" style="--s:' + size + 'px;--h:' + hue(uid) + '"' + (p ? ' data-av="' + esc(p) + '"' : '') + ' data-i="' + esc(initial(name)) + '"><span class="av-in">' +
      (u ? pic(u) : '<b>' + esc(initial(name)) + '</b>') + '</span></span>';
  }

  function pic(u) { return '<img src="' + esc(u) + '" alt="" loading="lazy">'; }
  function fresh(p) { return !!(p && urls[p] && Date.now() - at[p] < STALE); }
  async function sign(list) {
    var t = Date.now(), s = await db().storage.from(BUCKET).createSignedUrls(list, 3600);
    (s.data || []).forEach(function (o) { if (o.signedUrl) { urls[o.path] = o.signedUrl; at[o.path] = t; } });
  }
  // Mở app quá lâu thì link cũ hết hạn: gom các ảnh cần, ký lại một lần rồi thay ngay trên màn hình.
  var queue = {}, timer = null, tried = {};
  function renew(p) {
    if (queue[p] || Date.now() - (tried[p] || 0) < 60000) return; // lỗi thật (mất mạng, ảnh đã xoá) thì chờ 1 phút mới thử lại
    queue[p] = true;
    if (!timer) timer = setTimeout(async function () {
      var list = Object.keys(queue); timer = null;
      list.forEach(function (x) { tried[x] = Date.now(); });
      try { await sign(list); } catch (e) { /* giữ chữ cái đầu */ }
      list.forEach(function (x) { delete queue[x]; });
      document.querySelectorAll('.av[data-av]').forEach(function (el) {
        var x = el.getAttribute('data-av'), box = el.querySelector('.av-in');
        if (list.indexOf(x) >= 0 && fresh(x) && !box.querySelector('img')) box.innerHTML = pic(urls[x]);
      });
    }, 0);
  }
  // Ảnh không tải được: hiện chữ cái đầu thay cho biểu tượng ảnh vỡ, rồi thử lấy link mới.
  document.addEventListener('error', function (e) {
    var el = e.target && e.target.tagName === 'IMG' && e.target.closest('.av[data-av]');
    if (!el) return;
    var p = el.getAttribute('data-av');
    if (urls[p] === e.target.getAttribute('src')) delete urls[p];
    e.target.parentNode.innerHTML = '<b>' + esc(el.getAttribute('data-i')) + '</b>';
    renew(p);
  }, true);

  // Tải ảnh của nhiều người một lúc (bỏ qua người đã có trong bộ nhớ).
  async function fetch(ids, force) {
    ids = (ids || []).filter(function (x, i, a) { return x && a.indexOf(x) === i && (force || !(x in paths)); });
    if (!ids.length) return;
    var r = await db().from('profiles').select('*').in('user_id', ids);
    if (r.error) return;
    ids.forEach(function (x) { paths[x] = names[x] = ''; });
    (r.data || []).forEach(function (x) { paths[x.user_id] = x.avatar_path || ''; names[x.user_id] = x.nickname || ''; });
    var need = ids.map(function (x) { return paths[x]; }).filter(function (p) { return p && !fresh(p); });
    if (!need.length) return;
    await sign(need);
  }

  // Cắt vuông ở giữa, thu về 320×320, JPEG.
  function crop(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h), N = 320;
        var c = document.createElement('canvas'); c.width = N; c.height = N;
        c.getContext('2d').drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, N, N);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('Không đọc được ảnh.')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này.')); };
      img.src = url;
    });
  }

  function myName() { return names[me()] || 'Bạn'; }
  // Ảnh đại diện ở đầu Trang chủ và trên thanh mục của máy tính.
  // Bên cạnh ảnh là loại tài khoản, chỉ để xem. Hiện mới có Admin (chủ app); sau này thêm Premium, Trial ở đây.
  function accountType() { return A.isOwner() ? 'Admin' : ''; }
  function paintMe() {
    if (!me()) return;
    var t = accountType();
    document.querySelectorAll('[data-me]').forEach(function (b) {
      b.innerHTML = (t ? '<span class="me-tag">' + t + '</span>' : '') + av(me(), myName(), 38);
      b.setAttribute('aria-label', (t ? 'Tài khoản ' + t + '. ' : '') + 'Hồ sơ và cài đặt');
    });
    fitMe();
  }
  // Điện thoại: nút tìm kiếm đứng ngay trước loại tài khoản. Không đủ chỗ thì logo chỉ còn biểu tượng.
  function fitMe() {
    var top = document.querySelector('.home-top'), b = top.querySelector('[data-me]');
    if (!b.offsetWidth) return;
    document.documentElement.style.setProperty('--me-w', b.offsetWidth + 'px');
    top.classList.toggle('tight', b.offsetWidth + 44 + 160 > top.clientWidth);
  }
  window.addEventListener('resize', fitMe);
  function paintSettings() {
    if (!$('pf-av')) return;
    $('pf-av').innerHTML = av(me(), myName(), 72);
    if (document.activeElement !== $('pf-nick')) $('pf-nick').value = names[me()] || '';
    $('pf-remove').hidden = !paths[me()];
  }
  async function loadMine() {
    await fetch([me()], true);
    paintSettings(); paintMe();
  }

  async function save(fields) {
    var r = await db().from('profiles').upsert(Object.assign({ user_id: me(), updated_at: new Date().toISOString() }, fields));
    if (r.error) throw r.error;
  }

  // Lưu ảnh JPEG đã cắt làm ảnh đại diện rồi xoá ảnh cũ.
  async function saveAvatar(blob) {
    var old = paths[me()], path = me() + '/' + Date.now().toString(36) + '.jpg';
    var up = await db().storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw up.error;
    await save({ avatar_path: path });
    if (old && old !== path) db().storage.from(BUCKET).remove([old]);
    delete urls[path];
    await loadMine();
  }
  async function saveName(n) {
    await save({ nickname: n || null });
    names[me()] = n;
    paintSettings(); paintMe();
  }
  function mine() { var p = paths[me()]; return { name: names[me()] || '', path: p || '', url: fresh(p) ? urls[p] : '' }; }

  $('pf-pick').onclick = function () { $('pf-file').click(); };
  $('pf-file').onchange = async function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    A.say('pf-msg', 'Đang tải ảnh lên…', true);
    $('pf-pick').disabled = true;
    try {
      await saveAvatar(await crop(f));
      A.say('pf-msg', 'Đã đổi ảnh đại diện.', true);
    } catch (e) { A.say('pf-msg', A.err(e)); }
    $('pf-pick').disabled = false;
  };
  $('pf-remove').onclick = async function () {
    var old = paths[me()];
    try {
      await save({ avatar_path: null });
      if (old) db().storage.from(BUCKET).remove([old]);
      paths[me()] = '';
      paintSettings(); paintMe();
      A.say('pf-msg', 'Đã xoá ảnh đại diện.', true);
    } catch (e) { A.say('pf-msg', A.err(e)); }
  };

  $('pf-nick-save').onclick = async function () {
    var n = window.TWFirst.clean($('pf-nick').value), s;
    $('pf-sug').innerHTML = '';
    try {
      if (n && (n.length < 2 || n.length > 24)) throw new Error('Tên hiển thị dài 2–24 ký tự.');
      if (n && (s = await window.TWFirst.clash(n))) {
        $('pf-sug').innerHTML = window.TWFirst.sugHtml(s);
        return A.say('pf-msg', 'Tên ' + n + ' đã có người dùng. Bạn chọn một tên còn trống bên trên, hoặc gõ tên khác.');
      }
      await saveName(n);
      A.say('pf-msg', 'Đã lưu tên hiển thị.', true);
    } catch (e) { A.say('pf-msg', A.err(e)); }
  };

  $('pf-sug').onclick = function (e) {
    var b = e.target.closest('[data-use]'); if (!b) return;
    $('pf-nick').value = b.getAttribute('data-use'); $('pf-nick-save').click();
  };

  window.TWProfile = { mine: mine, crop: crop, saveAvatar: saveAvatar, saveName: saveName, av: av, fetch: fetch, loadMine: loadMine, paintMe: paintMe, paintSettings: paintSettings };
})();
