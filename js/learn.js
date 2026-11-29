// Phiên nạp từ: mỗi từ đúng 5 phút, hết giờ tự chuyển sang từ sau (bước 5).
(function () {
  'use strict';
  var P = window.TWPrompts, A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var LIVE_KEY = 'tw_live_session';
  var RING = 339.3; // chu vi vòng tròn r=54

  var S = null; // { sessionId, mode:'flex'|'focus', words[], index, remaining, perWord, paused }
  var form = null; // trạng thái ô nhập của từ hiện tại
  var tick = null, endAt = 0;

  function db() { return A.db(); }
  function localDate(offsetDays) {
    var d = new Date(); d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function mmss(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }

  function persist() {
    if (!S) return;
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify({
        sessionId: S.sessionId, mode: S.mode, index: S.index, remaining: S.remaining,
        endAt: tick ? endAt : null, form: form
      }));
    } catch (e) {}
  }
  function readLive() { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { return null; } }
  function clearLive() { try { localStorage.removeItem(LIVE_KEY); } catch (e) {} }

  function emptyForm() {
    return { sentence: '', ai: '', result: '', corrected: '', explanation: '', codes: [], sentenceId: null, saved: false };
  }

  // ---------- Bắt đầu / tiếp tục ----------
  async function start(sessionId, mode) {
    try {
      var settings = A.settings();
      var res = await db().from('words')
        .select('id, word_type, word, ipa, meaning, prep_kasus, example, example_vi, status')
        .eq('session_id', sessionId).order('created_at', { ascending: true });
      if (res.error) throw res.error;
      if (!res.data.length) return A.say('home-msg', 'Phiên này chưa có từ nào.');

      var live = readLive();
      var resume = live && live.sessionId === sessionId;
      S = { sessionId: sessionId, mode: (resume && live.mode) || mode || 'flex', words: res.data,
            perWord: settings.seconds_per_word || 300, index: 0, remaining: 0, paused: false };
      if (resume) {
        S.index = Math.min(live.index, res.data.length - 1);
        S.remaining = live.remaining;
        // Siêu tập trung: thời gian vẫn trôi khi đóng trang.
        if (S.mode === 'focus' && live.endAt) S.remaining = Math.max(0, (live.endAt - Date.now()) / 1000);
        form = live.form || emptyForm();
      } else {
        // Bỏ qua các từ đã học xong (trường hợp mất bản lưu tạm trên trình duyệt).
        var firstNew = res.data.findIndex(function (w) { return w.status === 'moi'; });
        S.index = firstNew < 0 ? res.data.length : firstNew;
        S.remaining = S.perWord;
        form = emptyForm();
      }
      if (S.index >= S.words.length) return finish();

      var up = await db().from('learn_sessions')
        .update({ status: 'dang_hoc', started_at: new Date().toISOString() })
        .eq('id', sessionId).is('started_at', null);
      if (up.error) throw up.error;
      var st = await db().from('learn_sessions').update({ status: 'dang_hoc' }).eq('id', sessionId);
      if (st.error) throw st.error;

      A.show('learn-view');
      var focus = S.mode === 'focus';
      $('learn-view').classList.toggle('focus-mode', focus);
      $('hdr-search').hidden = focus;
      $('learn-mode').textContent = focus ? '🔥 Siêu tập trung' : 'Linh hoạt';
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
    endAt = Date.now() + S.remaining * 1000;
    tick = setInterval(onTick, 250);
    onTick();
  }
  function stop() { if (tick) clearInterval(tick); tick = null; }

  function onTick() {
    S.remaining = Math.max(0, (endAt - Date.now()) / 1000);
    $('timer-text').textContent = mmss(S.remaining);
    var fg = $('ring-fg');
    fg.style.strokeDashoffset = String(RING * (1 - S.remaining / S.perWord));
    fg.classList.toggle('low', S.remaining <= 30);
    var wordsLeft = S.words.length - S.index - 1;
    $('learn-left').textContent = 'còn khoảng ' + Math.ceil((wordsLeft * S.perWord + S.remaining) / 60) + ' phút';
    persist();
    if (S.remaining <= 0) { stop(); nextWord(); }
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
    $('l-word').textContent = w.word;
    $('l-ipa').textContent = w.ipa || '';
    $('l-meaning').textContent = w.meaning;
    $('l-prep').textContent = w.prep_kasus ? 'Giới từ + Kasus: ' + w.prep_kasus : '';
    $('l-ex').textContent = w.example || '';
    $('l-exvi').textContent = w.example_vi || '';
    $('learn-body').querySelector('.learn-card').classList.remove('hidden-de');
    $('toggle-hide').textContent = '🙈 Che tiếng Đức để tự nhớ';

    $('my-sentence').value = form.sentence;
    $('ai-check').value = form.ai;
    $('corrected').value = form.corrected;
    $('explanation').value = form.explanation;
    renderChoice();
    A.say('record-msg', form.saved ? 'Đã ghi nhận ✓' : '', true);
    $('check-note').textContent = '';
    window.scrollTo(0, 0);
  }

  function renderChoice() {
    document.querySelectorAll('.choice-btn').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-res') === form.result);
    });
    $('wrong-box').hidden = form.result !== 'sai';
    $('code-chips').innerHTML = P.ERROR_CODES.map(function (c) {
      return '<button type="button" class="chip' + (form.codes.indexOf(c) >= 0 ? ' on' : '') + '" data-code="' + c + '">' + c + '</button>';
    }).join('');
  }

  // ---------- Nhập liệu ----------
  function markDirty() { form.saved = false; A.say('record-msg', ''); persist(); }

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
    $('check-note').textContent = r.problems.length ? '⚠️ ' + r.problems.join('. ') + '. Kiểm tra và chọn tay.' :
      'Đã đọc kết quả: ' + (r.result === 'dung' ? 'ĐÚNG' : 'SAI') + '. Bấm Ghi nhận để lưu.';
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
    var on = card.classList.toggle('hidden-de');
    this.textContent = on ? '👁 Hiện lại tiếng Đức' : '🙈 Che tiếng Đức để tự nhớ';
  };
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
    if (!form.sentence.trim()) return A.say('record-msg', 'Chưa có câu để ghi nhận.');
    if (!form.result) return A.say('record-msg', 'Chọn Đúng hoặc Sai trước.');
    if (form.result === 'sai' && !form.corrected.trim()) return A.say('record-msg', 'Câu sai: nhập câu đúng trước khi ghi nhận.');
    var btn = this; btn.disabled = true;
    try {
      await saveSentence();
      A.say('record-msg', 'Đã ghi nhận ✓ (' + (form.result === 'dung' ? 'pha Đúng' : 'pha Sai') + '). Tiếp tục ôn từ này đến hết giờ.', true);
    } catch (e) { A.say('record-msg', A.err(e)); }
    finally { btn.disabled = false; }
  };

  // ---------- Chuyển từ ----------
  async function nextWord() {
    var w = S.words[S.index];
    try {
      if (!form.saved) await saveSentence(); // tự lưu phần đang làm dở (chưa chấm nếu chưa chọn)
      var up = await db().from('words').update({ status: 'dang_hoc', due_date: localDate(1) }).eq('id', w.id);
      if (up.error) throw up.error;
    } catch (e) {
      // Không chặn đồng hồ: báo lỗi nhưng vẫn sang từ sau.
      console.error(e);
    }
    S.index += 1;
    S.remaining = S.perWord;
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
      var up = await db().from('learn_sessions').update({ status: 'xong', ended_at: new Date().toISOString() }).eq('id', S.sessionId);
      if (up.error) throw up.error;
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
      $('sum-list').innerHTML = S.words.map(function (w) {
        var r = byWord[w.id];
        var icon = r === 'dung' ? '✅' : r === 'sai' ? '❌' : '⏳';
        return '<li>' + icon + ' <b>' + A.esc(w.word) + '</b> – ' + A.esc(w.meaning) + '</li>';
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
    if (S.mode === 'focus') { persist(); return; }
    stop(); S.paused = true; persist();
  });

  window.addEventListener('beforeunload', function (e) {
    if (S && tick && S.mode === 'focus') { e.preventDefault(); e.returnValue = ''; }
  });

  window.TWLearn = { start: start, pause: pause };
})();
