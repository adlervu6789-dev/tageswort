// Chụp ảnh thêm hạt giống. Ảnh có chữ: đọc chữ ngay trên máy (tesseract.js, Apache 2.0, js/vendor/tesseract), chọn từ rồi bỏ ảnh.
// Ảnh đồ vật: người học ghi tên, ảnh lưu ở kho riêng "word-photos" (migration 0039) và đi theo từ (words.photo_path).
(function () {
  'use strict';
  var C = window.TWPhotoCore, A = window.TWApp, BUCKET = 'word-photos', DIR = 'js/vendor/tesseract/';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return A.esc(s); }
  function ic(n) { return window.TWIcon(n); }
  function me() { return A.session().user.id; }
  function store() { return A.db().storage.from(BUCKET); }
  function open() { return !$('photo-view').classList.contains('hidden'); }

  // Thu nhỏ ảnh (vẽ lại nên cũng bỏ luôn vị trí GPS và thông tin máy ảnh).
  function shrink(file, max) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res({ blob: b, w: c.width, h: c.height, url: URL.createObjectURL(b) }) : rej(new Error('Không đọc được ảnh này.')); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh này.')); };
      img.src = url;
    });
  }

  // ---------- Ảnh đồ vật đang chờ từ tiếng Đức ----------
  var items = [], owner = ''; // { id, name, path, blob, url, busy, failed }
  function mine() { var u = me(); if (owner !== u) { items = []; owner = u; } return items; }
  function draft() { return mine().filter(function (p) { return p.path; }).map(function (p) { return { id: p.id, name: p.name, path: p.path }; }); }
  function restore(list) {
    if (mine().length) return; // còn trong bộ nhớ thì mới hơn bản nháp
    items = (Array.isArray(list) ? list : []).filter(function (p) { return p && p.path && p.path.indexOf(owner + '/') === 0; });
  }
  function upload(p) {
    p.failed = false;
    p.busy = (async function () {
      var path = owner + '/' + p.id + '.jpg';
      try {
        var r = await store().upload(path, p.blob, { contentType: 'image/jpeg', upsert: false });
        if (r.error && !/exists|duplicate/i.test(r.error.message || '')) throw r.error;
        if (items.indexOf(p) < 0) { remove([path]); return; } // đã bỏ trong lúc đang tải lên
        p.path = path;
      } catch (e) { p.failed = true; }
      p.busy = null;
      A.prepChanged();
    })();
    return p.busy;
  }
  // Trước khi lưu hạt giống: chờ ảnh đang tải, ảnh lỗi thì thử lại một lần.
  async function settle() {
    await Promise.all(mine().map(function (p) { return p.busy || (p.path ? null : upload(p)); }));
    var bad = items.filter(function (p) { return !p.path; });
    if (bad.length) throw new Error('Chưa lưu được ' + bad.length + ' ảnh. Kiểm tra mạng rồi bấm lại, hoặc bỏ ảnh đó khỏi danh sách.');
  }
  function remove(paths) {
    paths = (paths || []).filter(Boolean);
    if (paths.length) store().remove(paths).then(null, function () { /* ảnh thừa không ảnh hưởng gì */ });
  }
  async function removeAll() {
    items = [];
    for (;;) {
      var r = await store().list(me(), { limit: 100 }); if (r.error) throw r.error;
      if (!r.data || !r.data.length) return;
      var d = await store().remove(r.data.map(function (f) { return me() + '/' + f.name; })); if (d.error) throw d.error;
      if (r.data.length < 100) return;
    }
  }
  function byId(id) { return mine().filter(function (p) { return p.id === id; })[0]; }
  function used(paths) { items = mine().filter(function (p) { return paths.indexOf(p.path) < 0; }); }
  // Từ vừa chụp đã có sẵn trong vườn: gắn ảnh vào từ đó, trừ khi từ đã có ảnh.
  async function giveToOld(drops) {
    var list = drops.filter(function (d) { return d.reason === 'old' && d.item.photo && byId(d.item.photo); });
    for (var i = 0; i < list.length; i++) {
      var p = byId(list[i].item.photo), w = list[i].other;
      try {
        if (p.busy) await p.busy;
        if (!p.path) continue;
        var r = await A.db().from('words').update({ photo_path: p.path }).eq('word', w).is('photo_path', null).select('id'); if (r.error) throw r.error;
        if (!r.data || !r.data.length) remove([p.path]);
        used([p.path]); A.prepChanged();
        window.TWUi.toast(r.data && r.data.length ? 'Đã gắn ảnh vào từ ' + w + ' có sẵn' : 'Từ ' + w + ' đã có ảnh rồi');
      } catch (e) { A.say('prep-msg', 'Chưa gắn được ảnh vào từ ' + w + ': ' + A.err(e)); }
    }
  }

  // ---------- Hiện ảnh (kho riêng nên phải xin link tạm) ----------
  var urls = {}, queue = {}, timer = null;
  function img(path, alt) {
    var u = urls[path] && Date.now() - urls[path].at < 3000000 ? urls[path].u : '';
    if (!u && path) { queue[path] = 1; if (!timer) timer = setTimeout(sign, 0); }
    return '<img data-ph-img="' + esc(path || '') + '" alt="' + esc(alt) + '"' + (u ? ' src="' + esc(u) + '"' : '') + '>';
  }
  async function sign() {
    var list = Object.keys(queue); queue = {}; timer = null;
    try {
      var r = await store().createSignedUrls(list, 3600);
      (r.data || []).forEach(function (o) { if (o.signedUrl) urls[o.path] = { u: o.signedUrl, at: Date.now() }; });
    } catch (e) { /* mất mạng: để ô trống, mở lại màn sẽ thử lại */ }
    document.querySelectorAll('img[data-ph-img]:not([src])').forEach(function (el) { var x = urls[el.getAttribute('data-ph-img')]; if (x) el.src = x.u; });
  }
  function thumb(p) { return '<span class="ph-th">' + (p.url ? '<img src="' + p.url + '" alt="">' : img(p.path, '')) + '</span>'; }
  function big(path, alt) { return '<div class="ph-big">' + img(path, 'Ảnh của bạn: ' + alt) + '</div>'; }

  // ---------- Chọn ảnh ----------
  // Trên điện thoại, ô chọn tệp tự hỏi "Chụp ảnh" hay "Thư viện ảnh".
  var kind = 'text', cur = null, turn = 0;
  function choose(k) { kind = k; $('ph-file').value = ''; $('ph-file').click(); }
  $('ph-file').onchange = async function () {
    var f = this.files && this.files[0]; if (!f) return;
    var my = ++turn, k = kind;
    A.show('photo-view'); A.say('ph-msg', '');
    head(k === 'text' ? 'Đang đọc chữ' : 'Đây là cái gì?', '');
    $('ph-body').innerHTML = '<p class="muted">Đang mở ảnh…</p>';
    try {
      var s = await shrink(f, k === 'text' ? 1800 : 800); if (my !== turn) return;
      if (k === 'text') await read(s, my); else name(s);
    } catch (e) { if (my === turn) fail(e); }
  };
  function head(t, sub) { $('ph-title').textContent = t; $('ph-sub').textContent = sub; }
  function fail(e) {
    head('Chưa đọc được', '');
    $('ph-body').innerHTML = '<button type="button" class="btn" data-photo="' + kind + '">' + ic('camera') + 'Chọn ảnh khác</button>';
    A.say('ph-msg', A.err(e));
  }

  // ---------- Ảnh có chữ ----------
  var worker = null;
  function simd() { // máy cũ không có SIMD thì dùng bản chậm hơn
    try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; }
  }
  function lib() {
    return window.Tesseract ? Promise.resolve() : new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = DIR + 'tesseract.min.js'; s.onload = ok;
      s.onerror = function () { s.remove(); no(new Error('Chưa tải được bộ đọc chữ. Kiểm tra mạng rồi thử lại.')); };
      document.head.appendChild(s);
    });
  }
  function engine() {
    if (worker) return worker;
    var base = new URL(DIR, document.baseURI).href;
    worker = lib().then(function () {
      return window.Tesseract.createWorker(['deu', 'vie', 'eng'], 1, {
        workerPath: base + 'worker.min.js', workerBlobURL: false, langPath: base.replace(/\/$/, ''),
        corePath: base + (simd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
        errorHandler: function () {},
        logger: function (m) { if (m.status === 'recognizing text' && $('ph-prog')) $('ph-prog').style.width = Math.round(m.progress * 100) + '%'; }
      });
    });
    worker.catch(function () { worker = null; });
    return worker;
  }
  async function read(s, my) {
    var first = !worker;
    head('Đang đọc chữ', 'Ảnh được đọc ngay trên máy của bạn');
    $('ph-body').innerHTML = '<div class="ph-shot"><img src="' + s.url + '" alt="Ảnh vừa chọn"></div><div class="prog"><b id="ph-prog" style="width:4%"></b></div>' +
      '<p class="muted small">' + (first ? 'Lần đầu cần tải bộ đọc chữ khoảng 10 MB, chờ một chút nhé.' : 'Chờ vài giây nhé.') + '</p>';
    var w;
    try { w = await engine(); } catch (e) { throw e instanceof Error ? e : new Error('Chưa tải được bộ đọc chữ. Kiểm tra mạng rồi thử lại.'); }
    if (my !== turn) return;
    var r = await w.recognize(s.blob, {}, { blocks: true, text: false }); if (my !== turn || !open()) return;
    var ls = C.lines(r.data.blocks, s.w, s.h);
    if (!ls.length) throw new Error('Không thấy chữ nào đọc được. Hãy chụp gần hơn, thẳng và đủ sáng. Chữ viết tay thường khó đọc.');
    cur = { s: s, lines: ls, on: {}, join: C.isVi(ls), fix: {} };
    paintText();
  }
  function paintText() {
    var g = C.groups(cur.lines, cur.on, cur.join), y = window.scrollY;
    head('Chọn từ bạn muốn học', 'Chạm trên ảnh hoặc bên dưới');
    function b(cls, i, j, x, html, style) { var k = i + '.' + j; return '<button type="button" class="' + cls + (cur.on[k] ? ' on' : '') + '" data-w="' + k + '" aria-pressed="' + !!cur.on[k] + '"' + (style || '') + '>' + html + '</button>'; }
    $('ph-body').innerHTML = '<div class="ph-shot"><img src="' + cur.s.url + '" alt="Ảnh vừa chọn">' + cur.lines.map(function (l, i) {
      return l.map(function (x, j) { return b('ph-box', i, j, x, '<span class="sr-only">' + esc(x.t) + '</span>', ' tabindex="-1" style="left:' + x.box[0] + '%;top:' + x.box[1] + '%;width:' + x.box[2] + '%;height:' + x.box[3] + '%"'); }).join('');
    }).join('') + '</div><div class="card ph-words">' + cur.lines.map(function (l, i) { return '<p>' + l.map(function (x, j) { return b('ph-w', i, j, x, esc(x.t)); }).join('') + '</p>'; }).join('') + '</div>' +
      '<label class="ph-join"><input type="checkbox" id="ph-join"' + (cur.join ? ' checked' : '') + '> <span>Ghép các chữ liền nhau thành một từ<small class="muted">Dùng cho tiếng Việt, ví dụ "cái bàn"</small></span></label>' +
      (g.length ? '<h2 class="h-sec">Đã chọn ' + g.length + ' từ</h2><p class="muted small" style="margin:0 4px 8px">Máy đọc sai chữ nào thì sửa ngay ở đây.</p>' + g.map(function (x) { return '<input type="text" class="ph-fix" data-key="' + x.key + '" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Sửa từ ' + esc(x.text) + '" value="' + esc(cur.fix[x.key] == null ? x.text : cur.fix[x.key]) + '">'; }).join('') : '') +
      '<div class="ph-foot"><button type="button" class="btn" data-ph="add"' + (g.length ? '' : ' disabled') + '>' + (g.length ? 'Thêm ' + g.length + ' từ' : 'Chưa chọn từ nào') + '</button></div>';
    window.scrollTo(0, y);
  }
  function addText() {
    var l = Array.prototype.map.call(document.querySelectorAll('.ph-fix'), function (i) { return i.value.trim(); }).filter(Boolean), n = A.prepWords().length;
    A.setLines(l); drop(); A.showPrep();
    n = A.prepWords().length - n;
    window.TWUi.toast(n ? 'Đã thêm ' + n + ' từ' : 'Các từ này đã có trong danh sách');
  }
  function drop() { if (cur && cur.s) URL.revokeObjectURL(cur.s.url); cur = null; turn += 1; }

  // ---------- Ảnh đồ vật ----------
  function name(s) {
    var n = mine().length;
    cur = { s: s };
    head('Đây là cái gì?', n ? 'Đã chụp ' + n + ' đồ vật' : 'Mỗi ảnh một đồ vật');
    $('ph-body').innerHTML = '<div class="ph-shot thing"><img src="' + s.url + '" alt="Ảnh vừa chọn"></div><form id="ph-form"><label for="ph-name"><b>Viết tên bằng tiếng Việt</b></label>' +
      '<input type="text" id="ph-name" data-no-umlaut maxlength="60" autocomplete="off" placeholder="Ví dụ: cái bàn">' +
      '<div class="ph-foot"><button type="submit" class="btn">Lưu và xong</button><button type="button" class="btn sec" data-ph="next">' + ic('camera') + 'Lưu và chụp tiếp</button></div></form>';
    window.scrollTo(0, 0);
    $('ph-name').focus();
  }
  function saveThing() {
    var v = $('ph-name').value.trim().replace(/\s+/g, ' ');
    if (!v) { A.say('ph-msg', 'Hãy viết tên đồ vật trước.'); $('ph-name').focus(); return false; }
    if (mine().some(function (p) { return C.norm(p.name) === C.norm(v); })) { A.say('ph-msg', '"' + v + '" đã có ảnh trong danh sách. Hãy ghi rõ hơn, ví dụ "' + v + ' nhỏ".'); return false; }
    var p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: v, blob: cur.s.blob, url: cur.s.url };
    items.push(p); upload(p); cur = null; turn += 1; A.say('ph-msg', '');
    A.showPrep(); window.scrollTo(0, 0);
    window.TWUi.toast('Đã thêm ' + v);
    return true;
  }

  // ---------- Sự kiện ----------
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-photo],[data-ph],[data-w],[data-ph-del],[data-ph-retry]'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-photo')) return choose(b.getAttribute('data-photo'));
    if (b.hasAttribute('data-w')) { if (!cur || !cur.lines) return; var k = b.getAttribute('data-w'); if (cur.on[k]) delete cur.on[k]; else cur.on[k] = 1; return paintText(); }
    if (b.hasAttribute('data-ph-retry')) { upload(mine()[+b.getAttribute('data-ph-retry')]); return A.prepChanged(); }
    if (b.hasAttribute('data-ph-del')) { var p = mine().splice(+b.getAttribute('data-ph-del'), 1)[0]; if (p) remove([p.path]); return A.prepChanged(); }
    if (b.getAttribute('data-ph') === 'add') addText();
    else if (saveThing()) choose('thing'); // phải mở máy ảnh ngay trong cú chạm, nên ảnh trước tải lên ở phía sau
  });
  $('ph-body').addEventListener('submit', function (e) { e.preventDefault(); saveThing(); });
  $('ph-body').addEventListener('change', function (e) { if (e.target.id === 'ph-join') { cur.join = e.target.checked; cur.fix = {}; paintText(); } });
  $('ph-body').addEventListener('input', function (e) { if (e.target.id === 'ph-name') A.say('ph-msg', ''); var k = e.target.getAttribute('data-key'); if (k && cur) cur.fix[k] = e.target.value; });
  $('ph-back').onclick = function () { drop(); A.say('ph-msg', ''); A.showPrep(); };

  window.TWPhoto = {
    items: mine, draft: draft, restore: restore, settle: settle, used: used, remove: remove, removeAll: removeAll, giveToOld: giveToOld, thumb: thumb, big: big,
    match: function (words) { return C.match(mine(), words); },
    of: function (w) { var p = w.photo && byId(w.photo); return p ? thumb(p) : ''; },
    pathOf: function (w) { var p = w.photo && byId(w.photo); return p && p.path || null; }
  };
})();
