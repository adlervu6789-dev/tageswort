// Luyện đọc: màn chọn (Luyện đề thi / Luyện đọc tự do), làm bài 5 dạng câu, kết quả, chọn từ → danh sách Chuẩn bị.
// Đề do AI bên ngoài soạn (copy prompt → dán kết quả), app chỉ tách và chấm. Bài đã làm lưu trên thiết bị này.
(function () {
  'use strict';
  var L = window.TWLesen;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s); }
  var LIB_KEY = 'tw_lesen_lib', DRAFT_KEY = 'tw_lesen_draft';

  // ---------- Lưu trên thiết bị ----------
  function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  var st = readJSON(DRAFT_KEY, {});
  st = Object.assign({ mode: 'exam', org: 'goethe', level: 'B1', teil: 'T1', topic: '', ftext: '', ftopic: '', flen: 'vua', diff: 'tb', fcount: 6, fkind: 'mix', result: '' }, st);
  function saveDraft() { writeJSON(DRAFT_KEY, st); }
  // Bài đọc lưu trong bảng reading_sets (theo tài khoản, mở được trên mọi thiết bị).
  // Danh sách chỉ tải phần tóm tắt; nội dung đề (data) tải khi mở bài.
  function db() { return A().db(); }
  var list = [], listErr = '';
  async function loadList() {
    var r = await db().from('reading_sets').select('id, title, mode, meta, best, tries, last, created_at').order('created_at', { ascending: false }).limit(200);
    if (r.error) throw r.error;
    list = r.data || [];
  }
  // Bài cũ lưu trên máy (bản trước) → chuyển lên tài khoản 1 lần, rồi xoá bản trên máy.
  async function migrateLocal() {
    var old = readJSON(LIB_KEY, []);
    if (!old.length) return 0;
    var have = await db().from('reading_sets').select('client_id').not('client_id', 'is', null).limit(1000);
    if (have.error) return 0;
    var seen = {}; (have.data || []).forEach(function (x) { seen[x.client_id] = 1; });
    var rows = old.filter(function (x) { return x && x.data && !seen[x.id]; }).map(function (x) {
      return { client_id: x.id, title: String(x.data.title || '').slice(0, 200), mode: x.meta && x.meta.mode === 'free' ? 'free' : 'exam',
        meta: x.meta || {}, data: x.data, best: x.best, tries: x.tries || 0, last: x.last || null, created_at: x.at };
    });
    if (rows.length) { var ins = await db().from('reading_sets').insert(rows); if (ins.error) return 0; }
    try { localStorage.removeItem(LIB_KEY); } catch (e) {}
    return rows.length;
  }

  // ---------- Màn chọn ----------
  // raw: kết quả AI dán ở mục Bài tập thêm, đưa thẳng vào ô dán của Luyện đọc.
  // mode: 'exam' (mở từ Asgard) hoặc 'free' (mở từ Alfheim); bỏ trống thì giữ lựa chọn lần trước.
  var REALM = { free: 5, exam: 9 };
  async function open(raw, mode) {
    if (!mode && !window.TWOpen.is(REALM[st.mode])) mode = st.mode === 'exam' ? 'free' : 'exam';
    if (!window.TWOpen.guard(REALM[mode || st.mode])) return;
    if (mode && mode !== st.mode) { st.mode = mode; saveDraft(); }
    if (typeof raw === 'string') { st.result = raw; saveDraft(); }
    A().show('lesen-view');
    paint();
    if (typeof raw === 'string') { A().say('ls-msg', 'Đã nhận bài đọc. Kiểm tra lựa chọn ở trên rồi bấm "Tách đề và bắt đầu".', true); $('ls-parse').scrollIntoView({ block: 'center' }); }
    $('ls-lib-h').hidden = false;
    $('ls-lib').innerHTML = '<p class="muted small" style="margin:0 6px">Đang tải bài đã làm…</p>';
    try {
      var moved = await migrateLocal();
      await loadList();
      listErr = '';
      if (moved) window.TWUi.toast('Đã chuyển ' + moved + ' bài đọc trên máy này lên tài khoản');
    } catch (e) { listErr = A().err(e); }
    renderLib();
  }
  function curLevel() { return L.level(st.org, st.level); }
  function paint() {
    document.querySelectorAll('[data-ls-mode]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ls-mode') === st.mode); b.hidden = !window.TWOpen.is(REALM[b.getAttribute('data-ls-mode')]); });
    $('ls-exam').hidden = st.mode !== 'exam';
    $('ls-free').hidden = st.mode !== 'free';
    document.querySelectorAll('[data-ls-org]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ls-org') === st.org); });
    document.querySelectorAll('[data-ls-level]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ls-level') === st.level); });
    document.querySelectorAll('[data-ls-len]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ls-len') === st.flen); });
    var lv = curLevel();
    if (st.teil !== 'ALL' && !lv.teile.some(function (t) { return t.k === st.teil; })) st.teil = lv.teile[0].k;
    $('ls-exam-name').textContent = lv.exam + ' · Lesen ' + lv.min + ' phút';
    $('ls-note').hidden = !(lv.note || lv.unsure);
    $('ls-note').textContent = (lv.note || '') + (lv.unsure ? (lv.note ? ' ' : '') + 'Dạng đề trình độ này app soạn theo mô tả chung, chưa đối chiếu được đề mẫu gốc.' : '');
    var sumN = 0, sumM = 0;
    $('ls-teile').innerHTML = lv.teile.map(function (t) {
      sumN += t.n; sumM += t.min;
      var ty = L.TYPES[t.typ];
      return '<button type="button" class="ls-teil' + (st.teil === t.k ? ' on' : '') + '" data-ls-teil="' + t.k + '">' +
        '<span class="ls-radio"></span><span class="ls-tt"><b>' + esc(t.name) + ' <span class="tag ' + ty.tag + '">' + ty.vi + '</span></b>' +
        '<small>' + esc(t.vi) + '</small><small class="muted">' + t.n + ' câu · ~' + t.min + ' phút</small></span></button>';
    }).join('') +
      '<button type="button" class="ls-teil all' + (st.teil === 'ALL' ? ' on' : '') + '" data-ls-teil="ALL"><span class="ls-radio"></span><span class="ls-tt"><b>Cả bài đọc (' + lv.teile.length + ' phần)</b>' +
      '<small>Thi thử trọn phần Lesen · ' + sumN + ' câu · ~' + sumM + ' phút</small><small class="muted">Câu trả lời của AI rất dài: nếu AI dừng giữa chừng, hãy bảo AI "weiter" rồi dán cả 2 phần.</small></span></button>';
    $('ls-tune').innerHTML = chips('diff', L.DIFFS, st.diff, 'Độ khó') + (st.mode === 'free' ? chips('fcount', L.COUNTS.reduce(function (o, n) { o[n] = n + ' câu'; return o; }, {}), st.fcount, 'Số câu') + chips('fkind', L.FREE_KINDS, st.fkind, 'Dạng câu') : '<p class="muted small" style="margin:8px 0 0">Dạng câu và số câu giữ đúng như đề thi thật.</p>');
    $('ls-topic').value = st.topic;
    $('ls-ftext').value = st.ftext;
    $('ls-ftopic').value = st.ftopic;
    $('ls-result').value = st.result;
    $('ls-free-gen').hidden = !!st.ftext.trim();
    $('ls-ftext-n').textContent = st.ftext.trim() ? st.ftext.trim().split(/\s+/).length + ' từ' : '';
    $('ls-prompt').textContent = prompt();
  }
  function chips(k, map, on, lab) {
    return '<div class="small muted gr-kl">' + lab + '</div><div class="gr-kinds" role="group" aria-label="' + lab + '">' + Object.keys(map).map(function (x) {
      var y = String(on) === x; return '<button type="button" data-ls-set="' + k + ':' + x + '" aria-pressed="' + y + '" class="' + (y ? 'on' : '') + '">' + map[x] + '</button>';
    }).join('') + '</div>';
  }
  function prompt() {
    return st.mode === 'exam' ? L.promptExam(st.org, st.level, st.teil, st.topic, { diff: st.diff }) : L.promptFree(window.TWLevel.get(), st.ftext, st.ftopic, st.flen, { diff: st.diff, count: st.fcount, kind: st.fkind });
  }
  window.TWLevel.on(function () { if (st.mode === 'free') $('ls-prompt').textContent = prompt(); });
  function meta() {
    var o = L.ORGS[st.org], lv = curLevel();
    if (st.mode === 'free') return { mode: 'free', level: window.TWLevel.get(), label: 'Luyện đọc tự do · ' + window.TWLevel.get(), min: 0 };
    var t = st.teil === 'ALL' ? null : lv.teile.filter(function (x) { return x.k === st.teil; })[0];
    var min = t ? t.min : lv.teile.reduce(function (a, x) { return a + x.min; }, 0);
    return { mode: 'exam', org: st.org, level: st.level, teil: st.teil, min: min,
      label: o.name + ' ' + st.level + ' · ' + (t ? t.name : 'Cả bài đọc') };
  }

  $('lesen-view').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ls-mode],[data-ls-org],[data-ls-level],[data-ls-len],[data-ls-teil],[data-ls-set]');
    if (!b) return;
    if (b.classList.contains('soon')) return window.TWUi.toast('Đề thi ' + b.textContent + ' sắp mở');
    if (b.hasAttribute('data-ls-set')) { var kv = b.getAttribute('data-ls-set').split(':'); st[kv[0]] = kv[0] === 'fcount' ? +kv[1] : kv[1]; }
    if (b.hasAttribute('data-ls-mode')) st.mode = b.getAttribute('data-ls-mode');
    if (b.hasAttribute('data-ls-org')) st.org = b.getAttribute('data-ls-org');
    if (b.hasAttribute('data-ls-level')) st.level = b.getAttribute('data-ls-level');
    if (b.hasAttribute('data-ls-len')) st.flen = b.getAttribute('data-ls-len');
    if (b.hasAttribute('data-ls-teil')) st.teil = b.getAttribute('data-ls-teil');
    saveDraft(); paint();
  });
  [['ls-topic', 'topic'], ['ls-ftext', 'ftext'], ['ls-ftopic', 'ftopic'], ['ls-result', 'result']].forEach(function (p) {
    $(p[0]).addEventListener('input', function () {
      st[p[1]] = this.value; saveDraft();
      if (p[1] !== 'result') {
        $('ls-prompt').textContent = prompt();
        $('ls-free-gen').hidden = !!st.ftext.trim();
        $('ls-ftext-n').textContent = st.ftext.trim() ? st.ftext.trim().split(/\s+/).length + ' từ' : '';
      }
    });
  });
  $('ls-back').onclick = function () { A().home(); };
  $('ls-copy').onclick = async function () {
    if (st.mode === 'free' && st.ftext.trim().length > 12000) return A().say('ls-msg', 'Bài đọc dài quá (tối đa khoảng 12.000 ký tự). Hãy chia thành nhiều bài.');
    var ok = await A().copyText(prompt());
    A().say('ls-msg', ok ? 'Đã copy prompt (' + meta().label + '). Mở AI (Gemini, ChatGPT, Claude…), dán vào, rồi bấm nút Copy ở góc khung code của AI.' : 'Không copy được. Mở "Xem nội dung prompt" và copy tay.', ok);
  };
  $('ls-parse').onclick = async function () {
    var text = $('ls-result').value;
    if (!text.trim()) return A().say('ls-msg', 'Chưa dán câu trả lời của AI.');
    var data = L.parse(text);
    var nq = count(data);
    if (!nq) return A().say('ls-msg', 'Không tách được câu hỏi nào. ' + (data.problems[0] || '') + ' Hãy bấm nút Copy ở góc khung code của AI rồi dán lại.');
    var M = meta();
    if (!data.title) data.title = M.label;
    var btn = this; btn.disabled = true;
    try {
      var r = await db().from('reading_sets').insert({ title: String(data.title).slice(0, 200), mode: M.mode, meta: M, data: data })
        .select('id, title, mode, meta, best, tries, last, created_at, data').single();
      if (r.error) throw r.error;
      list.unshift(r.data);
      st.result = ''; saveDraft(); $('ls-result').value = '';
      A().say('ls-msg', '');
      show(r.data, M.mode === 'exam' ? 'exam' : 'practice');
    } catch (e) {
      A().say('ls-msg', 'Chưa lưu được bài lên tài khoản: ' + A().err(e) + '. Kết quả AI vẫn còn trong ô, bấm lại khi có mạng.');
    } finally { btn.disabled = false; }
  };
  function count(d) { return d.sections.reduce(function (a, s) { return a + s.questions.length; }, 0); }

  // Thư viện bài đã làm (theo tài khoản)
  function renderLib() {
    $('ls-lib-h').hidden = !list.length && !listErr;
    if (listErr) { $('ls-lib').innerHTML = '<div class="msg err" style="display:block">Chưa tải được bài đã làm: ' + esc(listErr) + '</div>'; return; }
    var going = runs();
    $('ls-lib').innerHTML = list.map(function (x) {
      var d = new Date(x.created_at), m = x.meta || {};
      return '<div class="ls-li"><button type="button" class="ls-li-open" data-ls-open="' + x.id + '"><span class="li-t"><b>' + esc(x.title) + '</b>' +
        '<small>' + esc(m.label || '') + (x.tries ? ' · đã làm ' + x.tries + ' lần' : '') + ' · ' + d.getDate() + '/' + (d.getMonth() + 1) +
        (going[x.id] ? ' · <b>đang làm dở ' + going[x.id].n + '/' + going[x.id].t + '</b>' : '') + (x.best != null ? ' · cao nhất <b>' + x.best + '%</b>' : going[x.id] ? '' : ' · chưa làm') + '</small></span></button>' +
        '<button type="button" class="qw-del" data-ls-del="' + x.id + '" aria-label="Xoá bài"><svg class="ic"><use href="#i-trash-2"/></svg><span>Xoá</span></button></div>';
    }).join('');
  }
  $('ls-lib').addEventListener('click', function (e) {
    var o = e.target.closest('[data-ls-open]');
    if (o) return start(o.getAttribute('data-ls-open'), 'practice');
    var d = e.target.closest('[data-ls-del]');
    if (!d) return;
    if (!d.classList.contains('armed')) { document.querySelectorAll('#ls-lib .armed').forEach(function (x) { x.classList.remove('armed'); }); d.classList.add('armed'); return; }
    var id = d.getAttribute('data-ls-del');
    d.disabled = true;
    db().from('reading_sets').delete().eq('id', id).then(function (r) {
      if (r.error) { d.disabled = false; return window.TWUi.toast('Chưa xoá được: ' + A().err(r.error)); }
      dropRun(id); list = list.filter(function (x) { return x.id !== id; });
      renderLib();
    });
  });

  // ---------- Làm bài ----------
  // Câu trả lời đang làm dở, giữ trên máy theo tài khoản: { id bài: { m, a, n, s, at } }, tối đa 12 bài.
  var spent = 0;
  function runKey() { return 'tw_lesen_run_' + A().session().user.id; }
  function runs() { return readJSON(runKey(), {}); }
  function keepRun() {
    var o = runs(), n = Object.keys(answers).filter(function (k) { return answers[k] !== ''; }).length;
    if (done || !n) delete o[cur.id];
    else o[cur.id] = { m: mode, a: answers, n: n, t: count(cur.data), s: Math.round((Date.now() - t0) / 1000), at: Date.now() };
    Object.keys(o).sort(function (a, b) { return o[b].at - o[a].at; }).slice(12).forEach(function (k) { delete o[k]; });
    writeJSON(runKey(), o);
  }
  function dropRun(id) { var o = runs(); delete o[id]; writeJSON(runKey(), o); }
  // Mở lại bài dở: hiện lại từng câu đã trả lời.
  function restore() {
    Object.keys(answers).forEach(function (nr) {
      var card = document.querySelector('.ls-q[data-q="' + cssEsc(nr) + '"]'); if (!card) return;
      var inp = card.querySelector('[data-lw]'); if (inp) inp.value = answers[nr];
      if (mode === 'practice') return reveal(nr);
      card.classList.add('answered');
      card.querySelectorAll('.ls-op').forEach(function (b) { b.classList.toggle('on', String(b.getAttribute('data-a')).toLowerCase() === String(answers[nr]).toLowerCase()); });
    });
  }
  var cur = null, mode = 'practice', answers = {}, done = false, picked = {}, timer = null, t0 = 0;

  async function start(id, m) {
    var r = await db().from('reading_sets').select('id, title, mode, meta, best, tries, last, created_at, data').eq('id', id).maybeSingle();
    if (r.error || !r.data) return window.TWUi.toast('Chưa mở được bài: ' + (r.error ? A().err(r.error) : 'không tìm thấy'));
    show(r.data, m);
  }
  function show(item, m) {
    cur = item; cur.meta = cur.meta || {}; done = false; picked = {};
    var r = runs()[item.id]; mode = r ? r.m : m; answers = r ? r.a : {}; spent = r ? r.s : 0;
    A().show('lesen-do-view');
    render();
    if (r) { restore(); window.TWUi.toast('Đã mở lại bài đang làm dở: ' + r.n + '/' + r.t + ' câu'); }
  }
  function setMode(m) {
    mode = m; answers = {}; done = false; spent = 0; dropRun(cur.id);
    render();
  }
  function render() {
    var d = cur.data, M = cur.meta;
    $('ld-title').textContent = d.title;
    $('ld-sub').textContent = M.label + ' · ' + count(d) + ' câu';
    document.querySelectorAll('[data-ld-mode]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-ld-mode') === mode); });
    var skipped = 0;
    $('ld-body').innerHTML = d.sections.map(function (s, si) {
      var none = L.hasNone(s);
      return '<div class="ls-sec" data-sec="' + si + '">' +
        (s.name || d.sections.length > 1 ? '<div class="sec-h">' + esc(s.name || 'Phần ' + (si + 1)) + '</div>' : '') +
        (s.task ? '<p class="ls-task">' + esc(s.task) + '</p>' : '') +
        s.texts.map(function (t) { return textHtml(t, si); }).join('') +
        (s.options.length ? '<div class="card ls-pool"><div class="ls-pool-h">Danh sách để ghép</div>' + s.options.map(function (o) {
          return '<div class="ls-pool-i"><b>' + esc(o.id) + '</b><span>' + esc(o.text) + '</span></div>'; }).join('') + '</div>' : '') +
        s.questions.map(function (q) { if (q.problems.length || !q.verified) skipped++; return qHtml(q, none); }).join('') +
        '</div>';
    }).join('');
    $('ld-skip').hidden = !skipped;
    $('ld-skip').textContent = skipped ? skipped + ' câu có ⚠ không tính điểm: AI trả thiếu đáp án hoặc trích câu bằng chứng không có trong bài. Bạn vẫn làm thử được.' : '';
    $('ld-result').hidden = true;
    $('ld-submit').hidden = mode !== 'exam';
    $('ld-finish').hidden = mode !== 'practice';
    paintBasket();
    startTimer();
    window.scrollTo(0, 0);
  }

  // Bài đọc: tách câu (để tô câu bằng chứng) và tách từ (để chạm chọn từ lạ).
  var WORD_RE = /([A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)*)/g;
  function wordsHtml(s) {
    return String(s).split(WORD_RE).map(function (part, i) {
      if (i % 2 === 0) return esc(part);
      return '<span class="ls-w' + (picked[part.toLowerCase()] ? ' sel' : '') + '" data-w="' + esc(part) + '">' + esc(part) + '</span>';
    }).join('');
  }
  function textHtml(t, si) {
    var paras = String(t.body).split(/\n\s*\n/);
    return '<div class="card ls-text" data-sec="' + si + '">' +
      (t.id && t.id !== '0' && t.id !== '1' || t.title ? '<div class="ls-text-h">' + (t.id && t.id !== '0' ? '<span class="ls-id">' + esc(t.id) + '</span>' : '') + (t.title ? '<b>' + esc(t.title) + '</b>' : '') + '</div>' : '') +
      paras.map(function (p) {
        return '<p>' + p.split('\n').map(function (line) {
          return L.sentences(line).map(function (s) { return '<span class="ls-s" data-n="' + esc(L.norm(s)) + '">' + wordsHtml(s) + '</span>'; }).join(' ');
        }).join('<br>') + '</p>';
      }).join('') + '</div>';
  }
  function letter(id) { return String(id).length === 1 ? String(id).toLowerCase() : id; }
  function qHtml(q, none) {
    var ty = L.TYPES[q.typ], warn = q.problems.length || !q.verified;
    var h = '<div class="card ls-q' + (warn ? ' warn' : '') + '" data-q="' + esc(q.nr) + '">' +
      '<div class="ls-q-h"><span>Câu ' + esc(q.nr) + '</span><span class="tag ' + ty.tag + '">' + ty.vi + '</span>' +
      (warn ? '<span class="tag gold" title="Không tính điểm">⚠ không tính điểm</span>' : '') + '</div>' +
      (q.q ? '<div class="ls-q-t">' + esc(q.q) + '</div>' : '');
    if (q.typ === 'LW') {
      h += '<div class="ls-lw"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-lw="' + esc(q.nr) + '" placeholder="Gõ từ còn thiếu"><button type="button" class="btn sm soft" data-lw-ok="' + esc(q.nr) + '">' + (mode === 'exam' ? 'Lưu' : 'Kiểm tra') + '</button></div>';
    } else if (q.typ === 'ZU') {
      var opts = q.options.concat(none ? [{ id: 'x', text: 'không có' }] : []);
      var long = opts.length > 4 || opts.some(function (o) { return o.text.length > 40; });
      h += '<div class="ls-zu' + (long ? ' compact' : '') + '">' + opts.map(function (o) {
        return '<button type="button" class="ls-op zu" data-a="' + esc(o.id) + '"><b>' + esc(letter(o.id)) + '</b>' + (long && o.id !== 'x' ? '' : '<span>' + esc(o.text) + '</span>') + '</button>';
      }).join('') + '</div>';
    } else {
      h += '<div class="ls-ops">' + q.options.map(function (o) {
        return '<button type="button" class="ls-op" data-a="' + esc(o.id) + '">' + (q.typ === 'MC' ? '<b>' + o.id.toLowerCase() + '</b>' : '') + '<span>' + esc(o.text) + '</span></button>';
      }).join('') + '</div>';
    }
    return h + '<div class="ls-fb" hidden></div></div>';
  }
  function findQ(nr) {
    var r = null;
    cur.data.sections.forEach(function (s, si) { s.questions.forEach(function (q) { if (q.nr === nr) r = { q: q, si: si }; }); });
    return r;
  }
  function optText(q, id) {
    if (id === 'x') return 'không có';
    var o = q.options.filter(function (x) { return String(x.id).toLowerCase() === String(id).toLowerCase(); })[0];
    return o ? (q.typ === 'MC' || q.typ === 'ZU' ? letter(o.id) + ' · ' : '') + o.text : id;
  }
  // Hiện đúng/sai + đáp án + giải thích cho 1 câu.
  function reveal(nr) {
    var f = findQ(nr); if (!f) return;
    var q = f.q, card = document.querySelector('.ls-q[data-q="' + cssEsc(nr) + '"]');
    if (!card) return;
    var given = answers[nr], ok = L.isRight(q, given);
    card.classList.add('shown', ok ? 'right' : 'wrong');
    card.querySelectorAll('.ls-op').forEach(function (b) {
      var a = b.getAttribute('data-a');
      b.disabled = true;
      if (String(a).toLowerCase() === String(q.answer).toLowerCase()) b.classList.add('ok');
      else if (given != null && String(a).toLowerCase() === String(given).toLowerCase()) b.classList.add('bad');
    });
    var inp = card.querySelector('[data-lw]');
    if (inp) { inp.disabled = true; inp.classList.add(ok ? 'ok' : 'bad'); card.querySelector('[data-lw-ok]').hidden = true; }
    var fb = card.querySelector('.ls-fb');
    fb.hidden = false;
    fb.innerHTML = '<div class="ls-fb-r">' + (given == null || given === '' ? '○ Chưa trả lời' : ok ? '✓ Đúng' : '✗ Sai') +
      (ok ? '' : ' · Đáp án: <b>' + esc(q.typ === 'LW' ? q.answer : optText(q, q.answer)) + '</b>') + '</div>' +
      (q.explain ? '<div>' + esc(q.explain) + '</div>' : '') +
      (q.evidence ? '<button type="button" class="link ls-ev" data-ev="' + esc(nr) + '">Xem câu bằng chứng trong bài ›</button>' : '') +
      (!q.verified ? '<div class="muted small">⚠ Câu bằng chứng AI trích không có trong bài, nên câu này không tính điểm.</div>' : '');
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  // Tô câu bằng chứng trong bài (câu khớp nhiều từ nhất).
  function showEvidence(nr) {
    var f = findQ(nr); if (!f || !f.q.evidence) return;
    document.querySelectorAll('.ls-s.ev').forEach(function (x) { x.classList.remove('ev'); });
    var toks = L.norm(f.q.evidence).split(' ').filter(function (w) { return w.length > 2; });
    if (!toks.length) return;
    var best = null, bestScore = 0;
    document.querySelectorAll('.ls-text[data-sec="' + f.si + '"] .ls-s').forEach(function (el) {
      var n = ' ' + el.getAttribute('data-n') + ' ';
      var hit = toks.filter(function (w) { return n.indexOf(' ' + w + ' ') >= 0; }).length / toks.length;
      if (hit > bestScore) { bestScore = hit; best = el; }
    });
    if (!best || bestScore < 0.4) return window.TWUi.toast('Không tìm thấy câu này trong bài');
    best.classList.add('ev');
    var nx = best.nextElementSibling;
    if (bestScore < 0.9 && nx && nx.classList.contains('ls-s')) {
      var n2 = ' ' + nx.getAttribute('data-n') + ' ';
      if (toks.some(function (w) { return n2.indexOf(' ' + w + ' ') >= 0; })) nx.classList.add('ev');
    }
    best.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function answer(nr, val) {
    if (done) return;
    answers[nr] = val; keepRun();
    var card = document.querySelector('.ls-q[data-q="' + cssEsc(nr) + '"]');
    if (mode === 'practice') { reveal(nr); if (allAnswered()) finish(); return; }
    card.classList.add('answered');
    card.querySelectorAll('.ls-op').forEach(function (b) { b.classList.toggle('on', String(b.getAttribute('data-a')).toLowerCase() === String(val).toLowerCase()); });
  }
  function allAnswered() {
    return cur.data.sections.every(function (s) { return s.questions.every(function (q) { return answers[q.nr] != null && answers[q.nr] !== ''; }); });
  }

  $('ld-body').addEventListener('click', function (e) {
    var w = e.target.closest('.ls-w');
    if (w) {
      var k = w.getAttribute('data-w'), key = k.toLowerCase();
      if (picked[key]) delete picked[key]; else picked[key] = k;
      document.querySelectorAll('.ls-w').forEach(function (x) { if (x.getAttribute('data-w').toLowerCase() === key) x.classList.toggle('sel', !!picked[key]); });
      paintBasket();
      return;
    }
    var ev = e.target.closest('[data-ev]');
    if (ev) return showEvidence(ev.getAttribute('data-ev'));
    var op = e.target.closest('.ls-op');
    if (op && !op.disabled) return answer(op.closest('.ls-q').getAttribute('data-q'), op.getAttribute('data-a'));
    var ok = e.target.closest('[data-lw-ok]');
    if (ok) {
      var nr = ok.getAttribute('data-lw-ok'), inp = document.querySelector('[data-lw="' + cssEsc(nr) + '"]');
      if (!inp.value.trim()) return inp.focus();
      answer(nr, inp.value.trim());
      inp.blur();
      if (mode === 'exam') window.TWUi.toast('Đã lưu câu ' + nr);
    }
  });
  // Bấm "Kiểm tra" không làm ô gõ mất focus trước (tránh hàng phím ä ö ü ß ẩn đi làm trang nhảy giữa lúc bấm).
  ['pointerdown', 'mousedown'].forEach(function (ev) {
    $('ld-body').addEventListener(ev, function (e) { if (e.target.closest('[data-lw-ok]')) e.preventDefault(); });
  });
  $('ld-body').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.hasAttribute('data-lw')) { e.preventDefault(); var b = document.querySelector('[data-lw-ok="' + cssEsc(e.target.getAttribute('data-lw')) + '"]'); if (b) b.click(); }
  });
  $('ld-body').addEventListener('input', function (e) {
    if (mode === 'exam' && e.target.hasAttribute('data-lw')) { answers[e.target.getAttribute('data-lw')] = e.target.value.trim(); keepRun(); }
  });
  document.querySelectorAll('[data-ld-mode]').forEach(function (b) {
    b.onclick = function () {
      var m = b.getAttribute('data-ld-mode');
      if (m === mode) return;
      if (Object.keys(answers).length && !done && !confirm('Đổi chế độ sẽ xoá các câu đã chọn. Tiếp tục?')) return;
      setMode(m);
    };
  });
  $('ld-submit').onclick = function () {
    var left = cur.data.sections.reduce(function (a, s) { return a + s.questions.filter(function (q) { return answers[q.nr] == null || answers[q.nr] === ''; }).length; }, 0);
    if (left && !confirm('Còn ' + left + ' câu chưa trả lời. Nộp bài luôn?')) return;
    finish();
  };
  $('ld-finish').onclick = function () { finish(); };

  function finish() {
    if (done) return;
    done = true; dropRun(cur.id);
    stopTimer();
    cur.data.sections.forEach(function (s) { s.questions.forEach(function (q) { reveal(q.nr); }); });
    var sc = L.score(cur.data, answers);
    var secs = Math.round((Date.now() - t0) / 1000);
    // Lưu điểm lên tài khoản.
    cur.tries = (cur.tries || 0) + 1;
    if (sc.total && (cur.best == null || sc.pct > cur.best)) cur.best = sc.pct;
    // Hồ sơ năng lực chỉ tính lần làm đầu tiên nên giữ lại điểm của lần đó.
    var before = cur.last, at = new Date().toISOString();
    cur.last = { pct: sc.pct, right: sc.right, total: sc.total, secs: secs, at: at, mode: mode,
      first: before ? before.first || { right: before.right, total: before.total, at: before.at } : { right: sc.right, total: sc.total, at: at } };
    db().from('reading_sets').update({ tries: cur.tries, best: cur.best, last: cur.last, updated_at: new Date().toISOString() }).eq('id', cur.id)
      .then(function (r) { if (r.error) window.TWUi.toast('Chưa lưu được điểm: ' + A().err(r.error)); });
    list.forEach(function (x) { if (x.id === cur.id) { x.tries = cur.tries; x.best = cur.best; x.last = cur.last; } });
    var rows = Object.keys(sc.byType).map(function (k) {
      var t = sc.byType[k], p = Math.round(t.right / t.total * 100);
      return '<div class="ls-ty"><span>' + L.TYPES[k].vi + '</span><span class="mono">' + t.right + '/' + t.total + '</span></div>' +
        '<div class="ls-bar"><i style="width:' + p + '%;background:' + (p >= 60 ? 'var(--ok)' : 'var(--warn)') + '"></i></div>';
    }).join('');
    var words = cur.data.words || [];
    $('ld-result').innerHTML =
      '<div class="ls-score"><div><b>' + sc.right + '/' + sc.total + '</b><span>câu đúng</span></div>' +
      '<div><b class="' + (sc.pct >= 60 ? 'ok' : 'bad') + '">' + sc.pct + '%</b><span>' + (sc.pct >= 60 ? 'đạt (≥ 60%)' : 'chưa đạt 60%') + '</span></div>' +
      '<div><b>' + fmt(secs) + '</b><span>' + (mode === 'exam' ? 'thi thử' : 'luyện') + (cur.meta.min ? ' · chuẩn ' + cur.meta.min + ' phút' : '') + '</span></div></div>' +
      rows +
      (sc.skipped ? '<p class="muted small">' + sc.skipped + ' câu ⚠ không tính điểm.</p>' : '') +
      (words.length ? '<div class="ls-words-h">Từ vựng quan trọng trong bài</div><div class="ls-words">' + words.map(function (w, i) {
        return '<label class="ls-wd"><input type="checkbox" data-wd="' + i + '"><span><b>' + esc(w.word) + '</b><small>' + esc(w.meaning) + '</small></span></label>';
      }).join('') + '</div>' : '') +
      '<p class="muted small">Chạm vào từ lạ trong bài để chọn, rồi bấm thanh đen phía dưới để đưa vào danh sách Chuẩn bị từ.</p>' +
      '<button type="button" class="btn soft" id="ld-again">Làm lại bài này</button>';
    $('ld-result').hidden = false;
    $('ld-submit').hidden = true; $('ld-finish').hidden = true;
    $('ld-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('ld-result').addEventListener('change', function (e) {
    var i = e.target.getAttribute('data-wd');
    if (i == null) return;
    var w = cur.data.words[+i].word;
    if (e.target.checked) picked['@' + w.toLowerCase()] = w; else delete picked['@' + w.toLowerCase()];
    paintBasket();
  });
  $('ld-result').addEventListener('click', function (e) { if (e.target.id === 'ld-again') setMode(mode); });

  // ---------- Giỏ từ → danh sách Chuẩn bị ----------
  function paintBasket() {
    var ks = Object.keys(picked), n = ks.length;
    $('ld-basket').hidden = !n;
    $('ld-basket-t').textContent = n ? n + ' từ: ' + ks.map(function (k) { return picked[k]; }).slice(0, 4).join(', ') + (n > 4 ? '…' : '') : '';
  }
  $('ld-basket-go').onclick = function () {
    var ks = Object.keys(picked), added = 0, had = 0, fail = 0;
    ks.forEach(function (k) {
      var r = A().addToPrep(picked[k]);
      if (r.status === 'added') added++; else if (r.status === 'fail') fail++; else had++;
    });
    if (fail) return window.TWUi.toast('Trình duyệt chặn lưu tạm, chưa thêm được');
    picked = {};
    document.querySelectorAll('.ls-w.sel').forEach(function (x) { x.classList.remove('sel'); });
    document.querySelectorAll('[data-wd]').forEach(function (x) { x.checked = false; });
    paintBasket();
    window.TWUi.toast('Đã thêm ' + added + ' từ vào danh sách Chuẩn bị' + (had ? ' (' + had + ' từ đã có sẵn)' : ''));
  };
  $('ld-basket-clear').onclick = function () {
    picked = {};
    document.querySelectorAll('.ls-w.sel').forEach(function (x) { x.classList.remove('sel'); });
    document.querySelectorAll('[data-wd]').forEach(function (x) { x.checked = false; });
    paintBasket();
  };

  // ---------- Đồng hồ (Thi thử) ----------
  function fmt(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function startTimer() {
    stopTimer();
    t0 = Date.now() - spent * 1000;
    var pill = $('ld-clock');
    pill.hidden = mode !== 'exam';
    if (mode !== 'exam') return;
    var lim = (cur.meta.min || 0) * 60;
    function tick() {
      var s = Math.round((Date.now() - t0) / 1000);
      pill.textContent = fmt(s) + (lim ? ' / ' + cur.meta.min + '′' : '');
      pill.classList.toggle('over', !!lim && s > lim);
    }
    tick();
    timer = setInterval(tick, 1000);
  }
  function stopTimer() { if (timer) clearInterval(timer); timer = null; }
  $('ld-back').onclick = function () { stopTimer(); open(); };

  window.TWLesenUi = { open: open, leave: stopTimer };
})();
