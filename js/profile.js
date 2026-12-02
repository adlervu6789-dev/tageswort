// Hồ sơ: ảnh đại diện (kho ảnh riêng tư 'avatars', link ký tạm 1 giờ) + khung theo màu rank.
// TWProfile.av(userId, name, tier, size) trả về HTML ảnh đại diện có khung; tier = null nếu người đó không bật xếp hạng.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var BUCKET = 'avatars';
  var paths = {};   // user_id -> avatar_path ('' = không có)
  var urls = {};    // avatar_path -> signed url
  var KEYS = ['dong', 'bac', 'vang', 'bach-kim', 'kim-cuong', 'cao-thu', 'thach-dau'];

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function me() { var s = A.session(); return s && s.user.id; }
  function hue(id) { var h = 0; id = String(id || ''); for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360; return h; }
  function initial(n) { return (String(n || '?').replace(/^Người học\s*/, '').charAt(0) || '?').toUpperCase(); }
  function rankKey(t) { return KEYS[Math.min(6, Math.floor(Math.min(t, 13) / 2))]; }

  // Ảnh đại diện có khung. Rank càng cao khung càng sáng (CSS .av-<rank>).
  function av(uid, name, tier, size) {
    size = size || 40;
    var p = paths[uid], u = p ? urls[p] : null;
    var fr = tier == null ? 'av-none' : 'av-' + rankKey(tier) + (tier > 13 ? ' av-star' : '');
    return '<span class="av ' + fr + '" style="--s:' + size + 'px;--h:' + hue(uid) + '"><span class="av-ring"></span><span class="av-in">' +
      (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : '<b>' + esc(initial(name)) + '</b>') + '</span></span>';
  }

  // Tải ảnh của nhiều người một lúc (bỏ qua người đã có trong bộ nhớ).
  async function fetch(ids, force) {
    ids = (ids || []).filter(function (x, i, a) { return x && a.indexOf(x) === i && (force || !(x in paths)); });
    if (!ids.length) return;
    var r = await db().from('profiles').select('user_id, avatar_path').in('user_id', ids);
    if (r.error) return;
    ids.forEach(function (x) { paths[x] = ''; });
    (r.data || []).forEach(function (x) { paths[x.user_id] = x.avatar_path || ''; });
    var need = ids.map(function (x) { return paths[x]; }).filter(function (p) { return p && !urls[p]; });
    if (!need.length) return;
    var s = await db().storage.from(BUCKET).createSignedUrls(need, 3600);
    (s.data || []).forEach(function (o) { if (o.signedUrl) urls[o.path] = o.signedUrl; });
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

  function myTier() { var R = window.TWRank, s = R && R.state(); return s && s.enabled ? s.tier : null; }
  function myName() { var s = window.TWRank && window.TWRank.state(); return (s && s.nickname) || 'Bạn'; }
  function paintSettings() {
    if (!$('pf-av')) return;
    $('pf-av').innerHTML = av(me(), myName(), myTier(), 72);
    $('pf-remove').hidden = !paths[me()];
  }
  async function loadMine() {
    await fetch([me()], true);
    paintSettings();
    if (window.TWRank) window.TWRank.paint();
  }

  async function save(path) {
    var r = await db().from('profiles').upsert({ user_id: me(), avatar_path: path, updated_at: new Date().toISOString() });
    if (r.error) throw r.error;
  }

  $('pf-pick').onclick = function () { $('pf-file').click(); };
  $('pf-file').onchange = async function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    A.say('pf-msg', 'Đang tải ảnh lên…', true);
    $('pf-pick').disabled = true;
    var old = paths[me()];
    try {
      var b = await crop(f);
      var path = me() + '/' + Date.now().toString(36) + '.jpg';
      var up = await db().storage.from(BUCKET).upload(path, b, { contentType: 'image/jpeg', upsert: true });
      if (up.error) throw up.error;
      await save(path);
      if (old && old !== path) db().storage.from(BUCKET).remove([old]);
      delete urls[path];
      await loadMine();
      A.say('pf-msg', 'Đã đổi ảnh đại diện.', true);
    } catch (e) { A.say('pf-msg', A.err(e)); }
    $('pf-pick').disabled = false;
  };
  $('pf-remove').onclick = async function () {
    var old = paths[me()];
    try {
      await save(null);
      if (old) db().storage.from(BUCKET).remove([old]);
      paths[me()] = '';
      paintSettings(); if (window.TWRank) window.TWRank.paint();
      A.say('pf-msg', 'Đã xoá ảnh đại diện.', true);
    } catch (e) { A.say('pf-msg', A.err(e)); }
  };

  window.TWProfile = { av: av, fetch: fetch, loadMine: loadMine, paintSettings: paintSettings };
})();
