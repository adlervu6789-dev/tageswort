// Hel – Sổ lỗi: thống kê theo mã lỗi, cờ đỏ, xu hướng tuần, luyện có mục tiêu, và lịch viết lại câu sai.
(function () {
  'use strict';
  var P = window.TWPrompts, A = window.TWApp, K = window.TWErrCore;
  var $ = function (id) { return document.getElementById(id); };
  var LABEL = { ART: 'Mạo từ / giống', KAS: 'Đuôi theo Kasus', PRAEP: 'Giới từ', POS: 'Vị trí động từ',
                KONJ: 'Chia động từ', TRENN: 'Động từ tách / phản thân', WAHL: 'Dùng từ / kết hợp từ',
                RECHT: 'Chính tả', ANDERE: 'Lỗi khác' };
  var rows = [], words = [], stats = {}, current = null;

  function weekStart(d) { // thứ Hai 00:00 theo giờ máy
    var x = new Date(d); x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x.getTime();
  }

  // Tính thống kê từ danh sách câu. Tách riêng để kiểm thử được.
  function compute(list, threshold, now) {
    now = now || Date.now();
    var thisW = weekStart(now), lastW = thisW - 7 * 864e5, d30 = now - 30 * 864e5;
    var checked = { cur: 0, prev: 0 };
    var out = {};
    P.ERROR_CODES.forEach(function (c) {
      out[c] = { total: 0, last30: 0, cur: 0, prev: 0, lastErrAt: 0, practice: [], streak: 0, fixed: false };
    });
    list.forEach(function (r) {
      var t = new Date(r.created_at).getTime();
      if (r.context === 'luyen_loi') {
        return;
      }
      if (r.result !== 'dung' && r.result !== 'sai') return;
      var wk = t >= thisW ? 'cur' : (t >= lastW ? 'prev' : null);
      if (wk) checked[wk]++;
      if (r.result !== 'sai') return;
      (r.error_codes || []).forEach(function (c) {
        var o = out[c]; if (!o) return;
        o.total++;
        if (t >= d30) o.last30++;
        if (wk) o[wk]++;
        if (t > o.lastErrAt) o.lastErrAt = t;
      });
    });
    var tries = K.practice(list);
    P.ERROR_CODES.forEach(function (c) {
      var o = out[c];
      o.practice = tries[c] || [];
      for (var i = o.practice.length - 1; i >= 0 && o.practice[i].ok; i--) o.streak++;
      var lastPractice = o.practice.length ? o.practice[o.practice.length - 1].t : 0;
      o.fixed = o.streak >= 3 && lastPractice > o.lastErrAt;
      o.flag = o.last30 >= 3 && !o.fixed;
      var rc = checked.cur ? o.cur / checked.cur : null, rp = checked.prev ? o.prev / checked.prev : null;
      o.rateCur = rc; o.ratePrev = rp;
      if (rc === null || rp === null) o.trend = '';
      else if (rp === 0) o.trend = rc > 0 ? 'up' : 'flat';
      else {
        var ch = (rc - rp) / rp;
        o.trend = ch <= -threshold ? 'down' : ch >= threshold ? 'up' : 'flat';
      }
    });
    return out;
  }

  // Máy chủ trả tối đa 1000 dòng mỗi lần: đọc hết theo từng trang.
  async function pages(make) {
    var out = [], size = 1000;
    for (var from = 0; ; from += size) {
      var r = await make().order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, from + size - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data);
      if (r.data.length < size) return out;
    }
  }

  // code: mở sẵn phần luyện của lỗi đó
  async function open(code) {
    A.show('errors-view');
    $('practice-box').hidden = true;
    current = null;
    await load();
    if (stats[code]) pick(code);
  }

  async function load() {
    A.say('errors-msg', '');
    try {
      rows = await pages(function () { return A.db().from('sentences').select('id, word_id, sentence, result, corrected, explanation, error_codes, context, target_code, created_at, words(word, meaning)'); });
      var w = await A.db().from('words').select('id, word, meaning, example').order('created_at', { ascending: false }).limit(500);
      if (w.error) throw w.error;
      words = w.data;
      stats = compute(rows, 0.2);
      renderTable();
      if (current) renderPractice();
      renderPlan(await loadPlan());
    } catch (e) { A.say('errors-msg', A.err(e)); }
  }

  function pct(v) { return v === null ? '–' : Math.round(v * 100) + '%'; }
  var TREND = { up: ['trending-up', 'up', 'Tăng'], down: ['trending-down', 'down', 'Giảm'], flat: ['', 'muted', 'Đi ngang'], '': ['', 'muted', 'Chưa đủ dữ liệu'] };

  function renderTable() {
    var I = window.TWIcon, sum = { last30: 0, flag: 0, fixed: 0 };
    var anyErr = P.ERROR_CODES.some(function (c) { return stats[c].total || stats[c].practice.length; });
    P.ERROR_CODES.forEach(function (c) { var o = stats[c]; sum.last30 += o.last30; if (o.flag) sum.flag++; if (o.fixed) sum.fixed++; });
    $('errors-sum').innerHTML = '<div class="stat3 card"><div><b' + (sum.last30 ? ' class="bad"' : '') + '>' + sum.last30 + '</b><span>lỗi trong 30 ngày</span></div>' +
      '<div><b>' + sum.flag + '</b><span>loại hay lặp lại</span></div><div><b class="ok">' + sum.fixed + '</b><span>đã khắc phục</span></div></div>';
    // Mã có lỗi lên trước, nhiều lỗi trước.
    var codes = P.ERROR_CODES.slice().sort(function (a, b) {
      return (stats[b].flag - stats[a].flag) || (stats[b].last30 - stats[a].last30) || (stats[b].total - stats[a].total);
    });
    $('errors-table').innerHTML = (anyErr ? '' : '<p class="muted" style="margin:0 4px 10px">Chưa có câu sai nào được ghi nhận. Sổ lỗi sẽ có số liệu sau các phiên nạp từ.</p>') +
      '<div class="list">' + codes.map(function (c) {
        var o = stats[c], t = TREND[o.trend];
        var status = o.fixed ? '<span class="tag green">Đã khắc phục</span>' : o.flag ? '<span class="tag red">Hay lặp lại</span>' :
          (o.streak ? '<span class="tag">' + o.streak + '/3 câu mới đúng</span>' : '');
        var sub = 'Tuần này ' + pct(o.rateCur) + ' · trước ' + pct(o.ratePrev) + ' · <span class="' + t[1] + '">' +
          (t[0] ? I(t[0], 'ic-s') : '') + t[2] + '</span>';
        return '<button type="button" class="li" data-code="' + c + '"><span class="ecode' + (o.flag ? ' on' : '') + '">' + c + '</span>' +
          '<div class="li-t"><b>' + LABEL[c] + ' ' + status + '</b><small>' + sub + '</small></div>' +
          '<div class="ecount"><b>' + o.last30 + '</b><small>tổng ' + o.total + '</small></div>' + I('chevron-right', 'chev') + '</button>';
      }).join('') + '</div>';
  }

  $('errors-table').addEventListener('click', function (e) {
    var tr = e.target.closest('[data-code]');
    if (tr) pick(tr.getAttribute('data-code'));
  });
  function pick(code) {
    current = code;
    $('practice-sentence').value = '';
    $('practice-ai').value = '';
    $('practice-note').textContent = '';
    A.say('practice-msg', '');
    renderPractice();
    $('practice-box').hidden = false;
    $('practice-box').scrollIntoView({ behavior: window.TWUi.reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function renderPractice() {
    var c = current, o = stats[c];
    $('practice-title').textContent = 'Luyện lỗi ' + c + ' – ' + LABEL[c];
    $('practice-nap').setAttribute('data-nap', 'open:loi:' + c);
    $('practice-streak').textContent = o.fixed ? 'Loại lỗi này: đã khắc phục (3 câu mới đúng liên tiếp)' : 'Loại lỗi này: ' + Math.min(o.streak, 3) + '/3 câu mới đúng liên tiếp';
    var past = rows.filter(function (r) { return r.result === 'sai' && (r.error_codes || []).indexOf(c) >= 0; }).slice(-5).reverse();
    $('practice-past').innerHTML = past.length ? '<p class="muted">Câu sai gần đây:</p>' + past.map(function (r) {
      return '<div class="past"><b>' + A.esc(r.words ? r.words.word : '') + '</b><br><span lang="de">' + K.mark(A.esc, r.sentence, r.corrected) + '</span><br><span class="ok" lang="de">' +
        A.esc(r.corrected || '') + '</span>' + (r.explanation ? '<br><span class="muted">' + A.esc(r.explanation) + '</span>' : '') + '</div>';
    }).join('') : '<p class="muted">Chưa có câu sai nào với mã này. Vẫn có thể luyện thử.</p>';
    // Ưu tiên các từ từng sai lỗi này, sau đó đến các từ khác trong kho.
    var seen = {}, opts = [];
    past.forEach(function (r) { if (r.word_id && !seen[r.word_id]) { seen[r.word_id] = 1; opts.push({ id: r.word_id, word: r.words ? r.words.word : '' }); } });
    words.forEach(function (w) { if (!seen[w.id]) { seen[w.id] = 1; opts.push(w); } });
    $('practice-word').innerHTML = opts.length ? opts.map(function (w) {
      return '<option value="' + w.id + '">' + A.esc(w.word) + '</option>';
    }).join('') : '<option value="">(kho từ trống)</option>';
  }

  function selectedWord() {
    var id = $('practice-word').value;
    var w = words.find(function (x) { return x.id === id; });
    if (w) return w;
    var r = rows.find(function (x) { return x.word_id === id; });
    return r ? { id: id, word: r.words ? r.words.word : '', meaning: r.words ? r.words.meaning : '' } : null;
  }

  $('practice-copy').onclick = async function () {
    var w = selectedWord(), sent = $('practice-sentence').value.trim();
    if (!w) return A.say('practice-msg', 'Chưa có từ để luyện.');
    if (!sent) return A.say('practice-msg', 'Viết câu mới trước.');
    if (copied(sent, w)) return A.say('practice-msg', COPIED);
    var ok = await A.copyText(P.prompt2(w.word, sent, { lv: window.TWLevel.get(), meaning: w.meaning, focus: current }));
    if (ok) window.TWUi.toast('Đã copy. Dán vào AI rồi dán kết quả vào ô số 2'); else A.say('practice-msg', 'Không copy được, thử lại.');
  };

  // Câu chép lại câu mẫu, câu ví dụ hoặc câu đã viết trước đó thì không chứng tỏ đã sửa được lỗi.
  var COPIED = 'Câu này giống câu mẫu hoặc câu bạn đã viết trước đó nên không được tính. Hãy đặt một câu mới.';
  function copied(sent, w) {
    return K.isCopy(sent, rows.reduce(function (l, r) { return l.concat(r.sentence, r.corrected); }, [w.example]));
  }
  function readAi() {
    var w = selectedWord();
    return P.parseResult($('practice-ai').value, { word: w ? w.word : '', sentence: $('practice-sentence').value });
  }
  $('practice-word').addEventListener('change', function () { $('practice-ai').value = ''; noteAi(); }); // đổi từ: kết quả cũ không còn đúng
  $('practice-sentence').addEventListener('input', function () { if ($('practice-ai').value.trim()) noteAi(); });
  $('practice-ai').addEventListener('input', noteAi);
  function noteAi() {
    var r = readAi();
    $('practice-note').textContent = !r ? ($('practice-ai').value.trim() ? 'Chưa thấy khối ###KETQUA### … ###ENDE###.' : '') :
      (r.problems.length ? r.problems.join('. ') : 'Kết quả: ' + (r.result === 'dung' ? 'ĐÚNG' : 'SAI'));
  }

  $('practice-save').onclick = async function () {
    var w = selectedWord(), sent = $('practice-sentence').value.trim();
    var r = readAi();
    if (!w || !sent) return A.say('practice-msg', 'Cần chọn từ và viết câu.');
    if (copied(sent, w)) return A.say('practice-msg', COPIED);
    if (r && r.mismatch) return A.say('practice-msg', r.mismatch);
    if (!r || !r.result) return A.say('practice-msg', 'Chưa đọc được kết quả ĐÚNG/SAI từ câu trả lời của AI.');
    var btn = this; btn.disabled = true;
    try {
      var ins = await A.db().from('sentences').insert({
        word_id: w.id, context: 'luyen_loi', target_code: current, sentence: sent, result: r.result,
        corrected: r.result === 'sai' ? (r.corrected || null) : null,
        explanation: r.result === 'sai' ? (r.explanation || null) : null,
        error_codes: r.result === 'sai' ? r.error_codes : [], ai_raw: $('practice-ai').value.trim()
      });
      if (ins.error) throw ins.error;
      $('practice-sentence').value = ''; $('practice-ai').value = ''; $('practice-note').textContent = '';
      await load();
      var o = stats[current];
      window.TWUi.haptic(r.result === 'dung' ? 'ok' : 'bad');
      A.say('practice-msg', r.result === 'dung'
        ? (o.fixed ? '3 câu mới đúng liên tiếp: bạn đã khắc phục lỗi ' + current + '!' : 'Đúng. Loại lỗi này: ' + Math.min(o.streak, 3) + '/3 câu mới đúng')
        : 'Sai. Đếm lại từ 0/3. Xem câu đúng ở trên và thử lại.', r.result === 'dung');
    } catch (e) { A.say('practice-msg', A.err(e)); }
    finally { btn.disabled = false; }
  };

  $('errors-back').onclick = function () { A.home(); };

  // ================= Lịch viết lại câu sai =================
  // Câu sai được gặp lại sau 1, 3, 7 ngày; viết đúng 3 lần liên tiếp thì xong. App tự so với câu đã sửa, không cần AI.
  async function loadPlan() {
    var r = await Promise.all([
      pages(function () { return A.db().from('sentences').select('id, word_id, sentence, result, context, corrected, explanation, error_codes, created_at, words(word, meaning)').eq('result', 'sai'); }),
      pages(function () { return A.db().from('sentences').select('id, sentence, corrected, ai_raw, result, context, target_code, created_at').eq('context', 'luyen_loi'); })
    ]);
    return { plan: K.schedule(r[0], r[1]), stats: compute(r[0].filter(function (x) { return x.context !== 'luyen_loi'; }).concat(r[1]), 0.2) };
  }
  function dm(d) { return d.getDate() + '/' + (d.getMonth() + 1); }
  function when(x) { return x.late === 0 ? 'Hôm nay' : x.late > 0 ? 'Trễ ' + x.late + ' ngày' : x.late === -1 ? 'Ngày mai' : 'Ngày ' + dm(x.due); }
  function ic(n) { return window.TWIcon(n); }
  function tags(s) { return (s.error_codes || []).map(function (c) { return '<span class="tag red">' + A.esc(LABEL[c] || c) + '</span>'; }).join(' '); }

  // Trang chủ và đầu màn Hel
  async function homeInfo() {
    var r;
    try { r = await loadPlan(); } catch (e) { return; }
    var p = r.plan, n = p.due.length, s = r.stats;
    var hot = P.ERROR_CODES.filter(function (c) { return s[c].last30; }).sort(function (a, b) { return (s[b].flag - s[a].flag) || (s[b].last30 - s[a].last30); }), top = hot[0];
    $('rl-due-4').textContent = n ? n + ' câu sai cần viết lại hôm nay' : 'Xem lại và luyện đúng lỗi bạn hay mắc';
    $('rl-due-4').classList.toggle('due', !!n);
    $('top-error').setAttribute('data-code', top || '');
    $('top-error-info').textContent = top ? LABEL[top] + ' · ' + s[top].last30 + ' lần trong 30 ngày qua' : 'Chưa có lỗi nào trong 30 ngày qua';
    $('err-redo-info').textContent = n ? n + ' câu đến hạn hôm nay' : p.wait.length ? 'Lần tới: ' + when(p.wait[0]).toLowerCase() : 'Mỗi câu gặp lại sau 1, 3 và 7 ngày';
    window.TWRealm.paint(4, { due: n, flag: top && s[top].flag ? { code: top, label: LABEL[top], n: s[top].last30 } : null,
      wait: p.wait.length, near: p.wait.length ? when(p.wait[0]).toLowerCase() : '', all: p.done.length });
  }

  function renderPlan(r) {
    var p = r.plan, l = p.due.concat(p.wait), n = p.due.length;
    $('errors-plan').innerHTML = '<div class="sec-h">Lịch viết lại câu sai</div>' + (l.length
      ? (n ? '<button type="button" class="btn" id="ep-go" style="margin-bottom:10px">' + ic('pencil') + 'Viết lại ' + n + ' câu đến hạn</button>' : '') +
        '<div class="sp-errs">' + l.slice(0, 20).map(function (x) {
          return '<div class="sp-err"><div class="sp-err-h"><span class="tag ' + (x.late >= 0 ? 'gold' : '') + '">' + when(x) + '</span>' + tags(x.s) + '<small class="muted">Câu này: viết lại đúng ' + x.streak + '/3</small></div>' +
            '<p class="w" lang="de">' + A.esc(x.s.sentence) + '</p>' + (x.late < 0 ? '<button type="button" class="linkish" data-ep="' + x.s.id + '">Luyện ngay, không đổi lịch</button>' : '') + '</div>';
        }).join('') + '</div>' + (l.length > 20 ? '<p class="muted small">Còn ' + (l.length - 20) + ' câu nữa trong lịch.</p>' : '')
      : '<p class="muted" style="margin:0 4px">Chưa có câu nào trong lịch.</p>') +
      '<p class="set-note">Câu sai quay lại sau 1, 3 và 7 ngày. Viết đúng 3 lần liên tiếp thì câu rời khỏi lịch' + (p.done.length ? ', đến nay đã có ' + p.done.length + ' câu' : '') + '.</p>';
    if ($('ep-go')) $('ep-go').onclick = redo;
    $('errors-plan').querySelectorAll('[data-ep]').forEach(function (b) {
      b.onclick = function () { practiceOne(l.filter(function (x) { return x.s.id === b.getAttribute('data-ep'); })[0].s, 'errors-view'); };
    });
  }

  var ROUND = 10, R = null;
  async function redo() {
    A.say('realm-msg', '');
    var r;
    try { r = await loadPlan(); } catch (e) { return A.say(A.msgId() || 'errors-msg', A.err(e)); }
    if (!r.plan.due.length) {
      if (!r.plan.wait.length) return window.TWUi.toast('Chưa có câu sai nào trong lịch');
      return window.TWUi.toast('Hôm nay không có câu nào đến hạn. Lần tới: ' + when(r.plan.wait[0]).toLowerCase());
    }
    R = { list: r.plan.due.slice(0, ROUND).map(function (x) { return { s: x.s, streak: x.streak }; }), left: Math.max(0, r.plan.due.length - ROUND), i: 0, ok: 0, busy: false };
    R.total = R.list.length;
    A.show('err-run-view');
    renderRun();
  }
  // Luyện thêm một câu ngoài lịch: không lưu, không đổi ngày hẹn. back: màn quay về khi xong.
  function practiceOne(s, back) {
    R = { list: [{ s: s, streak: 0 }], left: 0, i: 0, ok: 0, busy: false, free: true, back: back, total: 1 };
    A.show('err-run-view');
    renderRun();
  }
  function renderRun() {
    var q = R.list[R.i], s = q.s, w = s.words;
    A.say('er-msg', '');
    $('er-count').textContent = R.free ? 'Luyện thêm, không đổi lịch' : q.again ? 'Hỏi lại câu vừa sai' : 'Câu ' + (R.i + 1) + '/' + R.total;
    $('er-bar').style.width = Math.round(R.i / R.list.length * 100) + '%';
    $('er-body').innerHTML = '<div class="gr-q"><div class="sp-err-h">' + tags(s) + '</div>' +
      '<div class="gr-src bad"><small>' + ic('x') + 'Câu bạn từng viết sai</small><p lang="de">' + A.esc(s.sentence) + '</p></div>' +
      (w ? '<p class="gr-vi"><b>Từ đang học:</b> <span lang="de">' + A.esc(w.word) + '</span>' + (w.meaning ? ' · ' + A.esc(w.meaning) : '') + '</p>' : '') +
      '<label class="gr-do" for="er-in" style="display:block">Sửa lại cho đúng</label>' +
      '<textarea id="er-in" rows="3" maxlength="500" lang="de" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">' + A.esc(s.sentence) + '</textarea></div>' +
      '<div id="er-fb"></div><div class="gr-foot" id="er-foot"><button type="button" class="btn" data-er="check">Kiểm tra</button><button type="button" class="btn sec" data-er="show">Chưa nhớ, xem đáp án</button></div>';
    window.scrollTo(0, 0);
  }
  function check(giveUp) {
    var q = R.list[R.i], typed = $('er-in').value.trim();
    if (!giveUp && !typed) return A.say('er-msg', 'Hãy viết lại câu trước đã.');
    if (!giveUp && typed === q.s.sentence.trim()) return A.say('er-msg', 'Câu này vẫn như cũ. Tìm chỗ sai và sửa lại nhé.');
    A.say('er-msg', '');
    q.typed = typed;
    var c = giveUp ? { ok: false, note: '' } : K.compare(typed, q.s.corrected, q.s.error_codes);
    judge(c.ok, c.note, giveUp);
  }
  function judge(ok, note, giveUp) {
    var q = R.list[R.i]; q.ok = ok;
    $('er-in').readOnly = true;
    $('er-fb').innerHTML = '<div class="gr-fb ' + (ok ? 'ok' : 'bad') + '" role="status"><b>' + ic(ok ? 'check' : 'x') + (ok ? 'Đúng rồi' : giveUp ? 'Đáp án' : 'Chưa đúng') + '</b>' + (note ? '<p>' + A.esc(note) + '</p>' : '') +
      '<p class="gr-sol"><span lang="de">' + A.esc(q.s.corrected) + '</span> <button type="button" class="sp-say" data-er="say" aria-label="Nghe câu tiếng Đức">' + ic('volume-2') + '</button></p>' +
      (q.s.explanation ? '<p>' + A.esc(q.s.explanation) + '</p>' : '') +
      (ok || giveUp ? '' : '<button type="button" class="linkish" data-er="mine">Câu của mình cũng đúng</button>') + '</div>';
    $('er-foot').innerHTML = '<button type="button" class="btn" data-er="next">' + (R.i + 1 < R.list.length || !ok && !q.again && !R.free ? 'Câu tiếp' : 'Xem kết quả') + '</button>';
    window.TWUi.haptic(ok ? 'ok' : 'bad');
    $('er-foot').firstChild.focus({ preventScroll: true });
    $('er-fb').scrollIntoView({ behavior: window.TWUi.reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  }
  async function save(q) {
    var r = await A.db().from('sentences').insert({ word_id: q.s.word_id, context: 'luyen_loi', sentence: q.typed || '(chưa nhớ)', result: q.ok ? 'dung' : 'sai', error_codes: [], ai_raw: K.MARK + q.s.id });
    if (r.error) throw r.error;
    q.saved = true;
  }
  // Chỉ lần trả lời đầu tiên trong ngày được lưu và tính vào lịch; câu sai được hỏi lại một lần ở cuối.
  async function next() {
    if (R.busy) return;
    var q = R.list[R.i];
    if (R.free) { if (q.ok) R.ok++; }
    else if (!q.again) {
      R.busy = true;
      try { await save(q); } catch (e) { R.busy = false; return A.say('er-msg', 'Chưa lưu được: ' + A.err(e) + ' Bấm lại để thử tiếp.'); }
      R.busy = false;
      if (q.ok) R.ok++; else R.list.push({ s: q.s, streak: 0, again: true });
    }
    R.i++;
    if (R.i < R.list.length) return renderRun();
    summary();
  }
  function summary() {
    var first = R.list.filter(function (q) { return !q.again; }), done = first.filter(function (q) { return q.ok && q.streak + 1 >= K.STEPS.length; }).length;
    $('er-count').textContent = 'Kết quả'; $('er-bar').style.width = '100%'; A.say('er-msg', '');
    $('er-body').innerHTML = (R.free ? '' : '<div class="stat3 card"><div><b class="ok">' + R.ok + '</b><span>viết đúng</span></div><div><b' + (R.total - R.ok ? ' class="bad"' : '') + '>' + (R.total - R.ok) + '</b><span>cần gặp lại</span></div><div><b>' + done + '</b><span>đã nhớ hẳn</span></div></div>') +
      '<div class="sp-errs" style="margin-top:12px">' + first.map(function (q) {
        var d = q.ok ? K.STEPS[q.streak + 1] : K.STEPS[0];
        return '<div class="sp-err"><p class="r" lang="de" style="margin:0">' + A.esc(q.s.corrected) + '</p><small>' + (R.free ? (q.ok ? 'Đúng rồi. ' : 'Chưa đúng, xem lại câu trên. ') + 'Lịch viết lại không thay đổi.' : (q.ok ? 'Viết lại đúng ' + (q.streak + 1) + '/3 · ' : 'Chưa đúng · ') + (d ? 'gặp lại sau ' + d + ' ngày' : 'xong, rời khỏi lịch')) + '</small></div>';
      }).join('') + '</div><div class="gr-foot">' + (R.left ? '<button type="button" class="btn" data-er="more">Viết tiếp ' + R.left + ' câu còn lại</button>' : '') +
      '<button type="button" class="btn' + (R.left ? ' sec' : '') + '" data-er="quit">' + (R.back ? 'Quay lại' : 'Về ' + A.esc(A.backName())) + '</button></div>';
    window.scrollTo(0, 0);
  }
  // Thoát giữa chừng: câu đã trả lời mà chưa bấm Câu tiếp vẫn được lưu.
  async function quit() {
    if (R && R.free) { var b = R.back; R = null; return b ? A.show(b) : A.home(); }
    var q = R && !R.busy && R.list[R.i]; R = null;
    if (q && !q.again && !q.saved && q.ok != null) { try { await save(q); } catch (e) { window.TWUi.toast('Câu cuối chưa lưu được: ' + A.err(e)); } }
    A.home();
  }
  $('er-quit').onclick = quit;
  $('err-run-view').addEventListener('click', function (e) {
    var b = e.target.closest('[data-er]'); if (!b || !R) return;
    var a = b.getAttribute('data-er');
    if (a === 'check') check(false); else if (a === 'show') check(true); else if (a === 'mine') judge(true, 'Đã tính là đúng theo xác nhận của bạn.');
    else if (a === 'say') window.twSpeak(R.list[R.i].s.corrected, true); else if (a === 'next') next(); else if (a === 'more') redo(); else quit();
  });
  $('err-run-view').addEventListener('keydown', function (e) {
    if (e.target.id !== 'er-in' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault(); if (!e.target.readOnly) check(false);
  });

  window.TWErrors = { LABEL: LABEL, practiceOne: practiceOne, open: open, compute: compute, redo: redo, homeInfo: homeInfo };
})();
