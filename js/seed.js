// Màn Kho Tageswort: chọn từ có sẵn theo bậc rồi bỏ vào túi hạt giống. Từ chỉ vào Kho từ khi người học tự đặt câu (js/learn.js).
// Quản trị viên có thêm ô nạp file từ; máy chủ tự kiểm quyền (bảng seed_words, migration 0041).
(function () {
  'use strict';
  var C = window.TWSeedCore, A = window.TWApp, P = window.TWPrompts, KEY = 'tw_seed_level', COLS = 'id, word, word_type, article, plural, verb_forms, prep_kasus, ipa, level, meaning, meanings, example, example_vi, topic';
  var OPEN = ['A1', 'A2', 'B1'];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return A.esc(s); }, ic = function (n) { return window.TWIcon(n); };
  var byLevel = {}, mine = [], picked = {}, level = 'A1', topic = '', type = '', shown = 60, run = 0, busy = false, ready = null, mode = 'xem';
  try { var l0 = localStorage.getItem(KEY); if (OPEN.indexOf(l0) >= 0) level = l0; } catch (e) { /* không đọc được bộ nhớ máy: dùng A1 */ }

  async function pages(make) { // Supabase trả tối đa 1000 dòng/lần
    for (var out = [], at = 0; ; at += 1000) {
      var r = await make().range(at, at + 999); if (r.error) throw r.error;
      out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) return out;
    }
  }
  function ids() { return Object.keys(picked); }
  function list() { return C.filter(byLevel[level] || [], { q: $('sd-q').value, topic: topic, type: type, fresh: $('sd-fresh').checked }); }

  // Đánh dấu từ đã có trong Kho từ hoặc túi hạt giống (so như màn Chuẩn bị: der See khác die See).
  async function loadMine() { mine = await pages(function () { return A.db().from('words').select('id, word, status').order('id'); }); }
  function mark() {
    if (A.isOwner()) { // chủ app: đánh dấu từ đã có gợi ý thay cho từ đã lấy
      Object.keys(byLevel).forEach(function (l) { byLevel[l].forEach(function (s) { s.has = (s.suggests || []).length ? 'hint' : ''; }); });
      return;
    }
    var by = {};
    mine.forEach(function (w) { var k = P.wordKey(w.word); (by[k] = by[k] || []).push(w); });
    Object.keys(byLevel).forEach(function (l) {
      byLevel[l].forEach(function (s) {
        var hit = (by[P.wordKey(s.show)] || []).filter(function (w) { return P.sameWord(w.word, s.show); });
        s.has = hit.some(function (w) { return w.status !== 'moi'; }) ? 'garden' : hit.length ? 'bag' : '';
        if (s.has) delete picked[s.id];
      });
    });
  }
  async function loadLevel(l) {
    if (byLevel[l]) return;
    var got = await pages(function () { return A.db().from('seed_words').select(COLS + (A.isOwner() ? ', suggests' : '')).eq('level', l).order('id'); });
    got.forEach(function (s) { s.show = C.show(s); });
    byLevel[l] = got.sort(function (a, b) { return a.word.replace(/^sich /, '').localeCompare(b.word.replace(/^sich /, ''), 'de'); });
  }

  // Chủ app mở để quản lý: 'xem' danh sách, 'tu' nạp file từ, 'goi-y' nạp file gợi ý, 'them' thêm một từ.
  function setMode(m) {
    mode = m;
    $('sd-modes').querySelectorAll('button').forEach(function (b) { var on = b.getAttribute('data-sd-mode') === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    document.querySelectorAll('[data-sd-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-sd-pane') !== m; });
    $('sd-body').hidden = m !== 'xem';
    if (m === 'them') setForm({ level: level, word_type: 'Nomen' }, {}); else closeForm();
  }
  async function open(m) {
    A.show('seed-view');
    byLevel = {}; picked = {}; topic = ''; type = ''; shown = 60; ready = null;
    $('sd-q').value = ''; $('sd-done').hidden = $('sd-form').hidden = true; $('sd-admin').hidden = !A.isOwner(); A.say('sd-g-msg', ''); A.say('sd-msg', '');
    $('sd-fresh').checked = false; $('sd-fresh-t').textContent = A.isOwner() ? 'Chỉ từ chưa có gợi ý' : 'Chỉ hiện từ mới';
    if (A.isOwner()) setMode(typeof m === 'string' ? m : 'xem'); else $('sd-body').hidden = false;
    return load(true);
  }
  async function load(again) {
    var my = ++run; ready = null; paint();
    try {
      await Promise.all([again && !A.isOwner() ? loadMine() : null, loadLevel(level)]);
      if (my !== run) return;
      mark(); ready = true;
    } catch (e) { if (my !== run) return; ready = false; A.say('sd-msg', A.err(e)); }
    paint();
  }

  function paint() {
    $('sd-levels').innerHTML = OPEN.map(function (l) { return '<button type="button" data-sd-level="' + l + '" class="' + (l === level ? 'on' : '') + '" aria-pressed="' + (l === level) + '">' + l + '</button>'; }).join('');
    var all = byLevel[level] || [], topics = all.map(function (s) { return s.topic; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).sort(function (a, b) { return a === 'Khác' ? 1 : b === 'Khác' ? -1 : a.localeCompare(b, 'vi'); });
    $('sd-tools').hidden = !ready || !all.length;
    $('sd-count').textContent = ready && all.length ? all.length + ' từ ' + level : '';
    // Nút chỉ hiện khi bậc này có từ người học đã lấy, và nói rõ sẽ ẩn bao nhiêu từ nào.
    var bag = all.filter(function (s) { return s.has === 'bag'; }).length, gard = all.filter(function (s) { return s.has === 'garden'; }).length, hinted = all.filter(function (s) { return s.has === 'hint'; }).length;
    $('sd-fresh-row').hidden = !bag && !gard && !hinted;
    $('sd-fresh-n').textContent = hinted ? 'Ẩn ' + hinted + ' từ đã có gợi ý' : 'Ẩn ' + [bag ? bag + ' từ trong túi' : '', gard ? gard + ' từ trong vườn' : ''].filter(Boolean).join(', ');
    $('sd-topics').hidden = topics.length < 2;
    $('sd-topics').innerHTML = [''].concat(topics).map(function (t) { return '<button type="button" class="chip' + (t === topic ? ' on' : '') + '" data-sd-topic="' + esc(t) + '" aria-pressed="' + (t === topic) + '">' + esc(t || 'Mọi chủ đề') + '</button>'; }).join('');
    var types = ['Nomen', 'Verb', 'Adjektiv', 'Adverb', 'Präposition', 'Konjunktion', 'Andere'].filter(function (t) { return all.some(function (s) { return s.word_type === t; }); });
    $('sd-types').hidden = types.length < 2;
    $('sd-types').innerHTML = [''].concat(types).map(function (t) { return '<button type="button" class="chip' + (t === type ? ' on' : '') + '" data-sd-type="' + t + '" aria-pressed="' + (t === type) + '">' + (t || 'Mọi loại từ') + '</button>'; }).join('');
    paintList();
  }
  function paintList() {
    var box = $('sd-list'), all = byLevel[level] || [];
    paintBar();
    if (ready === null) { box.innerHTML = '<p class="muted">Đang mở kho…</p>'; return; }
    if (!ready) { box.innerHTML = '<button type="button" class="btn sec" data-sd="retry">Thử lại</button>'; return; }
    var l = list(), ed = A.isOwner();
    if (!l.length) {
      box.innerHTML = '<div class="card mg-empty">' + window.TWGarden.plant('seed') + '<p>' + (!all.length ? 'Kho ' + level + ' đang được chuẩn bị. Bạn thử bậc khác hoặc quay lại sau nhé.' : 'Không có từ nào khớp trong bậc ' + level + '. Bạn thử bậc khác nhé.') + '</p></div>';
      return;
    }
    box.innerHTML = '<div class="list sd-list">' + l.slice(0, shown).map(function (s) {
      var on = !!picked[s.id];
      return '<button type="button" class="li" ' + (ed ? 'data-sd-edit="' + s.id + '"' : s.has ? 'disabled' : 'data-sd-pick="' + s.id + '" aria-pressed="' + on + '"') + '><i class="sd-ck">' + ic(ed ? 'pencil' : 'check') + '</i><span class="li-t"><b lang="de">' + esc(s.show.replace('|', '')) + ' ' + window.TWUi.tag(s.word_type) + '</b><small class="sd-m">' + esc(s.meaning) + '</small><small lang="de">' + esc(s.example) + '</small></span>' +
        (s.has === 'hint' ? '<span class="tag green">' + s.suggests.length + ' gợi ý</span>' : s.has ? '<span class="tag' + (s.has === 'garden' ? ' green">Trong vườn' : '">Trong túi') + '</span>' : '') + '</button>';
    }).join('') + '</div>' + (l.length > shown ? '<button type="button" class="btn sec" data-sd="more">Xem thêm ' + Math.min(60, l.length - shown) + ' từ</button>' : '');
  }
  function paintBar() {
    var n = ids().length;
    $('sd-bar').hidden = !n;
    $('sd-add').disabled = busy;
    $('sd-add').innerHTML = ic('plus') + 'Thêm ' + n + ' hạt vào túi';
  }
  function find(id) { for (var l in byLevel) { var s = byLevel[l].filter(function (x) { return String(x.id) === String(id); })[0]; if (s) return s; } return null; }

  // Chọn giúp 5 từ bất kỳ trong phần đang lọc.
  function random() {
    var l = window.TWSrs.shuffle(list().filter(function (s) { return !s.has && !picked[s.id]; })).slice(0, 5);
    if (!l.length) return window.TWUi.toast('Không còn từ mới nào trong phần này');
    l.forEach(function (s) { picked[s.id] = 1; });
    paintList();
    window.TWUi.toast('Đã chọn: ' + l.map(function (s) { return s.word; }).join(', '));
  }

  async function add() {
    if (busy || !ids().length) return;
    busy = true; paintBar(); A.say('sd-msg', '');
    try {
      await loadMine(); // có thể vừa thêm từ ở máy khác
      var want = ids().map(find).filter(Boolean); mark();
      var rows = P.dedupe(want.filter(function (s) { return !s.has; }).map(C.toRow), [], function (r) { return r.word; }).keep;
      if (rows.length) { var ins = await A.db().from('words').insert(rows); if (ins.error) throw ins.error; }
      picked = {};
      await loadMine(); mark();
      var bag = mine.filter(function (w) { return w.status === 'moi'; }).length;
      $('sd-done-t').textContent = (rows.length ? 'Đã thêm ' + rows.length + ' hạt. ' : 'Các từ này bạn đã có rồi. ') + 'Túi hạt giống đang có ' + bag + ' từ.';
      $('sd-sow').hidden = !bag; $('sd-done').hidden = false;
      window.TWGarden.setQueue(bag); A.recheck();
      window.TWUi.haptic('ok'); window.scrollTo(0, 0);
    } catch (e) { A.say('sd-msg', A.err(e)); window.scrollTo(0, 0); }
    busy = false; paint();
  }

  // ---------- Quản trị viên: nạp file từ ----------
  var file = null;
  // Trùng = giống từ, loại từ và mạo từ. Mặc định chỉ thêm từ mới, từ đã có trong kho giữ nguyên.
  var key = C.seedKey;
  function toLoad() { return $('sd-over').checked ? file.words : file.words.filter(function (w) { return !file.have[key(w)]; }); }
  function paintLoad() {
    if (!file) return;
    var n = toLoad().length, fresh = file.words.filter(function (w) { return !file.have[key(w)]; }), old = file.words.length - fresh.length;
    var per = C.LEVELS.map(function (l) { var k = fresh.filter(function (w) { return w.level === l; }).length; return k ? l + ': ' + k : ''; }).filter(Boolean).join(', ');
    A.say('sd-ad-msg', fresh.length + ' từ mới' + (per ? ' (' + per + ')' : '') + '.' + (old ? ' ' + old + ' từ đã có trong kho, ' + ($('sd-over').checked ? 'sẽ sửa theo file.' : 'giữ nguyên.') : '') + (file.bad.length ? ' ' + file.bad.length + ' dòng có vấn đề, sẽ không được nạp.' : ''), true);
    $('sd-over-row').hidden = !old;
    $('sd-load').hidden = !n; $('sd-load').textContent = 'Nạp ' + n + ' từ vào kho';
  }
  async function sheetsOf(input) {
    await window.TWExport.lib();
    for (var out = [], i = 0; i < input.files.length; i++) {
      var f = input.files[i], wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
      wb.SheetNames.forEach(function (n) { out.push({ name: (input.files.length > 1 ? f.name + ', ' : '') + n, rows: window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '', blankrows: true }) }); });
    }
    return out;
  }
  function badLines(bad) { return bad.map(function (b) { return b.at + (b.word ? ' (' + b.word + ')' : '') + ': ' + b.why; }); }
  function report(bad) {
    return bad.length ? '<ul class="probs">' + badLines(bad.slice(0, 100)).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (bad.length > 100 ? '<li>… và ' + (bad.length - 100) + ' dòng nữa</li>' : '') + '</ul>' : '';
  }
  async function pickFile(input) {
    file = null; $('sd-load').hidden = $('sd-over-row').hidden = true; $('sd-report').innerHTML = '';
    if (!input.files.length) return;
    A.say('sd-ad-msg', 'Đang đọc file…', true);
    try {
      var got = C.read(await sheetsOf(input)); got.have = {};
      (await pages(function () { return A.db().from('seed_words').select('id, word, word_type, article').order('id'); })).forEach(function (w) { got.have[key(w)] = 1; });
      file = got; $('sd-over').checked = false; paintLoad();
      $('sd-report').innerHTML = report(file.bad);
    } catch (e) { A.say('sd-ad-msg', e && e.message && !e.code ? e.message : A.err(e)); }
  }
  async function loadFile() {
    if (!file || busy) return;
    var over = $('sd-over').checked, rows = toLoad(), at = 0, now = new Date().toISOString(); busy = true; $('sd-load').disabled = true;
    try {
      for (; at < rows.length; at += 200) {
        A.say('sd-ad-msg', 'Đang nạp ' + at + '/' + rows.length + '…', true);
        var r = await A.db().from('seed_words').upsert(rows.slice(at, at + 200).map(function (w) { return Object.assign({ updated_at: now }, w); }), { onConflict: 'word,word_type,article', ignoreDuplicates: !over });
        if (r.error) throw r.error;
      }
      A.say('sd-ad-msg', 'Đã nạp xong ' + rows.length + ' từ.', true);
      file = null; $('sd-file').value = ''; $('sd-load').hidden = $('sd-over-row').hidden = true; byLevel = {}; picked = {};
      await load(true);
    } catch (e) { A.say('sd-ad-msg', 'Mới nạp được ' + at + '/' + rows.length + ' từ. Bấm nạp lại để tiếp tục, không bị trùng. ' + A.err(e)); }
    busy = false; $('sd-load').disabled = false; paintBar();
  }

  // ---------- Quản trị viên: nạp file gợi ý đặt câu (cột suggests, migration 0042) ----------
  var hint = null;
  function hintLoad() { return hint.words.filter(function (w) { return $('sd-h-over').checked || !hint.by[w.key].suggests.length; }); }
  function paintHint() {
    if (!hint) return;
    var l = hintLoad(), old = hint.words.filter(function (w) { return hint.by[w.key].suggests.length; }).length, k = l.reduce(function (a, w) { return a + w.suggests.length; }, 0);
    A.say('sd-h-msg', 'Sẽ nạp ' + k + ' gợi ý cho ' + l.length + ' từ.' + (old ? ' ' + old + ' từ đã có gợi ý, ' + ($('sd-h-over').checked ? 'sẽ thay theo file.' : 'giữ nguyên.') : '') + (hint.bad.length ? ' ' + hint.bad.length + ' chỗ có vấn đề, sẽ không được nạp.' : ''), true);
    $('sd-h-over-row').hidden = !old; $('sd-h-copy').hidden = !hint.bad.length;
    $('sd-h-load').hidden = !l.length; $('sd-h-load').textContent = 'Nạp gợi ý cho ' + l.length + ' từ';
  }
  function hintReset() { hint = null; ['sd-h-load', 'sd-h-over-row', 'sd-h-copy'].forEach(function (x) { $(x).hidden = true; }); $('sd-h-over').checked = false; $('sd-h-report').innerHTML = ''; }
  // Đọc cả dòng để ghi lại nguyên vẹn, chỉ thay cột gợi ý.
  function whole() { return pages(function () { return A.db().from('seed_words').select('word, word_type, article, plural, verb_forms, prep_kasus, ipa, level, meaning, meanings, example, example_vi, topic, source, note, suggests').order('id'); }); }
  async function pickHint(input) {
    hintReset(); if (!input.files.length) return;
    A.say('sd-h-msg', 'Đang đọc file…', true);
    try {
      var sheets = await sheetsOf(input), all = await whole(), got = C.readSuggests(sheets, all);
      got.by = {}; got.left = 0; all.forEach(function (w) { w.suggests = w.suggests || []; got.by[key(w)] = w; if (!w.suggests.length) got.left++; });
      hint = got; paintHint(); $('sd-h-report').innerHTML = report(got.bad);
    } catch (e) { A.say('sd-h-msg', e && e.message && !e.code ? e.message : A.err(e)); }
  }
  async function loadHint() {
    if (!hint || busy) return;
    var rows = hintLoad(), at = 0, now = new Date().toISOString(), left = hint.left - rows.filter(function (w) { return !hint.by[w.key].suggests.length; }).length; busy = true; $('sd-h-load').disabled = true;
    try {
      for (; at < rows.length; at += 200) {
        A.say('sd-h-msg', 'Đang nạp ' + at + '/' + rows.length + '…', true);
        var r = await A.db().from('seed_words').upsert(rows.slice(at, at + 200).map(function (w) { return Object.assign({}, hint.by[w.key], { suggests: w.suggests, updated_at: now }); }), { onConflict: 'word,word_type,article' });
        if (r.error) throw r.error;
      }
      hintReset(); $('sd-h-file').value = '';
      A.say('sd-h-msg', 'Đã nạp xong gợi ý cho ' + rows.length + ' từ. ' + (left ? 'Còn ' + left + ' từ trong kho chưa có gợi ý.' : 'Cả kho đã có gợi ý.'), true);
    } catch (e) { A.say('sd-h-msg', 'Mới nạp được ' + at + '/' + rows.length + ' từ. Bấm nạp lại để tiếp tục, không bị trùng. ' + A.err(e)); }
    busy = false; $('sd-h-load').disabled = false; paintBar();
  }
  $('sd-h-file').addEventListener('change', function () { pickHint(this); });
  $('sd-h-over').addEventListener('change', paintHint);
  $('sd-h-load').onclick = loadHint;
  $('sd-h-copy').onclick = function () { navigator.clipboard.writeText(badLines(hint.bad).join('\n')).then(function () { window.TWUi.toast('Đã copy danh sách lỗi'); }, function () { window.TWUi.toast('Máy không cho copy, bạn chép từ danh sách bên dưới'); }); };

  // Gợi ý của kho cho các từ sắp gieo: { id từ: [{ vi, hints, de }] }. Chỉ lấy khi từ khớp với kho (cùng mạo từ, cùng nghĩa).
  async function suggests(list) {
    var seeds = await near(list, COLS + ', suggests'), out = {};
    list.forEach(function (w) { var v = C.verdict(w, seeds); out[w.id] = v.state === 'ok' && v.hit.suggests || []; });
    return out;
  }

  // ---------- Bấm ----------
  $('seed-view').addEventListener('click', function (e) {
    var b = e.target.closest('button'), v; if (!b) return;
    if ((v = b.getAttribute('data-sd-pick'))) {
      if (busy) return;
      if (picked[v]) delete picked[v]; else picked[v] = 1;
      b.setAttribute('aria-pressed', !!picked[v]); return paintBar();
    }
    if ((v = b.getAttribute('data-sd-edit'))) return edit(v);
    if ((v = b.getAttribute('data-sd-level'))) {
      if (busy || v === level) return;
      level = v; topic = ''; type = ''; shown = 60; A.say('sd-msg', '');
      try { localStorage.setItem(KEY, v); } catch (x) { /* bộ nhớ máy đầy: chỉ mất phần nhớ bậc */ }
      return load(false);
    }
    if ((v = b.getAttribute('data-sd-topic')) !== null) { topic = v; shown = 60; return paint(); }
    if ((v = b.getAttribute('data-sd-type')) !== null) { type = v; shown = 60; return paint(); }
    v = b.getAttribute('data-sd');
    if (v === 'more') { shown += 60; paintList(); }
    if (v === 'retry') { A.say('sd-msg', ''); load(true); }
  });
  $('sd-q').addEventListener('input', function () { shown = 60; paintList(); });
  $('sd-fresh').addEventListener('change', function () { shown = 60; paintList(); });
  $('sd-random').onclick = random;
  $('sd-add').onclick = add;
  $('sd-sow').onclick = function () { window.TWLearn.start(); };
  $('sd-file').addEventListener('change', function () { pickFile(this); });
  $('sd-over').addEventListener('change', paintLoad);
  $('sd-load').onclick = loadFile;
  $('sd-back').onclick = function () { A.home(); };

  // ---------- Quản trị viên thêm, sửa từng từ ----------
  var MAP = { tu: 'word', loai_tu: 'word_type', mao_tu: 'article', so_nhieu: 'plural', dang_dong_tu: 'verb_forms', gioi_tu_cach: 'prep_kasus', ipa: 'ipa', trinh_do: 'level', nghia_vi: 'meaning', nghia_khac: 'meanings', vi_du_de: 'example', vi_du_vi: 'example_vi', chu_de: 'topic', nguon: 'source', ghi_chu: 'note' };
  var LABEL = { tu: 'Từ (không kèm mạo từ)', loai_tu: 'Loại từ', mao_tu: 'Mạo từ', so_nhieu: 'Số nhiều', dang_dong_tu: 'Dạng động từ (ruft an, rief an, hat angerufen)', gioi_tu_cach: 'Giới từ + Kasus', ipa: 'IPA', trinh_do: 'Trình độ', nghia_vi: 'Nghĩa chính', nghia_khac: 'Nghĩa khác (ngăn bằng ;)', vi_du_de: 'Câu ví dụ', vi_du_vi: 'Bản dịch câu ví dụ', chu_de: 'Chủ đề', nguon: 'Nguồn', ghi_chu: 'Ghi chú' };
  var form = null; // { id: từ đang sửa, fb: góp ý đang duyệt }
  function setForm(row, ctx) {
    form = ctx; A.say('sd-f-msg', '');
    $('sd-f-t').textContent = ctx.id ? 'Sửa từ trong kho' : 'Thêm từ vào kho';
    $('sd-f-in').innerHTML = C.COLS.map(function (c) {
      var v = row[MAP[c]], opts = c === 'loai_tu' ? C.TYPES : c === 'trinh_do' ? OPEN : null;
      v = Array.isArray(v) ? v.join('; ') : v || '';
      return '<label for="sf-' + c + '">' + esc(LABEL[c]) + '</label>' + (opts ? '<select id="sf-' + c + '">' + opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>'
        : '<input id="sf-' + c + '" value="' + esc(v) + '"' + (c === 'chu_de' ? ' list="sd-f-topics"' : '') + ' autocomplete="off">');
    }).join('') + '<datalist id="sd-f-topics">' + (byLevel[level] || []).map(function (s) { return s.topic; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).map(function (t) { return '<option value="' + esc(t) + '">'; }).join('') + '</datalist>';
    $('sd-f-sg').innerHTML = (row.suggests || []).length ? '<h4>Gợi ý đặt câu</h4><ul>' + row.suggests.map(function (g) { return '<li>' + esc(g.vi) + '<br><span lang="de">' + esc((g.de || []).join(' | ')) + '</span><br><small class="muted">' + esc((g.hints || []).join('; ')) + '</small></li>'; }).join('') + '</ul>' : '';
    $('sd-form').hidden = false; $('sd-form').scrollIntoView({ block: 'start' });
  }
  function closeForm() { form = null; $('sd-form').hidden = true; }
  function endForm() { closeForm(); if (mode === 'them') setMode('xem'); }
  async function edit(id) {
    A.say('sd-msg', '');
    var r = await A.db().from('seed_words').select('*').eq('id', id).maybeSingle();
    if (r.error || !r.data) return A.say('sd-msg', r.error ? A.err(r.error) : 'Không tìm thấy từ này.');
    setForm(r.data, { id: id });
  }
  async function saveForm() {
    if (busy || !form) return;
    var got = C.read([{ name: 'Từ', rows: [C.COLS, C.COLS.map(function (c) { return $('sf-' + c).value; })] }]);
    if (!got.words.length) return A.say('sd-f-msg', got.bad.length ? 'Chưa lưu được: ' + got.bad[0].why + '.' : 'Chưa có nội dung.');
    var row = Object.assign({ updated_at: new Date().toISOString() }, got.words[0]), t = A.db().from('seed_words'), ctx = form;
    busy = true; $('sd-f-save').disabled = true;
    try {
      var r = await (ctx.id ? t.update(row).eq('id', ctx.id) : t.insert(row)).select('id');
      if (r.error) throw r.error;
      if (!r.data || !r.data.length) throw new Error('Tài khoản này không có quyền sửa kho.');
      if (ctx.fb) { var f = await A.db().from('feedback').update({ status: 'xong' }).eq('id', ctx.fb); if (f.error) window.TWUi.toast('Đã lưu từ, nhưng chưa đánh dấu xong đóng góp'); }
      endForm(); byLevel = {}; level = row.level; topic = type = ''; $('sd-q').value = row.word;
      await load(false); window.TWUi.toast('Đã lưu "' + row.word + '" vào kho'); window.scrollTo(0, 0);
    } catch (e) { A.say('sd-f-msg', e.code === '23505' ? 'Kho đã có từ này với cùng loại từ và mạo từ.' : e.code || !e.message ? A.err(e) : e.message); }
    busy = false; $('sd-f-save').disabled = false; paintBar();
  }
  $('sd-modes').addEventListener('click', function (e) { var b = e.target.closest('[data-sd-mode]'); if (b && !busy) setMode(b.getAttribute('data-sd-mode')); });
  $('sd-f-save').onclick = saveForm;
  $('sd-f-no').onclick = endForm;

  // ---------- Người học đóng góp từ: vào hộp thư Góp ý, quản trị viên duyệt rồi mới có trong kho ----------
  var PAGE = 'kho-tageswort';
  function giveReady() { $('sd-g-send').disabled = busy || !$('sd-g-word').value.trim() || !$('sd-g-mean').value.trim(); }
  async function give() {
    var w = $('sd-g-word').value.trim(), m = $('sd-g-mean').value.trim(); if (busy || !w || !m) return;
    busy = true; giveReady();
    var r = await A.db().from('feedback').insert({ kind: 'khac', page: PAGE, body: w + '\n' + m });
    busy = false;
    if (r.error) A.say('sd-g-msg', A.err(r.error));
    else { $('sd-g-word').value = $('sd-g-mean').value = ''; A.say('sd-g-msg', 'Cảm ơn bạn! Tageswort sẽ kiểm tra rồi thêm vào kho. Bạn xem trạng thái ở Cài đặt, mục Góp ý.', true); }
    giveReady();
  }
  $('sd-g-word').addEventListener('input', giveReady); $('sd-g-mean').addEventListener('input', giveReady);
  $('sd-g-send').onclick = give;
  // Mở kho với ô đóng góp điền sẵn (từ trang chi tiết từ).
  async function contribute(word, meaning) {
    await open();
    $('sd-give').open = true; $('sd-g-word').value = word; $('sd-g-mean').value = meaning; giveReady(); $('sd-give').scrollIntoView({ block: 'center' });
  }
  // Quản trị viên duyệt một đóng góp: mở biểu mẫu điền sẵn.
  async function review(body, fb) {
    var p = String(body).split('\n'), w = p[0].trim(), art = (/^(der|die|das)\s+/i.exec(w) || [])[1] || '';
    await open();
    setForm({ word: w.replace(/^(der|die|das)\s+/i, '').split(',')[0].trim(), article: art.toLowerCase(), word_type: art ? 'Nomen' : 'Verb', level: level, meaning: p.slice(1).join(' ').trim(), source: 'Người học đóng góp' }, { fb: fb });
  }

  // ---------- Đối chiếu từ của người học với kho ----------
  async function near(list, cols) {
    var want = []; list.forEach(function (w) { C.spellings(w.word).forEach(function (x) { if (want.indexOf(x) < 0) want.push(x); }); });
    var seeds = [];
    for (var i = 0; i < want.length; i += 80) {
      var r = await A.db().from('seed_words').select(cols).in('word', want.slice(i, i + 80)); if (r.error) throw r.error;
      seeds = seeds.concat(r.data || []);
    }
    return seeds;
  }
  async function check(list) { var seeds = await near(list, COLS); return list.map(function (w) { return C.verdict(w, seeds); }); }
  function badge(v) {
    if (v.state === 'ok') return '<span class="tag c-blue sd-ok">' + ic('badge-check') + 'Đã xác thực</span>';
    return v.state === 'diff' ? '<span class="sd-diff"><b>Khác Kho Tageswort.</b> ' + esc(v.why.join('. ')) + '. Bạn tra lại từ này nhé.</span>' : '';
  }

  window.TWSeed = { open: open, suggests: suggests, check: check, badge: badge, contribute: contribute, review: review, PAGE: PAGE };
})();
