// Phiên học từ trong túi hạt giống.
//  - Túi hạt giống = các từ đã chuẩn bị nhưng chưa được ghi nhận câu (words.status = 'moi').
//  - Bắt đầu học: gom toàn bộ túi hạt giống (từ cũ trước) vào phiên đang học (hoặc phiên mới).
//  - Một từ chỉ vào Kho từ (status 'dang_hoc', ôn từ ngày mai) khi câu của bạn đã được chấm Đúng/Sai và Ghi nhận.
//  - Được bỏ qua từ, từ đó quay lại túi hạt giống.
//  - Đồng hồ đếm lên, chỉ chạy khi trang mở và có thao tác trong 2 phút (TWActive).
//    Ghi: words.learn_seconds (cộng dồn) và learn_sessions.total_seconds (cả phiên).
(function () {
  'use strict';
  var P = window.TWPrompts, A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var LIVE_KEY = 'tw_live_session';
  var RING = 339.3; // chu vi vòng tròn r=54

  // S = { sessionId, words[], index, elapsed, paused, doneSec, skipped{} }
  var S = null;
  var form = null; // trạng thái ô nhập của từ hiện tại
  var tick = null, busy = false, nextArmed = false;

  function db() { return A.db(); }
  function localDate(offsetDays) {
    var d = new Date(); d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function mmssDown(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  // "12 phút 5 giây", "45 giây", "1 giờ 3 phút"
  function human(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
    if (h) return h + ' giờ ' + m + ' phút';
    if (m) return m + ' phút' + (x ? ' ' + x + ' giây' : '');
    return x + ' giây';
  }
  function cur() { return S.words[S.index]; }

  function persist() {
    if (!S) return;
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify({
        sessionId: S.sessionId, wordId: cur() ? cur().id : null, elapsed: S.elapsed,
        skipped: Object.keys(S.skipped), form: form
      }));
    } catch (e) {}
  }
  function readLive() { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch (e) { return null; } }
  function clearLive() { try { localStorage.removeItem(LIVE_KEY); } catch (e) {} }

  function emptyForm() {
    return { sentence: '', ai: '', result: '', corrected: '', explanation: '', codes: [], sentenceId: null, saved: false };
  }

  // Tìm phiên đang học dở (mới nhất) hoặc tạo phiên mới, rồi gom cả túi hạt giống vào đó.
  // Các phiên cũ khác: không còn từ thì xoá, còn từ đã học thì đóng lại (xong).
  async function openSession() {
    var r = await db().from('learn_sessions').select('id, status, created_at, total_seconds')
      .in('status', ['chuan_bi', 'dang_hoc']).order('created_at', { ascending: false });
    if (r.error) throw r.error;
    var going = r.data.filter(function (s) { return s.status === 'dang_hoc'; })[0];
    var sid;
    if (going) sid = going.id;
    else {
      var ins = await db().from('learn_sessions').insert({ status: 'dang_hoc', started_at: new Date().toISOString(), timer_mode: 'bam_gio' })
        .select('id').single();
      if (ins.error) throw ins.error;
      sid = ins.data.id;
    }
    var mv = await db().from('words').update({ session_id: sid }).eq('status', 'moi');
    if (mv.error) throw mv.error;
    var others = r.data.filter(function (s) { return s.id !== sid; });
    for (var i = 0; i < others.length; i++) {
      var o = others[i];
      var ws = await db().from('words').select('learn_seconds').eq('session_id', o.id);
      if (ws.error) throw ws.error;
      if (!ws.data.length) { await db().from('learn_sessions').delete().eq('id', o.id); continue; }
      var sum = ws.data.reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);
      await db().from('learn_sessions').update({ status: 'xong', ended_at: new Date().toISOString(),
        total_seconds: o.total_seconds == null ? sum : o.total_seconds }).eq('id', o.id);
    }
    return sid;
  }

  // ---------- Bắt đầu / tiếp tục ----------
  // most: số hạt muốn gieo lần này (bỏ trống = cả túi). Từ đang viết dở luôn được giữ lại.
  async function start(most) {
    if (busy) return;
    busy = true;
    try {
      var sid = await openSession();
      var res = await db().from('words')
        .select('id, word_type, word, ipa, meaning, prep_kasus, example, example_vi, suggest_vi, status, learn_seconds, created_at, photo_path')
        .eq('session_id', sid).order('created_at', { ascending: true });
      if (res.error) throw res.error;
      var sess = await db().from('learn_sessions').select('total_seconds').eq('id', sid).single();
      if (sess.error) throw sess.error;
      var learnedSec = res.data.filter(function (w) { return w.status !== 'moi'; })
        .reduce(function (a, w) { return a + (w.learn_seconds || 0); }, 0);

      var live = readLive();
      if (live && live.sessionId !== sid) live = null;
      var skipped = {};
      ((live && live.skipped) || []).forEach(function (id) { skipped[id] = 1; });
      var queue = res.data.filter(function (w) { return w.status === 'moi' && !skipped[w.id]; });
      if (!queue.length) {
        busy = false;
        if (!res.data.some(function (w) { return w.status === 'moi'; })) {
          // Phiên không còn từ nào chờ: đóng phiên (hoặc xoá nếu rỗng).
          if (res.data.length) await db().from('learn_sessions').update({ status: 'xong', ended_at: new Date().toISOString(), total_seconds: sess.data.total_seconds == null ? learnedSec : sess.data.total_seconds }).eq('id', sid);
          else await db().from('learn_sessions').delete().eq('id', sid);
          clearLive();
          return A.say('home-msg', 'Túi hạt giống đang trống. Hãy chuẩn bị từ mới trước.');
        }
        skipped = {}; // đã bỏ qua hết: học lại các từ đã bỏ qua
        queue = res.data.filter(function (w) { return w.status === 'moi'; });
      }
      if (most > 0 && queue.length > most) {
        var half = queue.filter(function (w) { return live && w.id === live.wordId; });
        queue = half.concat(queue.filter(function (w) { return half.indexOf(w) < 0; })).slice(0, most);
      }
      S = { sessionId: sid, words: queue, index: 0, elapsed: 0,
            paused: false, skipped: skipped,
            doneSec: sess.data.total_seconds == null ? learnedSec : sess.data.total_seconds };
      form = emptyForm();
      if (live && live.wordId) {
        var at = queue.findIndex(function (w) { return w.id === live.wordId; });
        if (at >= 0) {
          S.index = at;
          S.elapsed = Math.max(0, +live.elapsed || 0);
          form = live.form || emptyForm();
        }
      }

      A.show('learn-view');
      $('next-btn').hidden = false;
      busy = false;
      loadAsks();
      renderWord();
      run();
    } catch (e) {
      busy = false;
      A.say('home-msg', A.err(e));
    }
  }

  // ---------- Đồng hồ (đếm lên, chỉ khi đang thao tác) ----------
  function run() {
    stop();
    S.paused = false;
    $('paused-box').hidden = true;
    $('learn-body').hidden = false;
    window.TWActive.touch();
    tick = setInterval(onTick, 1000);
    paintClock(true);
  }
  function stop() { if (tick) clearInterval(tick); tick = null; }

  function onTick() {
    var on = window.TWActive.isActive();
    if (on) S.elapsed += 1;
    paintClock(on);
    persist();
  }
  function paintClock(on) {
    var fg = $('ring-fg');
    $('timer-text').textContent = mmssDown(S.elapsed);
    $('timer-text').className = 'clock-pill watch' + (on ? '' : ' idle');
    fg.style.strokeDashoffset = String(RING * (1 - (S.elapsed % 60) / 60));
    fg.classList.remove('low');
    fg.classList.add('watch');
    $('learn-left').textContent = on ? 'cả phiên: ' + human(S.doneSec + S.elapsed) : 'đồng hồ dừng vì 2 phút không thao tác';
  }

  function pause() {
    if (!S || S.paused) return;
    stop();
    S.paused = true;
    persist();
    $('learn-body').hidden = true;
    $('paused-box').hidden = false;
  }

  // ---------- Hai cách đặt câu ----------
  // 'goi_y': viết lại một câu tiếng Việt bằng tiếng Đức. Câu lấy từ AI (Prompt 1) và từ Kho Tageswort; từ chưa có gợi ý thì chỉ tự đặt.
  // 'rieng' (mặc định): tự viết câu của mình. App nhớ lựa chọn trên máy này. 
  // Tự đặt: AI chấm (Prompt 2). Gợi ý của kho có sẵn câu mẫu: app tự so, đúng thì vào thẳng Kho từ; khác thì sửa lại hoặc vẫn nhờ AI.
  var ASK = 'tw_ask', askAt = 0, store = {};
  function askMode() { try { return localStorage.getItem(ASK) === 'goi_y' ? 'goi_y' : 'rieng'; } catch (e) { return 'rieng'; } }
  function asks(w) {
    var own = window.TWPrompts.unpackSuggest(w.suggest_vi);
    return (store[w.id] || []).map(function (x) { return { sentence: x.vi, hints: x.hints || [], de: x.de || [] }; }).concat(own.sentence ? [own] : []);
  }
  function askNow(w) { var l = asks(w); return l.length ? l[askAt % l.length] : null; }
  function suggestion(w) { var a = askMode() === 'goi_y' && askNow(w); return a ? a.sentence : ''; } // câu đang được giao để dịch
  function loadAsks() {
    var my = S; store = {};
    window.TWSeed.suggests(S.words).then(function (got) { if (S !== my) return; store = got; paintAsk(); }).catch(function () { /* mất mạng: vẫn tự đặt câu được */ });
  }
  function paintAsk() {
    var w = S && S.words[S.index]; if (!w) return;
    var n = asks(w).length, a = askNow(w), on = !!a && askMode() === 'goi_y';
    $('l-ask-soon').hidden = !!a; // từ chưa có gợi ý: nút vẫn hiện, ghi "Sắp có"
    $('l-ask').querySelectorAll('button').forEach(function (b) { var me = b.getAttribute('data-ask') === (on ? 'goi_y' : 'rieng'); b.classList.toggle('soon', !a && !me); b.classList.toggle('on', me); b.setAttribute('aria-pressed', me); });
    $('l-suggest').hidden = !on;
    var self = on && a.de && a.de.length && !form.viaAi; // app tự so, không cần AI
    ['learn-guide', 'l-lv', 'copy-p2', 'open-result'].forEach(function (id) { $(id).hidden = !!self; });
    $('l-check').hidden = !self || recorded(); $('l-judge').innerHTML = '';
    if (on) {
      $('l-suggest-t').textContent = a.sentence;
      $('l-hints').hidden = !a.hints.length;
      $('l-hints').innerHTML = a.hints.map(function (h) { var d = document.createElement('li'); d.textContent = h; return d.outerHTML; }).join('');
      $('l-ask-next').hidden = n < 2 || recorded(); $('l-ask-n').textContent = 'Gợi ý khác (' + (askAt % n + 1) + '/' + n + ')';
    }
    $('my-sentence').placeholder = on ? 'Viết câu tiếng Đức của bạn' : 'Viết xuống tất cả những gì bạn nghĩ về từ này để thành 1 câu hoàn chỉnh. Đừng sợ sai bạn nhé. Sai thì sửa mới nhớ lâu được!';
    $('my-sentence').rows = on ? 2 : innerWidth < 360 ? 6 : innerWidth < 600 ? 5 : 3; // đủ chỗ cho lời nhắn dài
  }
  $('l-ask').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ask]'); if (!b) return;
    if (b.getAttribute('data-ask') === 'goi_y' && !askNow(cur())) return UI.toast('Từ này chưa có gợi ý. Bạn tự đặt câu nhé');
    try { localStorage.setItem(ASK, b.getAttribute('data-ask')); } catch (x) { /* bộ nhớ máy đầy: không đổi được */ }
    paintAsk();
  });
  $('l-ask-next').onclick = function () { askAt++; form.viaAi = false; persist(); paintAsk(); };
  $('l-check').onclick = async function () {
    var a = askNow(cur()), mine = $('my-sentence').value.trim(), btn = this;
    if (!mine) return A.say('record-msg', 'Viết câu của bạn trước rồi mới kiểm tra.');
    A.say('record-msg', '');
    var hit = a.de.filter(function (d) { return P.sameSentence(d, mine); })[0];
    if (!hit) {
      $('l-judge').innerHTML = '<div class="l-j"><small>Một cách nói đúng là</small><b lang="de">' + A.esc(a.de[0]) + '</b><p class="small">Câu của bạn khác câu này. Bạn sửa lại rồi kiểm tra lần nữa nhé.</p><button type="button" class="link small" id="l-via-ai">Câu của bạn vẫn đúng? Nhờ AI chấm</button></div>';
      $('l-via-ai').onclick = function () { form.viaAi = true; persist(); paintAsk(); paintGuide(); };
      $('l-judge').scrollIntoView({ block: 'center' });
      return UI.haptic('bad');
    }
    btn.disabled = true;
    try {
      form.sentence = hit; clearGrade(); form.ai = ''; form.result = 'dung'; $('my-sentence').value = hit; $('ai-check').value = '';
      await record();
      btn.hidden = $('l-ask-next').hidden = true;
      $('l-judge').innerHTML = '<div class="l-j ok"><b>Đúng rồi!</b><p class="small">' + (mine.replace(/[.!?]+$/, '') === hit.replace(/[.!?]+$/, '') ? 'Từ này đã vào Kho từ của bạn.' : 'Từ này đã vào Kho từ. Bạn nhớ chữ hoa và dấu câu như câu trên nhé.') + '</p></div>';
    } catch (e) { form.result = ''; persist(); A.say('record-msg', A.err(e)); }
    btn.disabled = false;
  };

  // ---------- Hiển thị từ ----------
  function renderWord() {
    var w = S.words[S.index];
    $('learn-pos').textContent = 'Từ ' + (S.index + 1) + '/' + S.words.length;
    $('learn-bar').style.width = (S.index / S.words.length * 100) + '%';
    $('l-type').textContent = w.word_type || '—';
    $('l-type').className = 'learn-type ' + window.TWUi.tagClass(w.word_type);
    $('l-photo').hidden = !w.photo_path; $('l-photo').innerHTML = w.photo_path ? window.TWPhoto.big(w.photo_path, w.meaning) : '';
    $('l-word').textContent = w.word;
    $('l-ipa').textContent = w.ipa || '';
    $('l-meaning').textContent = w.meaning;
    $('l-prep').textContent = w.prep_kasus || '';
    $('l-prep-row').hidden = !w.prep_kasus;
    $('l-ex').textContent = w.example || '';
    $('l-exvi').textContent = w.example_vi || '';
    askAt = 0; paintAsk();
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

  // Đổi câu thì kết quả chấm của câu cũ không còn đúng nữa: xoá đi để chấm lại.
  $('my-sentence').addEventListener('input', function () {
    var had = form.result || form.ai, changed = !P.sameSentence(form.sentence, this.value);
    form.sentence = this.value; form.copied = false;
    if (had && changed) { clearGrade(); $('ai-check').value = form.ai = ''; $('check-note').textContent = ''; }
    markDirty();
    if (had && changed) { paintAsk(); A.say('record-msg', 'Câu đã đổi nên kết quả cũ được xoá. ' + ($('l-check').hidden ? 'Copy Prompt 2 để chấm lại câu này.' : 'Bấm Kiểm tra câu lần nữa.')); }
  });
  function clearGrade() {
    form.result = ''; form.corrected = ''; form.explanation = ''; form.codes = [];
    $('corrected').value = ''; $('explanation').value = '';
    renderChoice();
  }
  $('corrected').addEventListener('input', function () { form.corrected = this.value; markDirty(); });
  $('explanation').addEventListener('input', function () { form.explanation = this.value; markDirty(); });

  $('ai-check').addEventListener('input', function () {
    form.ai = this.value;
    markDirty();
    var r = P.parseResult(this.value, { word: cur().word, sentence: form.sentence });
    if (!r) { $('check-note').textContent = this.value.trim() ? 'Chưa thấy khối ###KETQUA### … ###ENDE###.' : ''; return; }
    if (r.mismatch) { clearGrade(); $('check-note').textContent = r.mismatch; persist(); return; }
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
    var ok = await A.copyText(P.prompt2(S.words[S.index].word, sent, { lv: window.TWLevel.get(), meaning: S.words[S.index].meaning, suggest: suggestion(S.words[S.index]) }));
    A.say('record-msg', ok ? 'Đã copy. Dán vào AI, rồi dán câu trả lời vào ô số 2.' : 'Không copy được, thử lại.', ok);
    if (ok) { form.copied = true; persist(); paintGuide(); }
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
  // Hướng dẫn từng bước: làm sáng ô cần bấm tiếp theo.
  // 0 viết câu → 1 copy prompt → 2 dán kết quả Gemini → 3 ghi nhận → 4 sang từ tiếp theo.
  function guideStage() {
    if (!form) return 0;
    if (recorded()) return 4;
    if (form.result) return 3;
    if (form.copied || (form.ai || '').trim()) return 2;
    if ((form.sentence || '').trim()) return 1;
    return 0;
  }
  function paintGuide() {
    var g = guideStage();
    document.querySelectorAll('#learn-guide [data-g]').forEach(function (el) {
      var i = +el.getAttribute('data-g');
      el.className = i < g ? 'done' : i === g ? 'cur' : '';
      el.querySelector('i').textContent = i < g ? '✓' : String(i + 1);
    });
    var on = { 'my-sentence': g === 0, 'copy-p2': g === 1, 'open-result': g === 2 || g === 3, 'paste-ai': g === 2, 'record-btn': g === 3, 'next-btn': g === 4 };
    Object.keys(on).forEach(function (id) { if ($(id)) $(id).classList.toggle('hl', on[id]); });
    $('paste-ai').classList.toggle('gold', g === 2);
    $('paste-ai').classList.toggle('soft', g !== 2);
  }
  function paintPeek() {
    paintGuide();
    var t;
    if (form.saved && form.result) t = 'Đã ghi nhận: ' + (form.result === 'dung' ? 'Đúng' : 'Sai' + (form.codes.length ? ' · ' + form.codes.join(', ') : ''));
    else if (form.result) t = 'Đã đọc: ' + (form.result === 'dung' ? 'Đúng' : 'Sai') + ' · chạm để Ghi nhận';
    else t = 'Chạm để dán kết quả và chấm Đúng / Sai';
    $('result-peek').textContent = t;
    $('result-peek').className = form.saved && form.result ? (form.result === 'dung' ? 'ok' : 'bad') : '';
  }
  $('pause-btn').onclick = pause;
  // Ra menu = tạm dừng, trang chủ có nút "Học tiếp".
  $('menu-btn').onclick = function () {
    if (!S) return;
    stop(); S.paused = true; persist();
    A.home();
  };
  $('resume-btn').onclick = run;

  // ---------- Lưu ----------
  function aiFits() { var r = P.parseResult(form.ai, { word: cur().word, sentence: form.sentence }); return !(r && r.mismatch); }
  function sentenceRow(w) {
    var result = form.result || 'chua_cham';
    return {
      word_id: w.id, context: 'nap', sentence: form.sentence.trim(), result: result,
      corrected: result === 'sai' ? (form.corrected.trim() || null) : null,
      explanation: result === 'sai' ? (form.explanation.trim() || null) : null,
      error_codes: result === 'sai' ? form.codes : [],
      ai_raw: aiFits() ? form.ai.trim() || null : null
    };
  }

  async function saveSentence() {
    var w = cur();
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
  function recorded() { return form.saved && (form.result === 'dung' || form.result === 'sai'); }

  // Ghi nhận câu đã chấm = từ vào Kho từ (ôn từ ngày mai).
  async function record() {
    await saveSentence();
    var w = cur();
    if (w.status === 'moi') {
      var up = await db().from('words').update({ status: 'dang_hoc', due_date: localDate(1) }).eq('id', w.id);
      if (up.error) throw up.error;
      w.status = 'dang_hoc';
    }
    UI.haptic(form.result === 'dung' ? 'ok' : 'bad');
    paintPeek();
    UI.toast('Đã gieo hạt này');
  }
  $('record-btn').onclick = async function () {
    if (!form.sentence.trim()) { closeResult(); return A.say('record-msg', 'Viết câu của bạn ở ô số 1 trước.'); }
    if (!form.result) return $('check-note').textContent = 'Chọn Đúng hoặc Sai trước.';
    if (form.result === 'sai' && !form.corrected.trim()) return $('check-note').textContent = 'Câu sai: nhập câu đúng trước khi ghi nhận.';
    var btn = this; btn.disabled = true;
    try { await record(); closeResult(); } catch (e) { $('check-note').textContent = A.err(e); }
    finally { btn.disabled = false; }
  };

  // Sang từ sau. Chưa ghi nhận: hỏi lại một lần rồi để từ ở túi hạt giống.
  $('next-btn').onclick = function () {
    if (!S || busy) return;
    if (!recorded()) {
      if (!nextArmed) {
        nextArmed = true;
        return A.say('next-msg', cur().status !== 'moi' ? 'Câu vừa sửa chưa được chấm. Bấm lần nữa để sang từ sau và giữ câu đã ghi nhận trước đó.' : 'Từ này chưa được ghi nhận câu nên sẽ quay lại túi hạt giống, chưa vào Kho từ. Bấm lần nữa để vẫn sang từ sau.');
      }
    }
    nextWord();
  };

  // ---------- Chuyển từ ----------
  async function nextWord() {
    if (busy) return;
    busy = true;
    stop();
    var w = cur(), spent = Math.round(S.elapsed);
    var ok = recorded() || w.status !== 'moi'; // từ đã vào Kho từ: sửa câu mà chưa chấm lại thì giữ câu đã ghi nhận
    try {
      if (!ok && form.sentence.trim() && !form.saved) await saveSentence(); // giữ câu viết dở (chưa chấm)
      var upd = { learn_seconds: (w.learn_seconds || 0) + spent };
      var up = await db().from('words').update(upd).eq('id', w.id);
      if (up.error) throw up.error;
      w.learn_seconds = upd.learn_seconds;
      S.doneSec += spent;
      var st = await db().from('learn_sessions').update({ total_seconds: S.doneSec }).eq('id', S.sessionId);
      if (st.error) throw st.error;
    } catch (e) {
      console.error(e); // không chặn: vẫn sang từ sau
    } finally { busy = false; }
    if (!ok) S.skipped[w.id] = 1;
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
      var ids = S.words.map(function (w) { return w.id; });
      var fresh = await db().from('words').select('id, status').in('id', ids);
      if (fresh.error) throw fresh.error;
      var stat = {};
      fresh.data.forEach(function (x) { stat[x.id] = x.status; });
      var left = await db().from('words').select('id', { count: 'exact', head: true }).eq('status', 'moi');
      if (left.error) throw left.error;
      var up = await db().from('learn_sessions')
        .update({ status: 'xong', ended_at: new Date().toISOString(), total_seconds: S.doneSec }).eq('id', S.sessionId);
      if (up.error) throw up.error;
      // Từ chưa ghi nhận ra khỏi phiên này, chờ phiên sau.
      var back = ids.filter(function (id) { return stat[id] === 'moi'; });
      await db().from('words').update({ session_id: null }).eq('session_id', S.sessionId).eq('status', 'moi');

      var res = await db().from('sentences').select('id, word_id, sentence, result, corrected, explanation, error_codes').in('word_id', ids).eq('context', 'nap').order('created_at', { ascending: true });
      if (res.error) throw res.error;
      var LB = window.TWErrors.LABEL, sentOf = {}, byWord = {}, okN = 0, bad = 0, codes = {};
      res.data.forEach(function (r) {
        if (stat[r.word_id] === 'moi') return;
        byWord[r.word_id] = r.result; sentOf[r.word_id] = r;
        (r.error_codes || []).forEach(function (c) { codes[c] = (codes[c] || 0) + 1; });
      });
      Object.keys(byWord).forEach(function (id) { if (byWord[id] === 'dung') okN++; else if (byWord[id] === 'sai') bad++; });
      var inBank = S.words.length - back.length;
      $('sum-ok').textContent = okN;
      $('sum-bad').textContent = bad;
      $('sum-none').textContent = back.length;
      $('sum-sub').textContent = inBank ? inBank + ' hạt đã vào vườn. Chăm cây để hạt nảy mầm, chăm ngay bây giờ cũng được.' + (left.count ? ' Còn ' + left.count + ' hạt chờ gieo.' : '')
        : 'Chưa hạt nào được gieo. Các từ vẫn ở túi hạt giống.';
      $('sum-time').innerHTML = 'Thời gian học cả phiên: <b>' + human(S.doneSec) + '</b>' +
        ' <span class="muted">(chỉ tính lúc bạn đang thao tác)</span>';
      var codeTxt = Object.keys(codes).sort(function (a, b) { return codes[b] - codes[a]; })
        .map(function (c) { return (LB[c] || c) + ' ×' + codes[c]; }).join(' · ');
      $('sum-codes').textContent = codeTxt ? 'Lỗi trong phiên: ' + codeTxt : '';
      $('sum-list').className = 'list';
      $('sum-list').innerHTML = S.words.map(function (w) {
        var r = byWord[w.id], q = stat[w.id] === 'moi';
        var col = r === 'dung' ? 'var(--ok)' : r === 'sai' ? 'var(--bad)' : 'var(--muted)';
        var head = '<span class="dot" style="background:' + col + '"></span><span class="li-t"><b>' + A.esc(w.word) + '</b><small>' + A.esc(w.meaning) +
          (q ? ' · chưa gieo' : '') + '</small></span>' +
          (w.learn_seconds ? '<span class="muted small mono">' + mmssDown(w.learn_seconds) + '</span>' : ''), s = sentOf[w.id];
        if (!s || !s.sentence) return '<li class="li" style="cursor:default">' + head + '</li>';
        // Chạm để xem lại câu của mình, câu đúng và lý do.
        return '<li class="sum-it"><details><summary class="li">' + head + window.TWIcon('chevron-down', 'chev') + '</summary><div class="sum-d">' +
          '<small>Câu của bạn</small><p lang="de">' + (r === 'sai' ? window.TWErrCore.mark(A.esc, s.sentence, s.corrected) : A.esc(s.sentence)) + '</p>' +
          (r === 'sai' ? '<small>Câu đúng</small><p class="ok" lang="de">' + A.esc(s.corrected || '') + '</p>' +
            '<p class="small">' + (s.error_codes || []).map(function (c) { return '<span class="tag red">' + A.esc(LB[c] || c) + '</span>'; }).join(' ') + '</p>' +
            (s.explanation ? '<p class="small">' + A.esc(s.explanation) + '</p>' : '') +
            (s.corrected ? '<button type="button" class="btn soft sm" data-sum-redo="' + w.id + '">' + window.TWIcon('pencil') + 'Viết lại câu này</button>' : '') : '') + '</div></details></li>';
      }).join('');
      var wordOf = {}; S.words.forEach(function (w) { wordOf[w.id] = { word: w.word, meaning: w.meaning }; });
      $('sum-list').querySelectorAll('[data-sum-redo]').forEach(function (b) {
        b.onclick = function () { var id = b.getAttribute('data-sum-redo'); window.TWErrors.practiceOne(Object.assign({ words: wordOf[id] }, sentOf[id]), 'summary-view'); };
      });
      S = null;
      window.TWGarden.stale(); // vườn vừa có thêm cây
      A.show('summary-view');
    } catch (e) {
      S = null;
      await A.home();
      A.say('home-msg', A.err(e));
    }
  }

  $('sum-home').onclick = function () { A.home(); };

  // Rời trang khi đang học: đồng hồ dừng mở lại thì học tiếp đúng từ đó.
  window.addEventListener('pagehide', function () {
    if (!S || !tick) return;
    stop(); S.paused = true; persist();
  });

  window.TWLearn = { start: start, pause: pause };
})();
