// Sổ lỗi (bước 6): thống kê theo mã lỗi, cờ đỏ, xu hướng tuần, luyện có mục tiêu.
(function () {
  'use strict';
  var P = window.TWPrompts, A = window.TWApp;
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
        if (r.target_code && out[r.target_code]) out[r.target_code].practice.push({ t: t, ok: r.result === 'dung' });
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
    P.ERROR_CODES.forEach(function (c) {
      var o = out[c];
      o.practice.sort(function (a, b) { return a.t - b.t; });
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

  async function open() {
    A.show('errors-view');
    $('practice-box').hidden = true;
    current = null;
    await load();
  }

  async function load() {
    A.say('errors-msg', '');
    try {
      var res = await A.db().from('sentences')
        .select('id, word_id, sentence, result, corrected, explanation, error_codes, context, target_code, created_at, words(word)')
        .order('created_at', { ascending: true }).limit(5000);
      if (res.error) throw res.error;
      rows = res.data;
      var w = await A.db().from('words').select('id, word').order('created_at', { ascending: false }).limit(500);
      if (w.error) throw w.error;
      words = w.data;
      stats = compute(rows, (A.settings() || {}).trend_threshold || 0.2);
      renderTable();
      if (current) renderPractice();
    } catch (e) { A.say('errors-msg', A.err(e)); }
  }

  function pct(v) { return v === null ? '–' : Math.round(v * 100) + '%'; }
  var TREND = { up: ['trending-up', 'up', 'Tăng'], down: ['trending-down', 'down', 'Giảm'], flat: ['', 'muted', 'Đi ngang'], '': ['', 'muted', 'Chưa đủ dữ liệu'] };

  function renderTable() {
    var I = window.TWIcon, sum = { last30: 0, flag: 0, fixed: 0 };
    var anyErr = P.ERROR_CODES.some(function (c) { return stats[c].total || stats[c].practice.length; });
    P.ERROR_CODES.forEach(function (c) { var o = stats[c]; sum.last30 += o.last30; if (o.flag) sum.flag++; if (o.fixed) sum.fixed++; });
    $('errors-sum').innerHTML = '<div class="stat3 card"><div><b' + (sum.last30 ? ' class="bad"' : '') + '>' + sum.last30 + '</b><span>lỗi trong 30 ngày</span></div>' +
      '<div><b>' + sum.flag + '</b><span>mã cần luyện</span></div><div><b class="ok">' + sum.fixed + '</b><span>đã khắc phục</span></div></div>';
    // Mã có lỗi lên trước, nhiều lỗi trước.
    var codes = P.ERROR_CODES.slice().sort(function (a, b) {
      return (stats[b].flag - stats[a].flag) || (stats[b].last30 - stats[a].last30) || (stats[b].total - stats[a].total);
    });
    $('errors-table').innerHTML = (anyErr ? '' : '<p class="muted" style="margin:0 4px 10px">Chưa có câu sai nào được ghi nhận. Sổ lỗi sẽ có số liệu sau các phiên nạp từ.</p>') +
      '<div class="list">' + codes.map(function (c) {
        var o = stats[c], t = TREND[o.trend];
        var status = o.fixed ? '<span class="tag green">Đã khắc phục</span>' : o.flag ? '<span class="tag red">Cần luyện</span>' :
          (o.streak ? '<span class="tag">Chuỗi đúng ' + o.streak + '/3</span>' : '');
        var sub = 'Tuần này ' + pct(o.rateCur) + ' · trước ' + pct(o.ratePrev) + ' · <span class="' + t[1] + '">' +
          (t[0] ? I(t[0], 'ic-s') : '') + t[2] + '</span>';
        return '<button type="button" class="li" data-code="' + c + '"><span class="ecode' + (o.flag ? ' on' : '') + '">' + c + '</span>' +
          '<div class="li-t"><b>' + LABEL[c] + ' ' + status + '</b><small>' + sub + '</small></div>' +
          '<div class="ecount"><b>' + o.last30 + '</b><small>tổng ' + o.total + '</small></div>' + I('chevron-right', 'chev') + '</button>';
      }).join('') + '</div>';
  }

  $('errors-table').addEventListener('click', function (e) {
    var tr = e.target.closest('[data-code]');
    if (!tr) return;
    current = tr.getAttribute('data-code');
    $('practice-sentence').value = '';
    $('practice-ai').value = '';
    $('practice-note').textContent = '';
    A.say('practice-msg', '');
    renderPractice();
    $('practice-box').hidden = false;
    $('practice-box').scrollIntoView({ behavior: window.TWUi.reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });

  function renderPractice() {
    var c = current, o = stats[c];
    $('practice-title').textContent = 'Luyện lỗi ' + c + ' – ' + LABEL[c];
    $('practice-nap').setAttribute('data-nap', 'open:loi:' + c);
    $('practice-streak').textContent = o.fixed ? 'Đã khắc phục (3 lần đúng liên tiếp)' : 'Chuỗi đúng: ' + Math.min(o.streak, 3) + '/3';
    var past = rows.filter(function (r) { return r.result === 'sai' && (r.error_codes || []).indexOf(c) >= 0; }).slice(-5).reverse();
    $('practice-past').innerHTML = past.length ? '<p class="muted">Câu sai gần đây:</p>' + past.map(function (r) {
      return '<div class="past"><b>' + A.esc(r.words ? r.words.word : '') + '</b><br><s>' + A.esc(r.sentence) + '</s><br><span class="ok">' +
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
    return r ? { id: id, word: r.words ? r.words.word : '' } : null;
  }

  $('practice-copy').onclick = async function () {
    var w = selectedWord(), sent = $('practice-sentence').value.trim();
    if (!w) return A.say('practice-msg', 'Chưa có từ để luyện.');
    if (!sent) return A.say('practice-msg', 'Viết câu mới trước.');
    var ok = await A.copyText(P.prompt2(w.word, sent));
    if (ok) window.TWUi.toast('Đã copy. Dán vào AI rồi dán kết quả vào ô số 2'); else A.say('practice-msg', 'Không copy được, thử lại.');
  };

  $('practice-ai').addEventListener('input', function () {
    var r = P.parseResult(this.value);
    $('practice-note').textContent = !r ? (this.value.trim() ? 'Chưa thấy khối ###KETQUA### … ###ENDE###.' : '') :
      (r.problems.length ? r.problems.join('. ') : 'Kết quả: ' + (r.result === 'dung' ? 'ĐÚNG' : 'SAI'));
  });

  $('practice-save').onclick = async function () {
    var w = selectedWord(), sent = $('practice-sentence').value.trim();
    var r = P.parseResult($('practice-ai').value);
    if (!w || !sent) return A.say('practice-msg', 'Cần chọn từ và viết câu.');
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
        ? (o.fixed ? '3 lần đúng liên tiếp: bạn đã khắc phục lỗi ' + current + '!' : 'Đúng. Chuỗi: ' + Math.min(o.streak, 3) + '/3')
        : 'Sai. Chuỗi đúng về 0. Xem câu đúng ở trên và thử lại.', r.result === 'dung');
    } catch (e) { A.say('practice-msg', A.err(e)); }
    finally { btn.disabled = false; }
  };

  $('errors-back').onclick = function () { A.home(); };

  window.TWErrors = { open: open, compute: compute };
})();
