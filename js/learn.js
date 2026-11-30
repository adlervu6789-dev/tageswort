// Phiên nạp từ (bước 5). Hai kiểu đồng hồ:
//  - dem_nguoc: mỗi từ đúng 5 phút, hết giờ tự chuyển sang từ sau.
//  - bam_gio:   đồng hồ đếm lên, người học tự bấm "Từ tiếp theo" khi thấy đã thuộc.
// Cả hai đều ghi số giây học thực tế của từng từ (words.learn_seconds) và cả phiên (learn_sessions.total_seconds).
(function () {
  'use strict';
  var P = window.TWPrompts, A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var LIVE_KEY = 'tw_live_session';
  var RING = 339.3; // chu vi vòng tròn r=54

  var S = null; // { sessionId, mode:'flex'|'focus', timer:'dem_nguoc'|'bam_gio', words[], index, elapsed, perWord, paused, doneSec }
  var form = null; // trạng thái ô nhập của từ hiện tại
  var tick = null, startAt = 0, busy = false, nextArmed = false;

  function db() { return A.db(); }
  function localDate(offsetDays) {
    var d = new Date(); d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function mmss(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function mmssDown(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  // "12 phút 5 giây", "45 giây", "1 giờ 3 phút"
  function human(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
    if (h) return h + ' giờ ' + m + ' phút';
    if (m) return m + ' phút' + (x ? ' ' + x + ' giây' : '');
    return x + ' giây';
  }
  function isWatch() { return S && S.timer === 'bam_gio'; }

  function persist() {
    if (!S) return;
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify({
        sessionId: S.sessionId, mode: S.mode, timer: S.timer, index: S.index, elapsed: S.elapsed,
        startAt: tick ? startAt : null, form: form
      }));
    } catch (e) {}
  }
  function readLive() { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { return null; } }
  function clearLive() { try { localStorage.removeItem(LIVE_KEY); } catch (e) {} }

  function emptyForm() {
    return { sentence: '', ai: '', result: '', corrected: '', explanation: '', codes: [], sentenceId: null, saved: false };
  }

  // ---------- Bắt đầu / tiếp tục ----------
  async function start(sessionId, mode, timer) {
    try {
      var settings = A.settings();
      var res = await db().from('words')
        .select('id, word_type, word, ipa, meaning, prep_kasus, example, example_vi, status, learn_seconds')
        .eq('session_id', sessionId).order('created_at', { ascending: true });
      if (res.error) throw res.error;
      if (!res.data.length) return A.say('home-msg', 'Phiên này chưa có từ nào.');

      var live = readLive();
      var resume = live && live.sessionId === sessionId;
      // Luôn dùng cài đặt hiện tại (có thể đã đổi trong lúc tạm dừng).
      S = { sessionId: sessionId, mode: mode || (resume && live.mode) || 'flex',
            timer: timer || (resume && live.timer) || 'dem_nguoc', words: res.data,
            perWord: settings.seconds_per_word || 300, index: 0, elapsed: 0, paused: false, doneSec: 0 };
      if (resume) {
        S.index = Math.min(live.index, res.data.length - 1);
        // Bản lưu cũ (trước khi có bấm giờ) chỉ có "remaining".
        S.elapsed = typeof live.elapsed === 'number' ? live.elapsed :
          typeof live.remaining === 'number' ? S.perWord - live.remaining : 0;
        // Siêu tập trung + đếm ngược: thời gian vẫn trôi khi đóng trang.
        // (Bấm giờ chủ động luôn dừng khi đóng trang, để không ghi khống thời gian.)
        var oldEnd = live.endAt; // bản lưu cũ
        // Chỉ tính thời gian trôi khi đóng trang nếu lúc đó đang Siêu tập trung + đếm ngược.
        var wasFocusCd = live.mode === 'focus' && (live.timer || 'dem_nguoc') === 'dem_nguoc';
        if (wasFocusCd && S.mode === 'focus' && S.timer === 'dem_nguoc') {
          if (live.startAt) S.elapsed = (Date.now() - live.startAt) / 1000;
          else if (oldEnd) S.elapsed = S.perWord - (oldEnd - Date.now()) / 1000;
        }
        if (S.timer === 'dem_nguoc') S.elapsed = Math.min(S.perWord, S.elapsed);
        S.elapsed = Math.max(0, S.elapsed);
        form = live.form || emptyForm();
      } else {
        // Bỏ qua các từ đã học xong (trường hợp mất bản lưu tạm trên trình duyệt).
        var firstNew = res.data.findIndex(function (w) { return w.status === 'moi'; });
        S.index = firstNew < 0 ? res.data.length : firstNew;
        S.elapsed = 0;
        form = emptyForm();
      }
      S.doneSec = res.data.slice(0, S.index).reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);
      if (S.index >= S.words.length) return finish();

      var up = await db().from('learn_sessions')
        .update({ status: 'dang_hoc', started_at: new Date().toISOString() })
        .eq('id', sessionId).is('started_at', null);
      if (up.error) throw up.error;
      var st = await db().from('learn_sessions').update({ status: 'dang_hoc', timer_mode: S.timer }).eq('id', sessionId);
      if (st.error) throw st.error;

      A.show('learn-view');
      var focus = S.mode === 'focus';
      $('learn-view').classList.toggle('focus-mode', focus);
      $('hdr-search').hidden = focus;
      $('learn-mode').textContent = '';
      $('learn-mode-txt').textContent = (focus ? 'Siêu tập trung' : 'Linh hoạt') + (isWatch() ? ' · bấm giờ' : ' · 5 phút/từ');
      $('next-btn').hidden = !isWatch();
      $('learn-mode').className = 'mode-badge ' + (focus ? 'focus' : 'flex');
      renderWord();
      run();
    } catch (e) {
      A.say('home-msg', A.err(e));
    }
  }

  // ---------- Đồng hồ ----------
  function run() {
    stop();
    S.paused = false;
    $('paused-box').hidden = true;
    $('learn-body').hidden = false;
    startAt = Date.now() - S.elapsed * 1000;
    tick = setInterval(onTick, 250);
    onTick();
  }
  function stop() { if (tick) clearInterval(tick); tick = null; }

  function onTick() {
    S.elapsed = Math.max(0, (Date.now() - startAt) / 1000);
    var fg = $('ring-fg');
    if (isWatch()) {
      // Đếm lên; vòng tròn chạy hết 1 vòng mỗi phút.
      $('timer-text').textContent = mmssDown(S.elapsed);
      $('timer-text').className = 'clock-pill watch';
      fg.style.strokeDashoffset = String(RING * (1 - (S.elapsed % 60) / 60));
      fg.classList.remove('low');
      fg.classList.add('watch');
      $('learn-left').textContent = 'cả phiên: ' + human(S.doneSec + S.elapsed);
      persist();
      return;
    }
    if (S.elapsed >= S.perWord) S.elapsed = S.perWord;
    var remaining = S.perWord - S.elapsed;
    $('timer-text').textContent = mmss(remaining);
    fg.classList.remove('watch');
    fg.style.strokeDashoffset = String(RING * (1 - remaining / S.perWord));
    fg.classList.toggle('low', remaining <= 30);
    $('timer-text').className = 'clock-pill' + (remaining <= 30 ? ' low' : '');
    var wordsLeft = S.words.length - S.index - 1;
    $('learn-left').textContent = 'còn khoảng ' + Math.ceil((wordsLeft * S.perWord + remaining) / 60) + ' phút';
    persist();
    if (remaining <= 0) { stop(); nextWord(); }
  }

  function pause() {
    if (!S || S.paused || S.mode === 'focus') return;
    stop();
    S.paused = true;
    persist();
    $('learn-body').hidden = true;
    $('paused-box').hidden = false;
  }

  // ---------- Hiển thị từ ----------
  function renderWord() {
    var w = S.words[S.index];
    $('learn-pos').textContent = 'Từ ' + (S.index + 1) + '/' + S.words.length;
    $('learn-bar').style.width = (S.index / S.words.length * 100) + '%';
    $('l-type').textContent = w.word_type || '—';
    $('l-type').className = 'learn-type ' + window.TWUi.tagClass(w.word_type);
    $('l-word').textContent = w.word;
    $('l-ipa').textContent = w.ipa || '';
    $('l-meaning').textContent = w.meaning;
    $('l-prep').textContent = w.prep_kasus || '';
    $('l-prep-row').hidden = !w.prep_kasus;
    $('l-ex').textContent = w.example || '';
    $('l-exvi').textContent = w.example_vi || '';
    $('learn-body').querySelector('.learn-card').classList.remove('hidden-de');
    paintHide(false);

    $('my-sentence').value = form.sentence;
    $('ai-check').value = form.ai;
    $('corrected').value = form.corrected;
    $('explanation').value = form.explanation;
    renderChoice();
    A.say('record-msg', '');
    $('result-sheet').hidden = true;
    $('check-note').textContent = '';
    nextArmed = false;
    A.say('next-msg', '');
    window.scrollTo(0, 0);
  }

  function renderChoice() {
    paintPeek();
    document.querySelectorAll('.choice-btn').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-res') === form.result);
    });
    $('wrong-box').hidden = form.result !== 'sai';
    $('code-chips').innerHTML = P.ERROR_CODES.map(function (c) {
      return '<button type="button" class="chip' + (form.codes.indexOf(c) >= 0 ? ' on' : '') + '" data-code="' + c + '">' + c + '</button>';
    }).join('');
  }

  // ---------- Nhập liệu ----------
  function markDirty() { form.saved = false; A.say('record-msg', ''); persist(); paintPeek(); }

  $('my-sentence').addEventListener('input', function () { form.sentence = this.value; markDirty(); });
  $('corrected').addEventListener('input', function () { form.corrected = this.value; markDirty(); });
  $('explanation').addEventListener('input', function () { form.explanation = this.value; markDirty(); });

  $('ai-check').addEventListener('input', function () {
    form.ai = this.value;
    markDirty();
    var r = P.parseResult(this.value);
    if (!r) { $('check-note').textContent = this.value.trim() ? 'Chưa thấy khối ###KETQUA### … ###ENDE###.' : ''; return; }
    if (r.result) form.result = r.result;
    form.corrected = r.corrected || '';
    form.explanation = r.explanation || '';
    form.codes = r.error_codes.slice();
    $('corrected').value = form.corrected;
    $('explanation').value = form.explanation;
    renderChoice();
    $('check-note').textContent = r.problems.length ? r.problems.join('. ') + '. Kiểm tra và chọn tay.' :
      'Đã đọc kết quả: ' + (r.result === 'dung' ? 'ĐÚNG' : 'SAI') + '. Chạm Ghi nhận để lưu.';
    persist();
  });

  document.querySelector('.choice').addEventListener('click', function (e) {
    var r = e.target.getAttribute('data-res');
    if (!r) return;
    form.result = r;
    renderChoice();
    markDirty();
  });
  $('code-chips').addEventListener('click', function (e) {
    var c = e.target.getAttribute('data-code');
    if (!c) return;
    var i = form.codes.indexOf(c);
    if (i >= 0) form.codes.splice(i, 1); else form.codes.push(c);
    renderChoice();
    markDirty();
  });

  $('copy-p2').onclick = async function () {
    var sent = $('my-sentence').value.trim();
    if (!sent) return A.say('record-msg', 'Viết câu của bạn trước rồi mới copy prompt.');
    var ok = await A.copyText(P.prompt2(S.words[S.index].word, sent));
    A.say('record-msg', ok ? 'Đã copy. Dán vào Gemini, rồi dán câu trả lời vào ô số 2.' : 'Không copy được, thử lại.', ok);
  };

  $('speak-word').onclick = function () { window.twSpeak(S.words[S.index].word.split(',')[0]); };
  $('speak-ex').onclick = function () { window.twSpeak(S.words[S.index].example, true); };
  $('toggle-hide').onclick = function () {
    var card = $('learn-body').querySelector('.learn-card');
    paintHide(card.classList.toggle('hidden-de'));
  };
  function paintHide(on) {
    var b = $('toggle-hide'), t = on ? 'Hiện lại tiếng Đức' : 'Che tiếng Đức để tự nhớ';
    b.innerHTML = window.TWIcon(on ? 'eye' : 'eye-off');
    b.setAttribute('aria-label', t); b.title = t;
  }

  // ---------- Sheet kết quả Gemini ----------
  var UI = window.TWUi;
  function openResult() { UI.openSheet($('result-sheet')); setTimeout(function () { if (!$('ai-check').value) $('ai-check').focus(); }, 350); }
  function closeResult() { UI.closeSheet($('result-sheet')); }
  UI.draggableSheet($('result-sheet'), closeResult);
  $('open-result').onclick = openResult;
  $('close-result').onclick = closeResult;
  $('paste-ai').onclick = async function () {
    try {
      var t = await navigator.clipboard.readText();
      if (!t) return;
      $('ai-check').value = t;
      $('ai-check').dispatchEvent(new Event('input'));
    } catch (e) { $('check-note').textContent = 'Trình duyệt không cho dán tự động. Chạm giữ vào ô trên rồi chọn Dán.'; }
  };
  function paintPeek() {
    var t;
    if (form.saved && form.result) t = 'Đã ghi nhận: ' + (form.result === 'dung' ? 'Đúng' : 'Sai' + (form.codes.length ? ' · ' + form.codes.join(', ') : ''));
    else if (form.result) t = 'Đã đọc: ' + (form.result === 'dung' ? 'Đúng' : 'Sai') + ' · chạm để Ghi nhận';
    else t = 'Chạm để dán kết quả và chấm Đúng / Sai';
    $('result-peek').textContent = t;
    $('result-peek').className = form.saved && form.result ? (form.result === 'dung' ? 'ok' : 'bad') : '';
  }
  $('pause-btn').onclick = pause;
  // Linh hoạt: ra menu = tạm dừng, trang chủ có nút "Học tiếp".
  $('menu-btn').onclick = function () {
    if (!S || S.mode === 'focus') return;
    stop(); S.paused = true; persist();
    A.home();
  };
  $('resume-btn').onclick = run;

  // ---------- Lưu ----------
  function sentenceRow(w) {
    var result = form.result || 'chua_cham';
    return {
      word_id: w.id, context: 'nap', sentence: form.sentence.trim(), result: result,
      corrected: result === 'sai' ? (form.corrected.trim() || null) : null,
      explanation: result === 'sai' ? (form.explanation.trim() || null) : null,
      error_codes: result === 'sai' ? form.codes : [],
      ai_raw: form.ai.trim() || null
    };
  }

  async function saveSentence() {
    var w = S.words[S.index];
    if (!form.sentence.trim()) return { skipped: true };
    var row = sentenceRow(w), res;
    if (form.sentenceId) res = await db().from('sentences').update(row).eq('id', form.sentenceId).select('id').single();
    else res = await db().from('sentences').insert(row).select('id').single();
    if (res.error) throw res.error;
    form.sentenceId = res.data.id;
    form.saved = true;
    persist();
    return { ok: true };
  }

  $('record-btn').onclick = async function () {
    if (!form.sentence.trim()) { closeResult(); return A.say('record-msg', 'Viết câu của bạn ở ô số 1 trước.'); }
    if (!form.result) return $('check-note').textContent = 'Chọn Đúng hoặc Sai trước.';
    if (form.result === 'sai' && !form.corrected.trim()) return $('check-note').textContent = 'Câu sai: nhập câu đúng trước khi ghi nhận.';
    var btn = this; btn.disabled = true;
    try {
      await saveSentence();
      UI.haptic(form.result === 'dung' ? 'ok' : 'bad');
      closeResult();
      paintPeek();
      UI.toast('Đã ghi nhận · ' + (isWatch() ? 'ôn tiếp đến khi thuộc' : 'ôn tiếp đến hết giờ'));
    } catch (e) { $('check-note').textContent = A.err(e); }
    finally { btn.disabled = false; }
  };

  // Bấm giờ chủ động: người học tự sang từ sau.
  $('next-btn').onclick = function () {
    if (!S || !isWatch() || busy) return;
    if (!form.saved && !nextArmed) {
      nextArmed = true;
      return A.say('next-msg', form.sentence.trim() ?
        'Câu của từ này chưa được Ghi nhận (sẽ lưu là "chưa chấm"). Bấm lần nữa để vẫn sang từ sau.' :
        'Bạn chưa đặt câu cho từ này. Bấm lần nữa để vẫn sang từ sau.');
    }
    stop();
    nextWord();
  };

  // ---------- Chuyển từ ----------
  async function nextWord() {
    if (busy) return;
    busy = true;
    var w = S.words[S.index];
    var spent = Math.round(S.timer === 'dem_nguoc' ? Math.min(S.perWord, S.elapsed) : S.elapsed);
    try {
      if (!form.saved) await saveSentence(); // tự lưu phần đang làm dở (chưa chấm nếu chưa chọn)
      var up = await db().from('words').update({ status: 'dang_hoc', due_date: localDate(1), learn_seconds: spent }).eq('id', w.id);
      if (up.error) throw up.error;
    } catch (e) {
      // Không chặn đồng hồ: báo lỗi nhưng vẫn sang từ sau.
      console.error(e);
    } finally { busy = false; }
    w.learn_seconds = spent;
    S.doneSec += spent;
    S.index += 1;
    S.elapsed = 0;
    form = emptyForm();
    persist();
    if (S.index >= S.words.length) return finish();
    renderWord();
    run();
  }

  async function finish() {
    stop();
    clearLive();
    try {
      var total = S.words.reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);
      var up = await db().from('learn_sessions')
        .update({ status: 'xong', ended_at: new Date().toISOString(), total_seconds: total }).eq('id', S.sessionId);
      if (up.error) throw up.error;
      var timed = S.words.filter(function (w) { return w.learn_seconds != null; });
      $('sum-time').innerHTML = 'Thời gian học: <b>' + human(total) + '</b>' +
        (timed.length ? ' · trung bình ' + human(total / timed.length) + '/từ' : '') +
        ' <span class="muted">(' + (S.timer === 'bam_gio' ? 'bấm giờ chủ động' : 'đếm ngược 5 phút') + ')</span>';
      var ids = S.words.map(function (w) { return w.id; });
      var res = await db().from('sentences').select('word_id, result, error_codes').in('word_id', ids).eq('context', 'nap');
      if (res.error) throw res.error;
      var byWord = {}, ok = 0, bad = 0, codes = {};
      res.data.forEach(function (r) {
        byWord[r.word_id] = r.result;
        if (r.result === 'dung') ok++; else if (r.result === 'sai') bad++;
        (r.error_codes || []).forEach(function (c) { codes[c] = (codes[c] || 0) + 1; });
      });
      $('sum-ok').textContent = ok;
      $('sum-bad').textContent = bad;
      $('sum-none').textContent = S.words.length - ok - bad;
      var codeTxt = Object.keys(codes).sort(function (a, b) { return codes[b] - codes[a]; })
        .map(function (c) { return c + ' ×' + codes[c]; }).join(' · ');
      $('sum-codes').textContent = codeTxt ? 'Lỗi trong phiên: ' + codeTxt : '';
      $('sum-list').className = 'list';
      $('sum-list').innerHTML = S.words.map(function (w) {
        var r = byWord[w.id];
        var col = r === 'dung' ? 'var(--ok)' : r === 'sai' ? 'var(--bad)' : 'var(--muted)';
        return '<li class="li" style="cursor:default"><span class="dot" style="background:' + col + '"></span><span class="li-t"><b>' + A.esc(w.word) + '</b><small>' + A.esc(w.meaning) +
          (r ? '' : ' · chưa chấm') + '</small></span>' +
          (w.learn_seconds != null ? '<span class="muted small mono">' + mmssDown(w.learn_seconds) + '</span>' : '') + '</li>';
      }).join('');
      A.show('summary-view');
    } catch (e) {
      await A.home();
      A.say('home-msg', A.err(e));
    }
  }

  $('sum-home').onclick = function () { A.home(); };

  // Rời trang khi đang học: tự tạm dừng (đồng hồ không chạy khi trang đóng).
  // Linh hoạt: đóng trang = tạm dừng. Siêu tập trung: giữ mốc kết thúc, thời gian vẫn trôi.
  window.addEventListener('pagehide', function () {
    if (!S || !tick) return;
    if (S.mode === 'focus' && !isWatch()) { persist(); return; }
    stop(); S.paused = true; persist();
  });

  window.addEventListener('beforeunload', function (e) {
    if (S && tick && S.mode === 'focus') { e.preventDefault(); e.returnValue = ''; }
  });

  window.TWLearn = { start: start, pause: pause };
})();
