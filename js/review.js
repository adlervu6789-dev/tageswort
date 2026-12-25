// Ôn tập 5 dạng, khó dần theo mức nhớ, lịch SM-2 (bước 4).
(function () {
  'use strict';
  var A = window.TWApp, S = window.TWSrs;
  var $ = function (id) { return document.getElementById(id); };
  var ROUND = 20;
  var GENERIC_PREP = ['mit + Dat', 'auf + Akk', 'für + Akk', 'an + Dat', 'über + Akk', 'von + Dat', 'zu + Dat',
                      'nach + Dat', 'um + Akk', 'in + Dat', 'an + Akk', 'bei + Dat'];
  var GENERIC_VI = ['ngôi nhà', 'công việc', 'gia đình', 'thời tiết', 'cuộc hẹn', 'đi du lịch', 'giải thích', 'quan trọng'];
  var KIND = { mao_tu: 'Chọn mạo từ', nghe_nghia: 'Nghe và chọn nghĩa', trac_nghiem: 'Trắc nghiệm',
               go_tu: 'Gõ từ tiếng Đức', dien_cau: 'Điền vào câu', gioi_tu: 'Giới từ + Kasus' };
  var FAST = { mao_tu: 4, nghe_nghia: 6, trac_nghiem: 6, gioi_tu: 6, go_tu: 12, dien_cau: 12 };

  var R = null;

  function db() { return A.db(); }
  function esc(s) { return A.esc(s); }
  function baseWord(w) { return String(w.word || '').split(',')[0].trim(); }
  function isNoun(w) { return /^(der|die|das)\s/i.test(baseWord(w)); }
  function rest(w) { return baseWord(w).replace(/^(der|die|das)\s+/i, ''); }

  function clozeFor(w) {
    var src = R.sent[w.id];
    var c = src ? S.findCloze(src, w.word) : null;
    if (!c && w.example) c = S.findCloze(w.example, w.word);
    return c;
  }

  // Ôn tập Kho từ (tự do): trộn ngẫu nhiên dạng dễ (trắc nghiệm, nghe, mạo từ), vừa (giới từ) và khó (gõ từ, điền câu).
  function mixedType(w, last) {
    var types = ['trac_nghiem', 'nghe_nghia', 'go_tu'];
    if (isNoun(w)) types.push('mao_tu');
    if (w.prep_kasus) types.push('gioi_tu');
    if (clozeFor(w)) types.push('dien_cau');
    var pool = types.filter(function (t) { return t !== last; });
    if (!pool.length) pool = types;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Chọn dạng câu hỏi theo mức nhớ, không lặp dạng ngay trước.
  function chooseType(w, last, mode) {
    if (mode === 'tu_do') return mixedType(w, last);
    var hard = (w.interval_days || 0) >= 7;
    var types = hard ? ['go_tu'] : ['trac_nghiem', 'nghe_nghia'];
    if (!hard && isNoun(w)) types.push('mao_tu');
    if (hard && clozeFor(w)) types.push('dien_cau');
    if (hard && w.prep_kasus) types.push('gioi_tu');
    var pool = types.filter(function (t) { return t !== last; });
    if (!pool.length) pool = types;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ---------- Bắt đầu ----------
  // Chọn từ cho Luyện tự do: từ nạp trước ra trước; từ nào đã gặp nhiều lần hôm nay thì xếp sau,
  // mỗi từ tối đa FARM_MAX lần/ngày để không bị nhàm.
  var FARM_MAX = 3;
  function farmPick(words, seenToday, n) {
    return words.filter(function (w) { return (seenToday[w.id] || 0) < FARM_MAX; })
      .sort(function (a, b) {
        return (seenToday[a.id] || 0) - (seenToday[b.id] || 0) || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0);
      }).slice(0, n);
  }

  var lastMode = 'lich';
  // Báo lên đúng màn đang mở: bấm "Ôn tiếp" ở màn tổng kết thì báo ngay tại đó (trước đây báo ở Trang chủ đang ẩn nên trông như bị treo).
  function note(t, ok) {
    var onSum = !$('rv-summary-view').classList.contains('hidden');
    A.say(onSum ? 'rs-msg' : 'home-msg', t, ok);
    if (window.TWNapUi) window.TWNapUi.offer(onSum ? 'rs-msg' : 'home-msg', 'vocab');
    if (onSum || $('home-view').classList.contains('hidden')) window.TWUi.toast(t); // đang ở màn Xếp hạng thì dòng báo ở Trang chủ bị che
  }
  function toVerbs(why) {
    if (window.TWVerbs && window.TWVerbs.rankPractice) {
      window.TWUi.toast(why + ' → chuyển sang Động từ');
      return window.TWVerbs.rankPractice();
    }
    note(why + '. Nạp thêm từ mới để luyện tiếp!', true);
  }
  // firstId: từ cần hỏi đầu tiên (bấm "Ôn lại" ở một chiếc lá). Vẫn theo giới hạn lượt trong ngày như bình thường.
  async function start(mode, firstId) {
    mode = mode === 'tu_do' ? 'tu_do' : 'lich';
    lastMode = mode;
    try {
      var settings = A.settings() || {};
      var cap = settings.max_reviews_per_day || 100;
      var today = S.localDate(0);
      var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
      var due, left = Infinity, pick;

      if (mode === 'lich') {
        var done = await db().from('reviews').select('id', { count: 'exact', head: true }).neq('question_type', 'tra_cuu').eq('mode', 'lich').gte('reviewed_at', dayStart.toISOString());
        if (done.error) throw done.error;
        left = cap - (done.count || 0);
        if (left <= 0) return note('Hôm nay đã đủ ' + cap + ' lượt ôn theo lịch. Bạn vẫn có thể Luyện Kho từ.', true);
        due = await db().from('words').select('*').in('status', ['dang_hoc', 'da_thuoc'])
          .lte('due_date', today).order('due_date', { ascending: true }).limit(200);
        if (due.error) throw due.error;
      } else {
        var all = await db().from('words').select('*').in('status', ['dang_hoc', 'da_thuoc']).order('created_at', { ascending: true }).limit(3000);
        if (all.error) throw all.error;
        // Thứ tự luyện: Kho từ trước; hết từ (hoặc đã luyện đủ lượt hôm nay) thì chuyển sang Động từ.
        if (!all.data.length) return toVerbs('Kho từ chưa có từ nào');
        var seen = await db().from('reviews').select('word_id').eq('mode', 'tu_do').gte('reviewed_at', dayStart.toISOString()).limit(5000);
        if (seen.error) throw seen.error;
        var cnt = {};
        seen.data.forEach(function (x) { cnt[x.word_id] = (cnt[x.word_id] || 0) + 1; });
        var first = firstId && all.data.find(function (w) { return w.id === firstId; });
        if (firstId && !first) return note('Từ này không còn trong Kho từ.');
        if (first && (cnt[first.id] || 0) >= FARM_MAX) return note('Từ này đã luyện đủ ' + FARM_MAX + ' lượt hôm nay. Mai ôn tiếp nhé.');
        due = { data: farmPick(all.data, cnt, ROUND) };
        if (first) due.data = [first].concat(due.data.filter(function (w) { return w.id !== first.id; })).slice(0, ROUND);
        if (!due.data.length) return toVerbs('Bạn đã luyện hết Kho từ hôm nay (mỗi từ tối đa ' + FARM_MAX + ' lần)');
      }
      if (!due.data.length) {
        var nx = await db().from('words').select('due_date').in('status', ['dang_hoc', 'da_thuoc']).gt('due_date', today)
          .order('due_date', { ascending: true }).limit(1);
        var d = nx.data && nx.data[0] && nx.data[0].due_date;
        return note('Chưa có từ nào đến hạn ôn theo lịch.' +
          (d ? ' Lần ôn gần nhất: ' + d.slice(8, 10) + '/' + d.slice(5, 7) + '.' : ' Kho từ chưa có từ nào: hãy học hết hàng chờ trước.'), true);
      }

      var bank = await db().from('words').select('id, word, meaning, word_type, prep_kasus').limit(500);
      if (bank.error) throw bank.error;

      var size = Math.min(ROUND, left, due.data.length);
      pick = mode === 'tu_do' ? due.data.slice()
        : S.shuffle(due.data.slice(0, Math.max(size, Math.min(due.data.length, size * 2)))).slice(0, size);
      var ids = pick.map(function (w) { return w.id; });
      var sres = await db().from('sentences').select('word_id, sentence, corrected, result, created_at')
        .in('word_id', ids).order('created_at', { ascending: true });
      if (sres.error) throw sres.error;
      var sent = {};
      sres.data.forEach(function (r) { // câu mới nhất; nếu câu sai thì dùng câu đã sửa
        var t = r.result === 'sai' ? r.corrected : r.sentence;
        if (t) sent[r.word_id] = t;
      });

      var RK = window.TWRank, rkOn = RK && RK.on() && RK.counts(mode);
      $('rv-x2').hidden = !(rkOn && RK.focus());
      R = { rk0: rkOn ? RK.startSession() : null, gain: 0, loss: 0, events: [], secs: 0, x2: !!(rkOn && RK.focus()),
            mode: mode, cap: cap, left: left, bank: bank.data, sent: sent, queue: [], i: 0, streak: 0,
            log: [], retried: {}, t0: 0, timer: null, answered: false, lastType: '', act: 0 };
      var last = '';
      pick.forEach(function (w) { var t = chooseType(w, last, mode); last = t; R.queue.push({ w: w, type: t, retry: false }); });
      A.show('review-view');
      render();
    } catch (e) { note(A.err(e)); }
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
    $('rv-kind').textContent = (R.mode === 'tu_do' ? 'Luyện · ' : '') + KIND[q.type] + (q.retry ? ' · làm lại' : '');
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
      qh = '<button type="button" class="icon-btn big-speak" id="rv-say" aria-label="Nghe lại">' + window.TWIcon('volume-2') + '</button><span class="hint">Nghe từ tiếng Đức, chọn nghĩa đúng (chạm loa để nghe lại)</span>';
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
        '<span class="hint">Từ cần điền: ' + esc(w.meaning) + ' (' + esc(baseWord(w)) + ' – chia đúng dạng trong câu)</span>';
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
    if (q.type === 'nghe_nghia') { window.twSpeak(baseWord(w)); $('rv-say').onclick = function () { window.twSpeak(baseWord(w), true); }; }
    var inp = $('rv-input'); if (inp) inp.focus();
    R.t0 = Date.now();
    clearInterval(R.timer);
    R.timer = setInterval(function () { $('rv-clock').textContent = Math.floor((Date.now() - R.t0) / 1000) + 's'; }, 500);
    $('rv-clock').textContent = '0s';
  }

  // ---------- Chấm ----------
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
    finish(!dunno && res.ok, !!res.nearly, val, note);
  }

  async function finish(ok, nearly, given, note) {
    R.answered = true;
    clearInterval(R.timer);
    var q = R.queue[R.i], w = q.w;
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
    $('rv-feedback').innerHTML = fb;
    $('rv-feedback').className = 'rv-feedback ' + (ok ? 'ok' : 'bad');
    $('rv-feedback').hidden = false;
    $('rv-next').hidden = false;
    if (!$('rv-input')) $('rv-next').focus({ preventScroll: true });
    window.twSpeak(baseWord(w)); // nghe lại cách đọc để nhớ âm

    if (!ok && !q.retry && !R.retried[w.id]) {
      R.retried[w.id] = 1;
      var alt = q.type === 'go_tu' || q.type === 'dien_cau' ? 'trac_nghiem' : (isNoun(w) && q.type !== 'mao_tu' ? 'mao_tu' : 'go_tu');
      R.queue.push({ w: w, type: alt, retry: true });
    }

    try {
      var upd = null;
      if (!q.retry && R.mode === 'lich') upd = S.sm2(w, S.quality(ok, secs, FAST[q.type], nearly));
      // Luyện tự do: đúng thì giữ nguyên lịch; sai thì kéo hạn ôn về ngày mai (không trừ độ nhớ).
      if (!q.retry && R.mode === 'tu_do' && !ok && (!w.due_date || w.due_date > S.localDate(1))) upd = { due_date: S.localDate(1) };
      if (upd) {
        var u = await db().from('words').update(upd).eq('id', w.id);
        if (u.error) throw u.error;
      }
      var ins = await db().from('reviews').insert({
        word_id: w.id, question_type: q.type, answer: String(given || '').slice(0, 300),
        correct: ok, interval_before: w.interval_days || 0, interval_after: upd && upd.interval_days != null ? upd.interval_days : (w.interval_days || 0),
        seconds: Math.round(Math.min(spent, 3600) * 10) / 10, mode: R.mode
      });
      if (ins.error) throw ins.error;
      if (upd) Object.assign(w, upd);
      if (!q.retry && R.rk0) {
        var rk = await window.TWRank.apply(R.mode, ok, w.id, null, baseWord(w));
        if (rk) { if (rk.d > 0) R.gain += rk.d; else if (rk.d < 0) R.loss -= rk.d; if (rk.ev) R.events.push(rk.ev); }
        window.TWRank.note($('rv-feedback'), rk);
      } else if (R.rk0) window.TWRank.retryNote($('rv-feedback'));
    } catch (e) {
      $('rv-feedback').innerHTML += '<br><span class="up">Lỗi lưu: ' + esc(A.err(e)) + '</span>';
    }
  }

  function next() {
    if (!R || !R.answered) return;
    R.i += 1;
    if (R.i >= R.queue.length) return summary();
    render();
  }
  $('rv-next').onclick = next;
  function shortDate(d) { if (!d) return ''; var p = String(d).split('-'); return p.length === 3 ? +p[2] + '/' + +p[1] : d; }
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
    var learned = first.filter(function (l) { return l.w.status === 'da_thuoc'; }).length;
    $('rs-title').textContent = R.mode === 'tu_do' ? 'Xong phiên ' + (window.TWRank ? window.TWRank.farmName() : 'luyện') + '!' : 'Gut gemacht!';
    var mins = Math.round(R.secs / 60);
    $('rs-rank').innerHTML = R.rk0 && window.TWRank.on() && window.TWRank.counts(R.mode) ? window.TWRank.sessionHtml(R.rk0, window.TWRank.state(), R.gain, R.loss, R.events, R.x2) : '';
    $('rs-detail').textContent = 'Bạn đã xong ' + first.length + ' câu' + (R.secs ? ' trong ' + (mins ? mins + ' phút' : Math.round(R.secs) + ' giây') : '') + '. ' + (R.mode === 'tu_do' ? 'Luyện tự do không làm thay đổi lịch ôn (câu sai được hẹn ôn lại ngày mai).' :
      (learned ? learned + ' từ đạt "đã thuộc" (khoảng ôn > 30 ngày). ' : '') + 'Lượt ôn theo lịch còn lại hôm nay: ' + Math.max(0, R.left - R.log.length) + '.');
    var sorted = first.slice().sort(function (a, b) { return a.ok - b.ok; });
    $('rs-list').innerHTML = sorted.map(function (l) {
      var col = l.ok ? 'var(--ok)' : 'var(--bad)';
      return '<div class="li" style="cursor:default"><span class="dot" style="background:' + col + '"></span><span class="li-t"><b>' + esc(l.w.word) + '</b><small>' + esc(l.w.meaning) +
        (l.fast ? ' · nhanh' : '') + '</small></span><span class="tag">ôn ' + esc(shortDate(l.w.due_date)) + '</span></div>';
    }).join('');
    A.say('rs-msg', '');
    setMore(R.mode);
    A.show('rv-summary-view');
    if (R.mode === 'lich') checkMore(Math.max(0, R.left - R.log.length));
  }
  // Nút cuối màn tổng kết: còn từ đến hạn thì "Ôn tiếp", hết thì chuyển sang luyện Kho từ.
  var moreMode = 'lich';
  function setMore(m) {
    moreMode = m;
    $('rs-more').innerHTML = '<svg class="ic"><use href="#i-play"/></svg>' + (m === 'lich' || m === lastMode ? 'Ôn tiếp' : (window.TWRank ? window.TWRank.farmName() : 'Luyện Kho từ'));
  }
  async function checkMore(left) {
    try {
      var n = 0;
      if (left > 0) {
        var r = await db().from('words').select('id', { count: 'exact', head: true }).in('status', ['dang_hoc', 'da_thuoc']).lte('due_date', S.localDate(0));
        if (r.error) return;
        n = r.count || 0;
      }
      if (n > 0) return;
      A.say('rs-msg', left > 0 ? 'Bạn đã ôn hết các từ đến hạn hôm nay. Muốn ôn thêm thì luyện Kho từ (không đổi lịch ôn).'
                               : 'Hôm nay đã đủ lượt ôn theo lịch. Muốn ôn thêm thì luyện Kho từ (không đổi lịch ôn).', true);
      setMore('tu_do');
    } catch (e) {}
  }

  $('review-start').onclick = function () { start('lich'); };
  $('rs-more').onclick = async function () {
    var b = this; if (b.disabled) return;
    b.disabled = true; var html = b.innerHTML; b.textContent = 'Đang tải…';
    try { await start(moreMode); } finally { b.disabled = false; b.innerHTML = html; }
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
