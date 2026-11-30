// Kho từ (bước 3): danh sách, tìm, lọc, trang chi tiết có đầy đủ lịch sử, "ôn lại" theo SM-2.
(function () {
  'use strict';
  var A = window.TWApp, S = window.TWSrs, P = window.TWPrompts;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return A.esc(s); };
  var STATUS = { moi: 'Chưa học', dang_hoc: 'Đang học', da_thuoc: 'Đã thuộc' };
  var KIND = { mao_tu: 'Chọn mạo từ', nghe_nghia: 'Nghe → nghĩa', trac_nghiem: 'Trắc nghiệm', go_tu: 'Gõ từ',
               dien_cau: 'Điền vào câu', gioi_tu: 'Giới từ + Kasus', tra_cuu: '🔎 Tra cứu lại' };
  var words = [], from = 'bank', current = null;

  // ---------- Tính trạng thái nhớ từ lịch sử ôn ----------
  function stats(w, reviews) {
    var real = reviews.filter(function (r) { return r.question_type !== 'tra_cuu'; });
    var ok = real.filter(function (r) { return r.correct; }).length;
    var lookups = reviews.length - real.length;
    var last = reviews.reduce(function (m, r) { return !m || r.reviewed_at > m ? r.reviewed_at : m; }, '');
    var today = S.localDate(0);
    var label = STATUS[w.status] || w.status;
    if (w.status !== 'moi' && w.due_date && w.due_date <= today) label += ' · đến hạn ôn';
    return { total: real.length, ok: ok, bad: real.length - ok, lookups: lookups, last: last,
             rate: real.length ? Math.round(ok * 100 / real.length) : null, label: label };
  }
  function statusTag(w, st) {
    var cls = w.status === 'da_thuoc' ? 'ok' : w.status === 'dang_hoc' ? 'mid' : '';
    return '<span class="tag st ' + cls + '">' + esc(st.label) + '</span>';
  }
  function fmtTime(iso) {
    if (!iso) return '–';
    var d = new Date(iso);
    return S.localDate(0, d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function verdict(w, st) {
    if (w.status === 'moi') return 'Từ này chưa được học trong phiên 5 phút nên chưa có lịch ôn.';
    if (w.status === 'da_thuoc') return '✅ Đã thuộc: khoảng cách ôn đã trên 30 ngày.';
    var need = Math.max(0, 31 - (w.interval_days || 0));
    return '⏳ Đang học: ôn đúng liên tục để khoảng cách ôn vượt 30 ngày (còn thiếu ~' + need + ' ngày).';
  }

  // ---------- Danh sách ----------
  async function open() {
    from = 'bank';
    A.show('bank-view');
    A.say('bank-msg', '');
    $('bank-list').innerHTML = '<p class="muted">Đang tải…</p>';
    var all = [];
    for (var from = 0; ; from += 1000) { // Supabase trả tối đa 1000 dòng/lần
      var res = await A.db().from('words')
        .select('id, word, word_type, meaning, status, due_date, interval_days, lapses, created_at, reviews(correct, question_type, reviewed_at), sentences(error_codes)')
        .order('created_at', { ascending: false }).range(from, from + 999);
      if (res.error) { $('bank-list').innerHTML = ''; return A.say('bank-msg', A.err(res.error)); }
      all = all.concat(res.data);
      if (res.data.length < 1000) break;
    }
    words = all.map(function (w) {
      w.st = stats(w, w.reviews || []);
      w.codes = {};
      (w.sentences || []).forEach(function (x) { (x.error_codes || []).forEach(function (c) { w.codes[c] = 1; }); });
      return w;
    });
    render();
    $('bank-q').focus();
  }

  function render() {
    var q = S.norm($('bank-q').value), type = $('bank-type').value, status = $('bank-status').value, sort = $('bank-sort').value;
    var code = $('bank-code').value, days = parseInt($('bank-date').value, 10);
    var since = days ? S.localDate(-(days - 1)) : '';
    var today = S.localDate(0);
    var list = words.filter(function (w) {
      if (type && w.word_type !== type) return false;
      if (code && !w.codes[code]) return false;
      if (since && S.localDate(0, new Date(w.created_at)) < since) return false;
      if (status === 'den_han') { if (w.status === 'moi' || !w.due_date || w.due_date > today) return false; }
      else if (status === 'hay_quen') { if (!(w.lapses >= 2 || w.st.lookups > 0)) return false; }
      else if (status && w.status !== status) return false;
      if (!q) return true;
      return S.norm(w.word).indexOf(q) >= 0 || S.norm(w.meaning).indexOf(q) >= 0;
    });
    list.sort(function (a, b) {
      if (sort === 'az') return a.word.replace(/^(der|die|das|sich)\s+/i, '').localeCompare(b.word.replace(/^(der|die|das|sich)\s+/i, ''), 'de');
      if (sort === 'due') return (a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1;
      if (sort === 'weak') return (a.st.rate == null ? 101 : a.st.rate) - (b.st.rate == null ? 101 : b.st.rate) || b.lapses - a.lapses;
      return a.created_at < b.created_at ? 1 : -1;
    });
    var cnt = { moi: 0, dang_hoc: 0, da_thuoc: 0 };
    words.forEach(function (w) { cnt[w.status] = (cnt[w.status] || 0) + 1; });
    $('bank-count').textContent = words.length + ' từ · ' + cnt.moi + ' chưa học · ' + cnt.dang_hoc + ' đang học · ' +
      cnt.da_thuoc + ' đã thuộc' + (list.length !== words.length ? ' — đang hiện ' + list.length : '');
    var raw = $('bank-q').value.trim(), add = '';
    if (raw) {
      var key = P.wordKey(raw);
      if (!words.some(function (w) { return P.wordKey(w.word) === key; })) add = A.addBox(raw);
    }
    if (!list.length) { $('bank-list').innerHTML = '<p class="muted">Không có từ nào khớp.</p>' + add; return; }
    $('bank-list').innerHTML = add + '<table class="etable"><thead><tr><th>Từ</th><th>Nghĩa</th><th>Trạng thái</th>' +
      '<th class="n">Ôn</th><th class="n">Đúng</th><th>Ôn tiếp</th></tr></thead><tbody>' +
      list.map(function (w) {
        return '<tr class="click" data-word="' + w.id + '"><td><b>' + esc(w.word) + '</b>' +
          (w.word_type ? '<div class="muted" style="font-size:.75rem">' + esc(w.word_type) + '</div>' : '') + '</td>' +
          '<td>' + esc(w.meaning) + '</td><td>' + statusTag(w, w.st) +
          (w.st.lookups ? ' <span class="tag" title="Số lần tra cứu lại">🔎' + w.st.lookups + '</span>' : '') + '</td>' +
          '<td class="n">' + w.st.total + '</td><td class="n">' + (w.st.rate == null ? '–' : w.st.rate + '%') + '</td>' +
          '<td>' + (w.status === 'moi' ? '–' : esc(w.due_date || '–')) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---------- Chi tiết ----------
  async function detail(id, origin) {
    if (origin) from = origin;
    A.show('word-view');
    A.say('wd-msg', '');
    $('wd-body').innerHTML = '<p class="muted">Đang tải…</p>';
    $('wd-back').textContent = from === 'bank' ? '← Kho từ' : '← Trang chủ';
    var r = await Promise.all([
      A.db().from('words').select('*').eq('id', id).maybeSingle(),
      A.db().from('reviews').select('question_type, answer, correct, interval_before, interval_after, reviewed_at')
        .eq('word_id', id).order('reviewed_at', { ascending: false }).limit(500),
      A.db().from('sentences').select('context, sentence, result, corrected, explanation, error_codes, target_code, created_at')
        .eq('word_id', id).order('created_at', { ascending: false }).limit(200)
    ]);
    for (var i = 0; i < r.length; i++) if (r[i].error) { $('wd-body').innerHTML = ''; return A.say('wd-msg', A.err(r[i].error)); }
    if (!r[0].data) { $('wd-body').innerHTML = ''; return A.say('wd-msg', 'Không tìm thấy từ này.'); }
    current = r[0].data;
    paint(current, r[1].data, r[2].data);
  }

  function paint(w, revs, sents) {
    var st = stats(w, revs);
    var base = w.word.split(',')[0].trim();
    var canRelearn = w.status !== 'moi' && !(w.due_date && w.due_date <= S.localDate(0));
    var h = '<div class="wd-head"><h2 class="h2" style="margin:0">' + esc(w.word) + '</h2>' +
      '<button type="button" class="icon-btn" data-say="' + esc(base) + '">🔊</button>' +
      (w.word_type ? '<span class="tag">' + esc(w.word_type) + '</span>' : '') + statusTag(w, st) + '</div>' +
      (w.ipa ? '<div class="muted">' + esc(w.ipa) + '</div>' : '') +
      '<div style="color:var(--gold);margin-top:4px;font-size:1.05rem">' + esc(w.meaning) + '</div>' +
      (w.prep_kasus ? '<div class="muted">Giới từ + Kasus: ' + esc(w.prep_kasus) + '</div>' : '') +
      (w.example ? '<div style="margin-top:6px">' + esc(w.example) + ' <button type="button" class="icon-btn" data-say="' +
        esc(w.example) + '">🔊</button></div><div class="muted">' + esc(w.example_vi || '') + '</div>' : '');

    // Trạng thái nhớ
    h += '<div class="wd-box"><div class="wd-verdict">' + verdict(w, st) + '</div><div class="wd-grid">' +
      cell(st.total, 'lần ôn') + cell(st.rate == null ? '–' : st.rate + '%', 'trả lời đúng') +
      cell(st.ok + ' / ' + st.bad, 'đúng / sai') + cell(w.lapses || 0, 'lần quên') +
      cell(st.lookups, 'lần tra cứu lại') + cell((w.interval_days || 0) + ' ngày', 'khoảng cách ôn') +
      cell(w.status === 'moi' ? '–' : (w.due_date || '–'), 'ôn tiếp') + cell(st.last ? fmtTime(st.last).slice(0, 10) : '–', 'ôn gần nhất') +
      cell(w.learn_seconds == null ? '–' : Math.floor(w.learn_seconds / 60) + ':' + String(w.learn_seconds % 60).padStart(2, '0'), 'thời gian nạp') +
      '</div><div class="muted" style="font-size:.78rem">Nạp vào kho: ' + fmtTime(w.created_at) + ' · độ dễ (ease) ' + (w.ease || 2.5) + '</div>' +
      (canRelearn ? '<button class="btn" id="wd-relearn" type="button">↺ Tôi vẫn phải tra từ này → ôn lại</button>' +
        '<p class="muted" style="font-size:.8rem;margin:6px 0 0">Tính như một lần quên trong SM-2: khoảng cách ôn về 1 ngày, từ vào danh sách ôn <b>ngay hôm nay</b>, rồi giãn dần lại nếu anh nhớ. Không tính vào 100 lượt/ngày.</p>' : '') +
      '</div>';

    // Lịch sử ôn
    h += '<h3 class="h3">Lịch sử ôn (' + revs.length + ')</h3>' + (revs.length ? '<table class="etable"><thead><tr><th>Thời gian</th>' +
      '<th>Dạng</th><th>Kết quả</th><th>Trả lời</th><th class="n">Khoảng cách</th></tr></thead><tbody>' +
      revs.map(function (r) {
        var res = r.question_type === 'tra_cuu' ? '<span class="muted">đặt ôn lại</span>' : r.correct ? '✅' : '❌';
        return '<tr><td>' + fmtTime(r.reviewed_at) + '</td><td>' + esc(KIND[r.question_type] || r.question_type) + '</td><td>' + res +
          '</td><td>' + esc(r.answer || '') + '</td><td class="n">' + (r.interval_before == null ? '' : r.interval_before + ' → ' + r.interval_after + ' ng') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<p class="muted">Chưa ôn lần nào.</p>');

    // Câu đã đặt
    h += '<h3 class="h3">Câu đã đặt (' + sents.length + ')</h3>' + (sents.length ? sents.map(function (s) {
      var res = s.result === 'dung' ? '✅ Đúng' : s.result === 'sai' ? '❌ Sai' : '⏳ Chưa chấm';
      return '<div class="wcard"><div class="muted" style="font-size:.78rem">' + fmtTime(s.created_at) + ' · ' +
        (s.context === 'luyen_loi' ? 'Luyện lỗi ' + esc(s.target_code || '') : 'Phiên học') + ' · ' + res + '</div>' +
        '<div>' + esc(s.sentence) + '</div>' +
        (s.result === 'sai' && s.corrected ? '<div style="color:var(--green)">→ ' + esc(s.corrected) + '</div>' : '') +
        (s.error_codes && s.error_codes.length ? '<div>' + s.error_codes.map(function (c) { return '<span class="tag">' + esc(c) + '</span>'; }).join(' ') + '</div>' : '') +
        (s.explanation ? '<div class="muted">' + esc(s.explanation) + '</div>' : '') + '</div>';
    }).join('') : '<p class="muted">Chưa có câu nào.</p>');

    // Sửa từ
    h += '<details class="wd-edit"><summary>✏️ Sửa thông tin từ</summary>' +
      '<label>Loại từ</label><select id="we-type">' + ['<option value=""></option>'].concat(P.WORD_TYPES.map(function (t) {
        return '<option' + (t === w.word_type ? ' selected' : '') + '>' + esc(t) + '</option>'; })).join('') + '</select>' +
      field('we-word', 'Từ (mạo từ, số nhiều…)', w.word) + field('we-ipa', 'IPA', w.ipa) + field('we-meaning', 'Nghĩa', w.meaning) +
      field('we-prep', 'Giới từ + Kasus', w.prep_kasus) + field('we-ex', 'Câu mẫu', w.example) + field('we-exvi', 'Nghĩa câu mẫu', w.example_vi) +
      '<button class="btn" id="we-save" type="button">💾 Lưu thay đổi</button></details>';
    $('wd-body').innerHTML = h;
  }
  function cell(v, l) { return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }
  function field(id, l, v) { return '<label for="' + id + '">' + esc(l) + '</label><input id="' + id + '" value="' + esc(v || '') + '">'; }

  // Đã thuộc mà vẫn phải tra → coi như quên (SM-2 q=1), ôn ngay hôm nay.
  async function relearn(w) {
    var today = S.localDate(0), before = w.interval_days || 0;
    if (w.status === 'moi') throw new Error('Từ này chưa học nên chưa có lịch ôn.');
    if (w.due_date && w.due_date <= today) return null; // đã nằm trong danh sách ôn hôm nay: không trừ điểm thêm
    var upd = S.sm2(w, 1, today);
    upd.due_date = today;
    upd.status = 'dang_hoc';
    var u = await A.db().from('words').update(upd).eq('id', w.id);
    if (u.error) throw u.error;
    var ins = await A.db().from('reviews').insert({ word_id: w.id, question_type: 'tra_cuu', answer: 'tra cứu lại', correct: false,
      interval_before: before, interval_after: upd.interval_days });
    if (ins.error) throw ins.error;
    return upd;
  }

  document.addEventListener('click', async function (e) {
    var row = e.target.closest('[data-word]');
    if (row) {
      var org = row.closest('#search-modal') ? 'search' : 'bank';
      if (org === 'search') $('search-modal').hidden = true;
      return detail(row.getAttribute('data-word'), org);
    }
    var rl = e.target.closest('[data-relearn]');
    if (rl) {
      e.stopPropagation();
      rl.disabled = true;
      try {
        var g = await A.db().from('words').select('*').eq('id', rl.getAttribute('data-relearn')).maybeSingle();
        if (g.error) throw g.error;
        await relearn(g.data);
        rl.outerHTML = '<span class="tag st mid">✓ Có trong danh sách ôn hôm nay</span>';
      } catch (err) { rl.disabled = false; rl.textContent = '⚠ ' + A.err(err); }
      return;
    }
    if (e.target.id === 'wd-relearn' && current) {
      e.target.disabled = true;
      try { await relearn(current); await detail(current.id); A.say('wd-msg', 'Đã đưa vào danh sách ôn hôm nay.', true); }
      catch (err) { e.target.disabled = false; A.say('wd-msg', A.err(err)); }
    }
    if (e.target.id === 'we-save' && current) {
      var upd = { word_type: $('we-type').value || null, word: $('we-word').value.trim(), ipa: $('we-ipa').value.trim(),
        meaning: $('we-meaning').value.trim(), prep_kasus: $('we-prep').value.trim(), example: $('we-ex').value.trim(),
        example_vi: $('we-exvi').value.trim(), updated_at: new Date().toISOString() };
      if (!upd.word || !upd.meaning) return A.say('wd-msg', 'Từ và nghĩa không được để trống.');
      e.target.disabled = true;
      var u = await A.db().from('words').update(upd).eq('id', current.id);
      e.target.disabled = false;
      if (u.error) return A.say('wd-msg', A.err(u.error));
      await detail(current.id);
      A.say('wd-msg', 'Đã lưu.', true);
    }
  });

  ['bank-q', 'bank-type', 'bank-status', 'bank-sort', 'bank-code', 'bank-date'].forEach(function (id) {
    $(id).addEventListener(id === 'bank-q' ? 'input' : 'change', render);
  });
  $('bank-type').innerHTML = '<option value="">Mọi loại từ</option>' + P.WORD_TYPES.map(function (t) {
    return '<option>' + esc(t) + '</option>'; }).join('');
  $('bank-code').innerHTML = '<option value="">Mọi mã lỗi</option>' + P.ERROR_CODES.map(function (c) {
    return '<option>' + esc(c) + '</option>'; }).join('');
  $('bank-back').onclick = function () { A.home(); };
  $('wd-back').onclick = function () { return from === 'bank' ? open() : A.home(); };

  window.TWBank = { open: open, detail: detail, stats: stats, relearn: relearn };
})();
