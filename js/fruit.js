// Midgard: Kết trái (luyện phản xạ 3 giây nhớ + 3 giây chọn) và Hái quả (kiểm tra quả xanh, hái quả chín).
(function () {
  'use strict';
  var C = window.TWGardenCore, A = window.TWApp, S = window.TWSrs, T = window.TWGarden;
  var $ = function (id) { return document.getElementById(id); };
  var THINK = 3000, PICK = 3000, ROUND = 10;
  function esc(s) { return A.esc(s); }
  function ic(n) { return window.TWIcon(n); }
  function base(w) { return String(w || '').split(',')[0].trim(); }
  function sec(ms) { return (ms / 1000).toFixed(3).replace('.', ',') + ' giây'; }
  function shown(id) { return !$(id + '-view').classList.contains('hidden'); }
  function wait(id) { $(id + '-body').innerHTML = '<p class="muted">' + (T.error() ? esc(T.error()) : 'Đang mở vườn…') + '</p>' + (T.error() ? '<button type="button" class="btn" data-mg="retry">Thử lại</button>' : ''); }
  function row(t, icon, side) {
    return '<div class="li" style="cursor:default">' + T.plant(icon) + '<span class="li-t"><b lang="de">' + esc(t.word) + '</b><small>' + esc(t.meaning) + '</small>' +
      '<small class="mg-left">' + C.leftText(t.g, S.localDate(0)) + '</small></span>' + (side || '') + '</div>';
  }

  // ---------- Kết trái ----------
  function openKet() { stop(); A.show('ket-view'); paintKet(); return T.refresh(); }
  function paintKet() {
    if (!T.isReady()) return wait('ket');
    var hoa = T.trees().filter(function (t) { return t.g.stage === C.FLOWER; }).sort(function (a, b) { return a.g.left + a.g.rx - b.g.left - b.g.rx; });
    $('ket-body').innerHTML = '<button type="button" class="card mg-mix" data-fr="ready"><span class="tile hc-o">' + ic('zap') + '</span><span><b>Phản xạ nhanh</b><small>3 giây để nhớ, 3 giây để chọn</small></span>' + window.TWIcon('chevron-right', 'chev') + '</button>' +
      '<button type="button" class="card mg-mix soon" data-soon aria-disabled="true"><span class="tile hc-b">' + ic('message-circle') + '</span><span><b>Tình huống thật</b><small>Trong hoàn cảnh này, bạn nói câu nào?</small></span><span class="tag">Sắp mở</span></button>' +
      '<h2 class="h-sec">Hoa chờ kết trái</h2>' + (hoa.length ? '<div class="list">' + hoa.slice(0, 30).map(function (t) { return row(t, 'flower'); }).join('') + '</div>'
        : '<div class="card mg-empty">' + T.plant('flower') + '<p>Chưa có hoa nào. Bạn vẫn luyện phản xạ được với mọi từ đã gieo, kết quả được tính trước cho lúc ra hoa.</p><button type="button" class="btn sec" data-mg="opencare">Chăm cây</button></div>');
  }

  // ---------- Phản xạ nhanh ----------
  var R = null;
  function stop() { if (R) { clearTimeout(R.timer); R = null; } }
  function ready() {
    stop(); A.show('reflex-view'); $('reflex-sub').textContent = ''; A.say('reflex-msg', '');
    var few = T.isReady() && !round(1).length;
    $('reflex-body').innerHTML = '<div class="fr-mid">' + T.plant('flower') + '<h1 class="lt">Sẵn sàng chưa?</h1><p>' + (few ? 'Cần ít nhất 4 từ khác nghĩa trong vườn để có đáp án mà chọn. Hãy gieo thêm hạt.'
      : 'Từ hiện ra, bạn có 3 giây để nhớ nghĩa. Khi 4 đáp án hiện ra, hãy bấm thật nhanh: app đo từng mili giây.') + '</p></div>' +
      (few ? '<button type="button" class="btn" data-mg="sow">Gieo hạt</button>' : '<button type="button" class="btn" data-fr="go">' + ic('zap') + 'Bắt đầu</button>');
  }
  function round(n) {
    var trees = T.trees();
    return C.reflexRound(trees, n).map(function (t) { return { t: t, wrong: C.wrongMeanings(t, trees) }; }).filter(function (q) { return q.wrong; });
  }
  async function go() {
    var b = document.querySelector('[data-fr="go"]'); if (b) b.disabled = true;
    try { if (!T.isReady()) await T.load(); } catch (e) { if (b) b.disabled = false; return A.say('reflex-msg', A.err(e)); }
    var q = round(ROUND);
    if (!q.length) return ready();
    R = { q: q, i: 0, log: [], ups: [], saves: [], lost: 0, timer: 0 };
    ask();
  }
  function bar(ms) { return '<div class="fr-bar"><i style="animation-duration:' + ms + 'ms"></i></div>'; }
  function ask() {
    var me = R, q = R.q[R.i];
    R.phase = 'think';
    $('reflex-sub').textContent = 'Từ ' + (R.i + 1) + '/' + R.q.length;
    $('reflex-body').innerHTML = bar(THINK) + '<div class="card fr-q"><small id="fr-tip">Nhớ nghĩa…</small><div class="big" lang="de">' + esc(base(q.t.word)) + '</div></div><div id="fr-opts" class="opts" aria-live="polite"></div>';
    window.scrollTo(0, 0);
    R.timer = setTimeout(function () {
      if (R !== me) return;
      if (!shown('reflex')) return stop(); // đã sang màn khác
      q.opts = S.shuffle([q.t.meaning].concat(q.wrong));
      $('fr-tip').textContent = 'Chọn nghĩa đúng';
      document.querySelector('#reflex-body .fr-bar').outerHTML = bar(PICK);
      $('fr-opts').innerHTML = q.opts.map(function (o, i) { return '<button type="button" class="opt" data-pick="' + i + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>'; }).join('');
      // Đồng hồ chạy từ lúc đáp án thật sự hiện trên màn hình.
      requestAnimationFrame(function () { if (R === me) { me.t0 = performance.now(); me.phase = 'pick'; } });
      R.timer = setTimeout(function () { if (R !== me || me.phase !== 'pick') return; if (!shown('reflex')) return stop(); answer(-1); }, PICK + 40);
    }, THINK);
  }
  function answer(i, at) {
    var me = R, q = R.q[R.i], ms = Math.round((at || performance.now()) - R.t0);
    if (i >= 0 && ms > PICK) i = -1;
    clearTimeout(R.timer); R.phase = 'done';
    var ok = i >= 0 && q.opts[i] === q.t.meaning;
    ms = i < 0 ? null : Math.max(0, ms);
    R.log.push({ t: q.t, ok: ok, ms: ms });
    var pause = document.querySelector('#reflex-body .fr-bar i'); if (pause) pause.style.animationPlayState = 'paused';
    document.querySelectorAll('#fr-opts .opt').forEach(function (b, k) {
      b.disabled = true;
      if (q.opts[k] === q.t.meaning) b.classList.add('right'); else if (k === i) b.classList.add('wrong');
    });
    $('fr-tip').textContent = ok ? sec(ms) : i < 0 ? 'Hết giờ' : 'Chưa đúng';
    $('fr-tip').className = ok ? 'ok' : 'bad';
    // Ghi lần lượt từng câu để thứ tự trong database đúng như lúc chơi.
    var before = me.saves[me.saves.length - 1] || Promise.resolve();
    me.saves.push(before.then(function () { return A.db().from('reflex_answers').insert({ word_id: q.t.id, correct: ok, ms: ms }); }).then(function (r) {
      if (r.error) throw r.error;
      var g = T.reflexed(q.t.id, ok);
      if (g && g.up) me.ups.push(q.t);
    }).catch(function () { me.lost += 1; }));
    R.timer = setTimeout(function () {
      if (R !== me) return;
      if (!shown('reflex')) return stop();
      R.i += 1;
      if (R.i < R.q.length) ask(); else end();
    }, ok ? 650 : 1500);
  }
  async function end() {
    var me = R; me.phase = 'end';
    $('reflex-body').innerHTML = '<p class="muted">Đang lưu kết quả…</p>';
    await Promise.all(me.saves);
    if (R !== me) return;
    var ok = me.log.filter(function (l) { return l.ok; }), avg = ok.length ? ok.reduce(function (a, l) { return a + l.ms; }, 0) / ok.length : 0;
    var by = {}, list = [];
    me.log.forEach(function (l) { var x = by[l.t.id]; if (!x) list.push(x = by[l.t.id] = { t: l.t, n: 0, ok: 0, best: null }); x.n += 1; if (l.ok) { x.ok += 1; x.best = x.best == null ? l.ms : Math.min(x.best, l.ms); } });
    $('reflex-sub').textContent = '';
    $('reflex-body').innerHTML = '<div class="fr-mid">' + T.plant(me.ups.length ? 'green' : 'flower') + '<h1 class="lt">' + (me.ups.length ? me.ups.length + ' hoa vừa kết trái!' : ok.length === me.log.length ? 'Đúng hết!' : 'Xong một lượt') + '</h1><p>Bạn đúng ' + ok.length + ' trên ' + me.log.length + ' câu.' + (avg ? ' Phản xạ trung bình ' + sec(avg) + '.' : '') + '</p>' +
      (me.lost ? '<p class="bad">' + me.lost + ' câu chưa lưu được vì mất kết nối nên không được tính.</p>' : '') + '</div><div class="list">' +
      list.map(function (x) { return row(x.t, C.STAGES[x.t.g.stage].icon, '<span class="fr-side"><span class="tag ' + (x.ok === x.n ? 'green' : 'red') + '">đúng ' + x.ok + '/' + x.n + '</span>' + (x.best == null ? '' : '<small>' + sec(x.best) + '</small>') + '</span>'); }).join('') +
      '</div><div class="act2 fr-foot"><button type="button" class="btn sec" data-fr="ket">Xong</button><button type="button" class="btn" data-fr="go">' + ic('zap') + 'Chơi lượt nữa</button></div>';
    window.scrollTo(0, 0);
  }
  // Rời app giữa câu: không tính câu đó, quay lại thì hỏi lại từ đầu câu.
  document.addEventListener('visibilitychange', function () {
    if (!R || (R.phase !== 'think' && R.phase !== 'pick')) return;
    clearTimeout(R.timer);
    if (!document.hidden) return;
    R.phase = 'pause';
    $('reflex-body').innerHTML = '<div class="fr-mid">' + T.plant('flower') + '<h1 class="lt">Đang tạm dừng</h1><p>Câu vừa rồi không bị tính.</p></div><button type="button" class="btn" data-fr="resume">Chơi tiếp</button>';
  });

  // ---------- Hái quả ----------
  var K = null; // quả đang kiểm tra: { t, busy, done, slip }
  function open() { stop(); K = null; A.show('hai-view'); A.say('hai-msg', ''); paintHai(); return T.refresh(); }
  function dots(n) { return '<span class="fr-dots" role="img" aria-label="Chín ' + n + ' trên 5 nấc">' + [0, 1, 2, 3, 4].map(function (i) { return '<i class="' + (i < n ? 'on' : '') + '"></i>'; }).join('') + '</span>'; }
  function paintHai() {
    if (!T.isReady()) return wait('hai');
    var f = T.fruits(), h = '';
    if (f.ripe.length) h += '<h2 class="h-sec">Hái được hôm nay</h2><div class="list">' + f.ripe.map(function (t) { return row(t, 'ripe', '<button type="button" class="btn sm" data-pickf="' + t.id + '">Hái</button>'); }).join('') + '</div>';
    if (f.check.length) h += '<h2 class="h-sec">Kiểm tra hôm nay</h2><div class="card fr-check">' + T.plant('green') + '<p><b>' + f.check.length + ' quả xanh đến ngày</b><small class="muted">Nhớ đúng thì quả chín thêm một nấc.</small></p></div><button type="button" class="btn" data-fr="check">Kiểm tra ' + f.check.length + ' quả</button>';
    if (!f.ripe.length && !f.check.length) h += '<div class="card mg-empty">' + T.plant(f.wait.length ? 'green' : 'flower') + '<p>' + (f.wait.length ? 'Hôm nay chưa có quả nào đến ngày. Quả gần nhất: ' + C.dm(f.wait[0].f.due_date) + '.' : f.basket.length ? 'Mọi quả đều đã ở trong giỏ.' : 'Vườn chưa có quả. Hoa được ôn đủ và phản xạ nhanh thì sẽ kết trái.') + '</p>' + (f.wait.length ? '' : '<button type="button" class="btn sec" data-mg="ket">Tới Kết trái</button>') + '</div>';
    if (f.wait.length) h += '<h2 class="h-sec">Quả đang chín</h2><div class="list">' + f.wait.slice(0, 50).map(function (t) { return row(t, 'green', dots(t.f.step)); }).join('') + '</div>';
    h += '<h2 class="h-sec">Giỏ quả</h2><div class="card fr-check">' + T.plant('basket') + '<p><b>' + f.basket.length + ' quả chín</b><small class="muted">Những từ bạn đã thuộc lòng</small></p></div>';
    if (f.basket.length) h += '<div class="list">' + f.basket.slice(0, 200).map(function (t) { return row(t, 'ripe'); }).join('') + '</div>';
    $('hai-sub').textContent = 'Quả chín là từ đã thuộc lòng';
    $('hai-body').innerHTML = h;
  }
  function check() {
    var list = T.fruits().check;
    if (!list.length) { K = null; paintHai(); window.scrollTo(0, 0); return; }
    K = { t: list[0] };
    $('hai-sub').textContent = 'Còn ' + list.length + ' quả cần kiểm tra';
    $('hai-body').innerHTML = '<div class="card fr-q"><small>Tiếng Đức là gì?</small><div class="big">' + esc(K.t.meaning) + '</div>' + dots(K.t.f.step) + '</div>' +
      '<form id="fr-form"><input id="fr-in" type="text" lang="de" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Câu trả lời" placeholder="' + (/^(der|die|das)\s/i.test(K.t.word) ? 'Gõ cả mạo từ' : 'Gõ từ tiếng Đức') + '"><div id="fr-fb" aria-live="polite"></div>' +
      '<div class="act2 fr-foot"><button type="button" class="btn sec" data-fr="dunno">Không nhớ</button><button type="submit" class="btn">Kiểm tra</button></div></form>';
    window.scrollTo(0, 0);
    $('fr-in').focus();
  }
  function fb(ok, title, text) { $('fr-fb').innerHTML = '<div class="rv-feedback ' + (ok ? 'ok' : 'bad') + '"><b>' + title + '</b><br>' + text + '</div>'; }
  async function judge(dunno) {
    if (!K || K.busy || K.done) return;
    var me = K, v = dunno ? '' : $('fr-in').value.trim();
    if (!dunno && !v) return $('fr-in').focus();
    var r = S.checkTyped(v, base(K.t.word));
    // Sai một chữ cái: cho sửa lại một lần, vì quả chín cần đúng cả chính tả.
    if (r.nearly && !K.slip) { K.slip = true; fb(false, 'Gần đúng', 'Xem lại chính tả rồi thử lần nữa.'); return $('fr-in').focus(); }
    var ok = !dunno && r.ok && !r.nearly;
    K.busy = true;
    var btns = document.querySelectorAll('#fr-form button'); btns.forEach(function (b) { b.disabled = true; });
    var x;
    try { x = await A.db().rpc('garden_ripen', { p_word: K.t.id, p_ok: ok, p_answer: v || null, p_today: S.localDate(0) }); if (x.error) throw x.error; }
    catch (e) {
      if (K !== me || !shown('hai')) return;
      K.busy = false; btns.forEach(function (b) { b.disabled = false; });
      return fb(false, 'Chưa lưu được', esc(A.err(e)));
    }
    T.met(me.t.id, ok); T.setFruit(Array.isArray(x.data) ? x.data[0] : x.data);
    if (K !== me || !shown('hai')) return;
    K.done = true;
    $('fr-in').disabled = true;
    var f = me.t.f;
    fb(ok, ok ? (f.step >= C.STEPS ? 'Quả đã chín!' : 'Quả chín thêm một nấc') : 'Đáp án: <span lang="de">' + esc(base(me.t.word)) + '</span>',
      ok ? (f.step >= C.STEPS ? 'Bạn hái được rồi.' : 'App sẽ hỏi lại ngày ' + C.dm(f.due_date) + '.') : 'Quả vẫn còn đó. Ngày mai bạn thử lại nấc này.');
    document.querySelector('#hai-body .fr-dots').outerHTML = dots(f.step);
    document.querySelector('#fr-form .fr-foot').outerHTML = '<button type="button" class="btn fr-foot" data-fr="next">Tiếp</button>';
    document.querySelector('[data-fr="next"]').focus({ preventScroll: true });
    window.twSpeak(base(me.t.word));
  }
  async function pick(b) {
    var t = T.tree(b.getAttribute('data-pickf')); b.disabled = true;
    try { var r = await A.db().rpc('garden_pick', { p_word: t.id }); if (r.error) throw r.error; T.setFruit(Array.isArray(r.data) ? r.data[0] : r.data); }
    catch (e) { b.disabled = false; return A.say('hai-msg', A.err(e)); }
    window.TWUi.toast(base(t.word) + ' đã vào giỏ quả');
    if (shown('hai') && !K) paintHai();
  }

  var DO = { ready: ready, go: go, ket: openKet, resume: function () { ask(); }, check: check, dunno: function () { judge(true); }, next: check };
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var b = e.target.closest('[data-fr]');
    if (b) return DO[b.getAttribute('data-fr')]();
    b = e.target.closest('[data-pickf]');
    if (b) return pick(b);
  });
  // Bấm đáp án tính từ lúc chạm, không đợi nhấc tay.
  $('reflex-body').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('[data-pick]');
    if (b && R && R.phase === 'pick') answer(+b.getAttribute('data-pick'));
  });
  $('reflex-body').addEventListener('click', function (e) { // bàn phím, trình đọc màn hình
    var b = e.target.closest('[data-pick]');
    if (b && R && R.phase === 'pick') answer(+b.getAttribute('data-pick'));
  });
  document.addEventListener('keydown', function (e) {
    if (R && R.phase === 'pick' && shown('reflex') && '1234'.indexOf(e.key) >= 0 && e.key.length === 1) answer(+e.key - 1);
  });
  $('hai-body').addEventListener('submit', function (e) { e.preventDefault(); judge(false); });
  $('ket-back').onclick = function () { A.home(); };
  $('reflex-back').onclick = openKet;
  $('hai-back').onclick = function () { if (K) { K = null; paintHai(); } else A.home(); };

  window.TWFruit = { open: open, openKet: openKet, stop: stop, paint: function () { if (shown('ket')) paintKet(); if (shown('hai') && !K) paintHai(); } };
})();
