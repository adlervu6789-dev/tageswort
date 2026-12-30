// Chăm cây: câu hỏi chủ động (nhớ ra tiếng Đức) và bị động (nhớ ra nghĩa), khó dần theo số lần đã gặp.
// Từ đến hạn được hỏi trước và đổi lịch SM-2 (mode 'lich'); các lần gặp khác không đổi lịch (mode 'tu_do').
(function () {
  'use strict';
  var A = window.TWApp, S = window.TWSrs, G = window.TWGardenCore;
  var $ = function (id) { return document.getElementById(id); };
  var ROUND = 20;
  var GENERIC_PREP = ['mit + Dat', 'auf + Akk', 'für + Akk', 'an + Dat', 'über + Akk', 'von + Dat', 'zu + Dat',
                      'nach + Dat', 'um + Akk', 'in + Dat', 'an + Akk', 'bei + Dat'];
  var GENERIC_VI = ['ngôi nhà', 'công việc', 'gia đình', 'thời tiết', 'cuộc hẹn', 'đi du lịch', 'giải thích', 'quan trọng'];
  var KIND = { mao_tu: 'Chọn mạo từ', nghe_nghia: 'Chọn nghĩa', trac_nghiem: 'Trắc nghiệm',
               go_tu: 'Gõ từ tiếng Đức', dien_cau: 'Điền vào câu', gioi_tu: 'Giới từ + Kasus' };
  var FAST = { mao_tu: 4, nghe_nghia: 6, trac_nghiem: 6, gioi_tu: 6, go_tu: 12, dien_cau: 12 };

  var R = null;

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function baseWord(w) { return String(w.word || '').split(',')[0].trim(); }
  function isNoun(w) { return /^(der|die|das)\s/i.test(baseWord(w)); }
  function rest(w) { return baseWord(w).replace(/^(der|die|das)\s+/i, ''); }

  // Câu có chứa từ này: câu của người học và câu mẫu, mỗi lần lấy ngẫu nhiên một câu cho đỡ quen mặt.
  function clozeFor(w) {
    var all = S.shuffle((R.sent[w.id] || []).concat(w.example || []));
    for (var i = 0; i < all.length; i++) { var c = S.findCloze(all[i], w.word); if (c) return c; }
    return null;
  }

  // Mới gieo thì chọn đáp án, quen rồi thì gõ. Không lặp dạng vừa hỏi cho chính từ đó hoặc ngay câu trước.
  function chooseType(w, active, seen, avoid) {
    var types;
    if (!active) types = ['nghe', 'doc'].concat(clozeFor(w) ? 'cau' : []);
    else if (seen < 4) types = ['trac_nghiem'].concat(isNoun(w) ? 'mao_tu' : [], seen > 1 ? 'go_tu' : []);
    else types = ['go_tu'].concat(clozeFor(w) ? 'dien_cau' : [], w.prep_kasus ? 'gioi_tu' : [], isNoun(w) ? 'mao_tu' : [], seen < 10 ? 'trac_nghiem' : []);
    var pool = types.filter(function (t) { return avoid.indexOf(t) < 0; });
    if (!pool.length) pool = types.filter(function (t) { return t !== avoid[0]; });
    if (!pool.length) pool = types;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function ask(w, type, retry) { return /^(nghe|doc|cau)$/.test(type) ? { w: w, type: 'nghe_nghia', way: type, retry: retry } : { w: w, type: type, retry: retry }; }

  // ---------- Bắt đầu ----------
  var last = { n: ROUND, mix: 'hh' }, starting = false;
  // Báo ngay tại màn đang mở.
  function note(t) {
    var at = !$('rv-summary-view').classList.contains('hidden') ? 'rs-msg' : !$('care-view').classList.contains('hidden') ? 'care-msg' : A.msgId() || 'home-msg';
    A.say(at, t);
  }
  async function byIds(table, cols, col, ids) {
    var out = [];
    for (var i = 0; i < ids.length; i += 100) {
      var x = await db().from(table).select(cols).in(col, ids.slice(i, i + 100)).order('created_at', { ascending: true });
      if (x.error) throw x.error;
      out = out.concat(x.data);
    }
    return out;
  }
  // o: { n: số câu, mix: 'cd' | 'hh' | 'bd' }
  async function start(o) {
    if (starting) return;
    starting = true;
    last = o = { n: (o && o.n) || last.n, mix: (o && o.mix) || last.mix };
    A.say('care-msg', '');
    try {
      await window.TWGarden.load();
      var today = S.localDate(0), list = G.round(window.TWGarden.trees(), o.n, today);
      if (!list.length) return note('Vườn chưa có cây nào. Hãy gieo hạt trước.');
      var ids = list.map(function (t) { return t.id; }).filter(function (id, i, a) { return a.indexOf(id) === i; });
      var rows = await byIds('words', '*', 'id', ids), word = {};
      rows.forEach(function (w) { word[w.id] = w; });
      list = list.filter(function (t) { return word[t.id]; });
      var bank = await db().from('words').select('id, word, meaning, word_type, prep_kasus').limit(500);
      if (bank.error) throw bank.error;
      var sent = {};
      (await byIds('sentences', 'word_id, sentence, corrected, result, created_at', 'word_id', ids)).forEach(function (r) { // câu sai thì dùng câu đã sửa
        var t = r.result === 'sai' ? r.corrected : r.sentence;
        if (t) (sent[r.word_id] = sent[r.word_id] || []).push(t);
      });

      R = { secs: 0, bank: bank.data, sent: sent, queue: [], i: 0, streak: 0, ups: [],
            log: [], retried: {}, t0: 0, timer: null, answered: false, act: 0 };
      var used = {}, seen = {}, prev = '';
      var side = G.sides(list.length, o.mix, list.map(function (t) { var w = word[t.id]; return w.due_date && w.due_date <= today && (w.interval_days || 0) >= 7; }));
      list.forEach(function (t, i) {
        var w = word[t.id], had = used[w.id] = used[w.id] || [];
        if (seen[w.id] == null) seen[w.id] = t.g.meets;
        var type = chooseType(w, side[i], seen[w.id], [prev].concat(had));
        seen[w.id] += 1; had.push(type); prev = type;
        R.queue.push(ask(w, type, false));
      });
      A.show('review-view');
      render();
    } catch (e) { note(A.err(e)); }
    finally { starting = false; }
  }

  // Đếm giây đang thao tác trong màn Ôn tập (trang mở + có thao tác trong 2 phút).
  setInterval(function () {
    if (R && !$('review-view').classList.contains('hidden') && window.TWActive.isActive()) R.act += 1;
  }, 1000);

  // ---------- Đáp án nhiễu ----------
  function others(w, n, fn, filter) {
    var seen = {}, out = [];
    seen[fn(w)] = 1;
    S.shuffle(R.bank).forEach(function (x) {
      if (out.length >= n || x.id === w.id) return;
      if (filter && !filter(x)) return;
      var v = fn(x);
      if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    });
    return out;
  }
  function fill(list, n, generic) {
    S.shuffle(generic).forEach(function (g) { if (list.length < n && list.indexOf(g) < 0) list.push(g); });
    return list;
  }

  // ---------- Hiển thị câu hỏi ----------
  function render() {
    var q = R.queue[R.i];
    var w = q.w;
    R.answered = false;
    if (R.i > 0) window.TWUi.resetCard($('rv-card'));
    $('rv-pos').textContent = 'Câu ' + (R.i + 1) + '/' + R.queue.length;
    $('rv-bar').style.width = (R.i / R.queue.length * 100) + '%';
    $('rv-streak').textContent = R.streak;
    $('rv-kind').textContent = (q.way === 'nghe' ? 'Nghe và chọn nghĩa' : q.way === 'cau' ? 'Đọc câu, chọn nghĩa của từ' : q.way === 'doc' ? 'Đọc và chọn nghĩa' : KIND[q.type]) + (q.retry ? ' · làm lại' : '');
    $('rv-feedback').hidden = true;
    $('rv-next').hidden = true;
    var qh = '', ah = '', opts = null, answerText = '';

    if (q.type === 'mao_tu') {
      qh = '<span class="big">___ ' + esc(rest(w)) + '</span><span class="hint">' + esc(w.meaning) + '</span>';
      opts = ['der', 'die', 'das']; answerText = baseWord(w).split(' ')[0].toLowerCase();
      ah = '<div class="opts three">' + opts.map(function (o, i) {
        return '<button type="button" class="opt" data-opt="' + o + '"><span class="k">' + 'ABCD'[i] + '</span>' + o + '</button>';
      }).join('') + '</div>';
    } else if (q.type === 'nghe_nghia') {
      var inSent = q.way === 'cau' && clozeFor(w);
      if (inSent) qh = '<span class="rv-sent" lang="de">' + esc(inSent.before) + '<mark>' + esc(inSent.answer) + '</mark>' + esc(inSent.after) + '</span><span class="hint">Từ được tô màu nghĩa là gì?</span>';
      else if (q.way === 'doc') qh = '<span class="big" lang="de">' + esc(baseWord(w)) + '</span><span class="hint">Từ này nghĩa là gì?</span>';
      else qh = '<button type="button" class="icon-btn big-speak" id="rv-say" aria-label="Nghe lại">' + window.TWIcon('volume-2') + '</button><span class="hint">Nghe từ tiếng Đức, chọn nghĩa đúng (chạm loa để nghe lại)</span>';
      answerText = w.meaning;
      opts = S.shuffle(fill([w.meaning].concat(others(w, 3, function (x) { return x.meaning; })), 4, GENERIC_VI));
    } else if (q.type === 'trac_nghiem') {
      qh = esc(w.meaning) + '<span class="hint">' + esc(w.word_type || '') + ' · chọn từ tiếng Đức đúng</span>';
      answerText = baseWord(w);
      var d = [];
      if (isNoun(w)) ['der', 'die', 'das'].forEach(function (a) { var v = a + ' ' + rest(w); if (v.toLowerCase() !== answerText.toLowerCase()) d.push(v); });
      d = d.slice(0, 2).concat(others(w, 4 - 1 - Math.min(2, d.length), function (x) { return baseWord(x); },
        function (x) { return !w.word_type || x.word_type === w.word_type; }));
      if (d.length < 3) d = d.concat(others(w, 3 - d.length, function (x) { return baseWord(x); }).filter(function (v) { return d.indexOf(v) < 0; }));
      opts = S.shuffle([answerText].concat(d.slice(0, 3)));
    } else if (q.type === 'gioi_tu') {
      qh = esc(baseWord(w)) + ' + ___ ?<span class="hint">' + esc(w.meaning) + ' · chọn giới từ + Kasus đi kèm</span>';
      answerText = w.prep_kasus;
      opts = S.shuffle(fill([w.prep_kasus].concat(others(w, 3, function (x) { return x.prep_kasus; })), 4, GENERIC_PREP));
    } else if (q.type === 'go_tu') {
      qh = esc(w.meaning) + '<span class="hint">' + esc(w.word_type || '') +
        (isNoun(w) ? ' · gõ kèm mạo từ' : '') + (w.prep_kasus ? ' · đi với ' + esc(w.prep_kasus) : '') + '</span>';
      answerText = baseWord(w);
      ah = '<input id="rv-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nói to, rồi gõ…">' +
        '<div class="choice" style="margin-top:8px"><button type="button" class="btn" id="rv-check">Kiểm tra</button>' +
        '<button type="button" class="btn ghost" id="rv-dunno">Không nhớ</button></div>';
    } else if (q.type === 'dien_cau') {
      var c = clozeFor(w); q.cloze = c;
      answerText = c.answer;
      qh = esc(c.before) + '<span class="gap">' + esc(c.answer[0]) + '…</span>' + esc(c.after) +
        '<span class="hint">Từ cần điền: ' + esc(w.meaning) + ' · gõ đúng dạng trong câu</span><button type="button" class="linkish" id="rv-base">Gợi ý: hiện từ gốc</button>';
      ah = '<input id="rv-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Gõ đúng dạng của từ trong câu">' +
        '<div class="choice" style="margin-top:8px"><button type="button" class="btn" id="rv-check">Kiểm tra</button>' +
        '<button type="button" class="btn ghost" id="rv-dunno">Không nhớ</button></div>';
    }
    if (opts && !ah) {
      ah = '<div class="opts">' + opts.map(function (o, i) {
        return '<button type="button" class="opt" data-opt="' + esc(o) + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>';
      }).join('') + '</div>';
    }
    q.answerText = answerText;
    $('rv-q').innerHTML = qh;
    $('rv-answer').innerHTML = ah;
    if (q.way === 'nghe') { window.twSpeak(baseWord(w)); $('rv-say').onclick = function () { window.twSpeak(baseWord(w), true); }; }
    var inp = $('rv-input'); if (inp) inp.focus();
    R.t0 = Date.now();
    clearInterval(R.timer);
    R.timer = setInterval(function () { $('rv-clock').textContent = Math.floor((Date.now() - R.t0) / 1000) + 's'; }, 500);
    $('rv-clock').textContent = '0s';
  }

  // ---------- Chấm ----------
  // Từ gốc thường trùng đáp án (danh từ, tính từ không đổi dạng) nên chỉ hiện khi được hỏi, và câu đó không còn tính là nhớ chắc.
  $('rv-q').addEventListener('click', function (e) {
    if (e.target.id !== 'rv-base' || R.answered) return;
    var q = R.queue[R.i]; q.hinted = true;
    e.target.outerHTML = '<span class="hint">Từ gốc: <b lang="de">' + esc(baseWord(q.w)) + '</b> (có dùng gợi ý)</span>';
    $('rv-input').focus();
  });
  $('rv-answer').addEventListener('click', function (e) {
    var b = e.target.closest('.opt');
    if (b && !R.answered) return judgeOption(b.getAttribute('data-opt'));
    if (e.target.id === 'rv-check' && !R.answered) return judgeTyped(false);
    if (e.target.id === 'rv-dunno' && !R.answered) return judgeTyped(true);
  });

  function judgeOption(val) {
    var q = R.queue[R.i];
    var ok = String(val) === String(q.answerText);
    document.querySelectorAll('#rv-answer .opt').forEach(function (b) {
      b.disabled = true;
      var v = b.getAttribute('data-opt');
      if (v === String(q.answerText)) b.classList.add('right');
      else if (v === String(val)) b.classList.add('wrong');
    });
    finish(ok, false, val, '');
  }

  function judgeTyped(dunno) {
    var q = R.queue[R.i];
    var val = dunno ? '' : ($('rv-input').value || '').trim();
    if (!dunno && !val) return;
    var res, note = '';
    if (q.type === 'go_tu') {
      res = S.checkTyped(val, q.w.word);
      if (res.articleWrong) note = 'Sai mạo từ.';
      else if (res.missingArticle) note = 'Thiếu mạo từ.';
      else if (res.nearly) note = 'Gần đúng: kiểm tra lại chính tả.';
    } else {
      var a = S.norm(val), t = S.norm(q.answerText);
      var fold = function (s) { return s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'); };
      var same = fold(a) === fold(t), near = !same && t.length >= 6 && S.lev(fold(a), fold(t)) <= 1;
      res = { ok: same || near, nearly: near };
      if (near) note = 'Gần đúng: kiểm tra lại chính tả.';
    }
    $('rv-input').disabled = true;
    finish(!dunno && res.ok, !!res.nearly || !!q.hinted, val, note);
  }

  async function finish(ok, nearly, given, note) {
    R.answered = true;
    clearInterval(R.timer);
    var round = R, q = R.queue[R.i], w = q.w;
    var now = Date.now(), secs = (now - R.t0) / 1000;
    // Thời gian học thật: số giây đang thao tác kể từ lần trả lời trước (gồm đọc phản hồi), như Phiên học và Động từ.
    var spent = R.act;
    R.act = 0;
    R.secs += spent;
    var fast = ok && !nearly && secs <= FAST[q.type];
    R.streak = ok ? R.streak + 1 : 0;
    $('rv-streak').textContent = R.streak;
    R.log.push({ w: w, ok: ok, fast: fast, retry: q.retry });

    window.TWUi.haptic(ok ? 'ok' : 'bad');
    var fb = '<b class="' + (ok ? 'ok' : 'bad') + '">' + window.TWIcon(ok ? 'circle-check' : 'circle-x') + ' ' + (ok ? (fast ? 'Đúng, nhanh!' : 'Đúng') : 'Chưa đúng') + '</b> <span class="muted">· ' + Math.round(secs) + ' giây</span>' +
      (note ? '<br>' + esc(note) : '') +
      (!ok && q.type !== 'mao_tu' && q.type !== 'gioi_tu' ? '<br>Đáp án: <b>' + esc(q.answerText) + '</b>' : '') +
      '<br><b>' + esc(w.word) + '</b> ' + (w.ipa ? '<span class="muted">' + esc(w.ipa) + '</span>' : '') +
      ' <button type="button" class="icon-btn" data-say="' + esc(baseWord(w)) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button>' +
      '<br><b>' + esc(w.meaning) + '</b>' + (w.prep_kasus ? ' · ' + esc(w.prep_kasus) : '') +
      (w.example ? '<br>' + esc(w.example) + ' <button type="button" class="icon-btn" data-say="' + esc(w.example) + '" aria-label="Nghe câu">' + window.TWIcon('volume-2') + '</button><br><span class="muted">' + esc(w.example_vi || '') + '</span>' : '') +
      (!ok && !q.retry ? '<br><span class="muted">Từ này sẽ được hỏi lại ở cuối lượt.</span>' : '');
    // Cây lớn tới đâu sau câu này. Lưu lỗi thì dòng này được thay bằng thông báo lỗi.
    var grown = window.TWGarden.after(w.id, ok), top = grown && G.STAGES[grown.g.stage];
    if (grown) fb += '<div class="rv-grow' + (grown.up ? ' up' : '') + '" id="rv-grow">' + window.TWGarden.plant(top.icon) + '<span>' + (grown.up ? 'Cây vừa ' + top.verb + '!' : G.leftText(grown.g, S.localDate(0))) + '</span></div>';
    $('rv-feedback').innerHTML = fb;
    $('rv-feedback').className = 'rv-feedback ' + (ok ? 'ok' : 'bad');
    $('rv-feedback').hidden = false;
    $('rv-next').hidden = false;
    if (!$('rv-input')) $('rv-next').focus({ preventScroll: true });
    window.twSpeak(baseWord(w)); // nghe lại cách đọc để nhớ âm

    if (!ok && !q.retry && !R.retried[w.id]) {
      R.retried[w.id] = 1;
      var alt = q.type === 'go_tu' || q.type === 'dien_cau' ? 'trac_nghiem' : (isNoun(w) && q.type !== 'mao_tu' ? 'mao_tu' : 'go_tu');
      R.queue.push(ask(w, alt, true));
    }

    try {
      var upd = null, plan = !q.retry && w.due_date && w.due_date <= S.localDate(0);
      if (plan) upd = S.sm2(w, S.quality(ok, secs, FAST[q.type], nearly));
      // Chưa đến hạn: đúng thì giữ nguyên lịch, sai thì kéo hạn ôn về ngày mai (không trừ độ nhớ).
      else if (!q.retry && !ok && (!w.due_date || w.due_date > S.localDate(1))) upd = { due_date: S.localDate(1) };
      if (upd) {
        var u = await db().from('words').update(upd).eq('id', w.id);
        if (u.error) throw u.error;
      }
      var ins = await db().from('reviews').insert({
        word_id: w.id, question_type: q.type, answer: String(given || '').slice(0, 300),
        correct: ok, interval_before: w.interval_days || 0, interval_after: upd && upd.interval_days != null ? upd.interval_days : (w.interval_days || 0),
        seconds: Math.round(Math.min(spent, 3600) * 10) / 10, mode: plan ? 'lich' : 'tu_do'
      });
      if (ins.error) throw ins.error;
      if (upd) Object.assign(w, upd);
      window.TWGarden.met(w.id, ok);
      if (grown && grown.up && round === R) R.ups.push({ w: w, s: top });
    } catch (e) {
      if (R !== round || R.queue[R.i] !== q) return window.TWUi.toast('Câu vừa rồi chưa lưu được');
      if ($('rv-grow')) $('rv-grow').remove();
      $('rv-feedback').insertAdjacentHTML('beforeend', '<br><span class="up">Chưa lưu được câu này: ' + esc(A.err(e)) + '</span>');
    }
  }

  function next() {
    if (!R || !R.answered) return;
    R.i += 1;
    if (R.i >= R.queue.length) return summary();
    render();
  }
  $('rv-next').onclick = next;
  // Vuốt thẻ lên để sang câu tiếp (chỉ khi đã trả lời)
  window.TWUi.swipeCard($('rv-card'), function () { return R && R.answered; }, next);

  document.addEventListener('keydown', function (e) {
    if (!R || $('review-view').classList.contains('hidden') || !$('search-modal').hidden) return; // đang gõ trong ô tra cứu
    if (e.key === 'Enter') {
      e.preventDefault();
      if (R.answered) return next();
      if ($('rv-input')) return judgeTyped(false);
    }
    if (!R.answered && /^[1-4a-d]$/i.test(e.key) && !$('rv-input')) {
      var b = document.querySelectorAll('#rv-answer .opt')['1234abcd'.indexOf(e.key.toLowerCase()) % 4];
      if (b) b.click();
    }
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#rv-feedback [data-say]');
    if (t) window.twSpeak(t.getAttribute('data-say'), true);
  });

  function summary() {
    clearInterval(R.timer);
    var first = R.log.filter(function (l) { return !l.retry; });
    var ok = first.filter(function (l) { return l.ok; }).length;
    $('rs-ok').textContent = ok;
    $('rs-bad').textContent = first.length - ok;
    $('rs-fast').textContent = first.filter(function (l) { return l.fast; }).length;
    var mins = Math.round(R.secs / 60), ups = G.STAGES.map(function (g) { var n = R.ups.filter(function (u) { return u.s === g; }).length; return n ? n + ' cây ' + g.verb : ''; }).filter(Boolean);
    $('rs-title').textContent = ups.length ? 'Vườn vừa lớn thêm!' : 'Cây đã được chăm';
    $('rs-detail').textContent = 'Bạn đã trả lời ' + first.length + ' câu' + (R.secs ? ' trong ' + (mins ? mins + ' phút' : Math.round(R.secs) + ' giây') : '') + '. ' +
      (ups.length ? 'Vừa có ' + ups.join(', ') + '.' : ok < first.length ? 'Câu sai chỉ làm cây lớn chậm hơn, không mất đi.' : 'Tất cả đều đúng.');
    // Mỗi từ một dòng, từ còn sai lên trước.
    var rows = [], by = {};
    first.forEach(function (l) {
      var x = by[l.w.id]; if (!x) { x = by[l.w.id] = { w: l.w, n: 0, ok: 0 }; rows.push(x); }
      x.n += 1; if (l.ok) x.ok += 1;
    });
    rows.sort(function (a, b) { return a.ok / a.n - b.ok / b.n; });
    $('rs-list').innerHTML = rows.map(function (x) {
      var t = window.TWGarden.tree(x.w.id);
      return '<div class="li" style="cursor:default">' + (t ? window.TWGarden.plant(G.STAGES[t.g.stage].icon) : '') + '<span class="li-t"><b lang="de">' + esc(x.w.word) + '</b><small>' + esc(x.w.meaning) + '</small>' +
        (t ? '<small class="mg-left">' + G.leftText(t.g, S.localDate(0)) + '</small>' : '') + '</span><span class="tag ' + (x.ok === x.n ? 'green' : 'red') + '">đúng ' + x.ok + '/' + x.n + '</span></div>';
    }).join('');
    A.say('rs-msg', '');
    A.show('rv-summary-view');
  }
  $('rs-more').onclick = async function () {
    var b = this; if (b.disabled) return;
    b.disabled = true; var html = b.innerHTML; b.textContent = 'Đang tải…';
    try { await start(last); } finally { b.disabled = false; b.innerHTML = html; }
  };
  $('rs-home').onclick = function () { A.home(); };
  $('rv-quit').onclick = function () { clearInterval(R && R.timer); R = null; A.home(); };
  // Kết thúc sớm: xem tổng kết phiên (các câu đã trả lời).
  $('rv-end').onclick = function () {
    if (!R) return A.home();
    if (!R.log.length) { clearInterval(R.timer); R = null; return A.home(); }
    summary();
  };

  window.TWReview = { start: start };
})();
