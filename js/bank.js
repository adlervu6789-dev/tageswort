// Kho từ (bước 3): danh sách, tìm, lọc, trang chi tiết có đầy đủ lịch sử, "ôn lại" theo SM-2.
(function () {
  'use strict';
  var A = window.TWApp, S = window.TWSrs, P = window.TWPrompts;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return A.esc(s); };
  var STATUS = { moi: 'Chờ gieo' }, G = window.TWGardenCore;
  var KIND = { mao_tu: 'Chọn mạo từ', nghe_nghia: 'Nghe, đọc → nghĩa', trac_nghiem: 'Trắc nghiệm', go_tu: 'Gõ từ',
               dien_cau: 'Điền vào câu', gioi_tu: 'Giới từ + Kasus', tra_cuu: 'Tra cứu lại' };
  var words = [], from = 'bank', current = null;
  var queued = [];

  // ---------- Tính trạng thái nhớ từ lịch sử ôn ----------
  function stats(w, reviews) {
    var real = reviews.filter(function (r) { return r.question_type !== 'tra_cuu'; });
    var ok = real.filter(function (r) { return r.correct; }).length;
    var lookups = reviews.length - real.length;
    var last = reviews.reduce(function (m, r) { return !m || r.reviewed_at > m ? r.reviewed_at : m; }, '');
    var today = S.localDate(0);
    var g = G.fromRow({ reviews: reviews, reflex_answers: w.reflex_answers, fruits: w.fruits }).g;
    var label = STATUS[w.status] || G.STAGES[g.stage].name;
    if (w.status !== 'moi' && w.due_date && w.due_date <= today) label += ' · cần ôn';
    return { g: g, total: real.length, ok: ok, bad: real.length - ok, lookups: lookups, last: last,
             rate: real.length ? Math.round(ok * 100 / real.length) : null, label: label };
  }
  function statusTag(w, st) {
    var cls = w.status === 'moi' ? '' : st.g.stage ? 'ok' : 'mid';
    return '<span class="tag st ' + cls + '">' + esc(st.label) + '</span>';
  }
  function fmtTime(iso) {
    if (!iso) return '–';
    var d = new Date(iso);
    return S.localDate(0, d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function verdict(w, st) {
    if (w.status === 'moi') return 'Từ này đang ở túi hạt giống: chưa đặt câu nên chưa được gieo và chưa có lịch ôn.';
    return G.leftText(st.g, S.localDate(0)) + '.';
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
        .select('id, word, word_type, meaning, prep_kasus, status, due_date, interval_days, lapses, created_at, reviews(correct, question_type, reviewed_at), reflex_answers(correct, created_at), fruits(step, due_date, picked_at), sentences(error_codes)')
        .neq('status', 'moi') // từ ở túi hạt giống (chưa đặt câu) chưa thuộc Kho từ
        .order('created_at', { ascending: false }).range(from, from + 999);
      if (res.error) { $('bank-list').innerHTML = ''; return A.say('bank-msg', A.err(res.error)); }
      all = all.concat(res.data);
      if (res.data.length < 1000) break;
    }
    // Từ đang ở túi hạt giống: để báo "đã có trong túi hạt giống" thay vì mời thêm lại.
    var qr = await A.db().from('words').select('word').eq('status', 'moi').limit(5000);
    queued = qr.error ? [] : qr.data.map(function (w) { return w.word; });
    words = all.map(function (w) {
      w.st = stats(w, w.reviews || []);
      w.codes = {};
      (w.sentences || []).forEach(function (x) { (x.error_codes || []).forEach(function (c) { w.codes[c] = 1; }); });
      return w;
    });
    limit = 200;
    render();
  }

  function render() {
    var q = S.norm(A.cleanQuery($('bank-q').value)), type = $('bank-type').value, status = $('bank-status').value, sort = $('bank-sort').value;
    var code = $('bank-code').value, days = parseInt($('bank-date').value, 10);
    var since = days ? S.localDate(-(days - 1)) : '';
    var today = S.localDate(0);
    var list = words.filter(function (w) {
      if (type && w.word_type !== type) return false;
      if (code && !w.codes[code]) return false;
      if (since && S.localDate(0, new Date(w.created_at)) < since) return false;
      if (status === 'den_han') { if (w.status === 'moi' || !w.due_date || w.due_date > today) return false; }
      else if (status === 'hay_quen') { if (!(w.lapses >= 2 || w.st.lookups > 0)) return false; }
      else if (status && w.st.g.stage !== +status.slice(1)) return false;
      if (!q) return true;
      return S.norm(w.word).indexOf(q) >= 0 || S.norm(w.meaning).indexOf(q) >= 0;
    });
    list.sort(function (a, b) {
      if (sort === 'az') return a.word.replace(/^(der|die|das|sich)\s+/i, '').localeCompare(b.word.replace(/^(der|die|das|sich)\s+/i, ''), 'de');
      if (sort === 'due') return (a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1;
      if (sort === 'weak') return (a.st.rate == null ? 101 : a.st.rate) - (b.st.rate == null ? 101 : b.st.rate) || b.lapses - a.lapses;
      return a.created_at < b.created_at ? 1 : -1;
    });
    $('bank-count').textContent = words.length + ' từ' + (list.length !== words.length ? ' · đang hiện ' + list.length : '');
    var raw = $('bank-q').value.trim(), add = '';
    if (raw) {
      var key = P.wordKey(raw);
      if (!words.some(function (w) { return P.wordKey(w.word) === key; }))
        add = A.addBox(raw, queued.some(function (w) { return P.wordKey(w) === key; }) ? 'queue' : '');
    }
    if (!list.length) { $('bank-list').innerHTML = '<p class="muted" style="padding:16px 4px">Không có từ nào khớp.</p>' + add; return; }
    var shown = list.slice(0, limit);
    $('bank-list').innerHTML = add + '<div class="bank-head"><span>Từ</span><span style="width:54px">Lớn lên</span>' +
      '<span style="width:58px;text-align:right">Ôn tiếp</span></div><div class="list">' +
      shown.map(function (w) { return rowHtml(w, today); }).join('') + '</div>' +
      (list.length > shown.length ? '<button type="button" class="btn sec" id="bank-more" style="margin-top:12px">Xem thêm ' +
        Math.min(200, list.length - shown.length) + ' từ</button>' : '') +
      '<p class="muted small" style="text-align:center;margin-top:10px">Vuốt trái một từ để Ôn lại hoặc Sửa.</p>';
  }
  var limit = 200;

  // Mạo từ der/die/das tô màu theo giống.
  function artWord(word) {
    var m = /^(der|die|das)\s+(.*)$/i.exec(word || '');
    return m ? '<span class="' + m[1].toLowerCase() + '">' + esc(m[1]) + '</span> ' + esc(m[2]) : esc(word);
  }
  function memory(w) {
    if (w.status === 'moi') return { pct: 0, cls: '' };
    if (w.st.g.left == null) return { pct: 100, cls: 'ok' };
    var top = G.STAGES[G.GREEN].meets, pct = Math.max(6, Math.min(96, Math.round(w.st.g.meets * 100 / top)));
    return { pct: pct, cls: w.st.g.stage ? 'ok' : 'warn' };
  }
  function shortDate(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '–'; }
  function rowHtml(w, today) {
    var m = memory(w), due = w.status === 'moi' ? 'Chưa học' : !w.due_date ? '–' : w.due_date <= today ? 'Hôm nay' : shortDate(w.due_date);
    var sub = [w.meaning, w.prep_kasus].filter(Boolean).join(' · ');
    return '<div class="brow-wrap"><div class="brow-acts">' +
      (w.status !== 'moi' ? '<button type="button" class="a-rev" data-relearn="' + w.id + '">' + window.TWIcon('repeat-2') + 'Ôn lại</button>' : '') +
      '<button type="button" class="a-edit" data-edit="' + w.id + '">' + window.TWIcon('pencil') + 'Sửa</button></div>' +
      '<div class="brow" data-word="' + w.id + '" role="button" tabindex="0"><div class="bw"><b>' + artWord(w.word) + '</b>' +
      (w.word_type ? ' ' + window.TWUi.tag(w.word_type) : '') +
      (w.st.lookups ? ' <span class="tag gold" title="Số lần tra cứu lại">tra lại ' + w.st.lookups + '</span>' : '') +
      '<small>' + esc(sub) + '</small></div>' +
      '<div class="mem" aria-label="Đường tới lúc kết trái ' + m.pct + '%"><div class="prog"><b class="' + m.cls + '" style="width:' + m.pct + '%"></b></div></div>' +
      '<div class="due' + (due === 'Hôm nay' ? ' today' : '') + (w.status === 'moi' ? ' muted' : '') + '">' + due + '</div></div></div>';
  }

  // ---------- Chi tiết ----------
  async function detail(id, origin, edit) {
    if (origin) from = origin;
    A.show('word-view');
    A.say('wd-msg', '');
    $('wd-body').innerHTML = '<p class="muted">Đang tải…</p>';
    $('wd-back').innerHTML = window.TWIcon('chevron-left') + (from === 'bank' ? 'Kho từ' : from === 'search' ? 'Kết quả tra cứu' : from === 'garden' ? 'Vườn của bạn' : A.backName());
    var r = await Promise.all([
      A.db().from('words').select('*, reflex_answers(correct, created_at), fruits(step, due_date, picked_at)').eq('id', id).maybeSingle(),
      A.db().from('reviews').select('question_type, answer, correct, interval_before, interval_after, reviewed_at')
        .eq('word_id', id).order('reviewed_at', { ascending: false }).limit(500),
      A.db().from('sentences').select('context, sentence, result, corrected, explanation, error_codes, target_code, created_at')
        .eq('word_id', id).order('created_at', { ascending: false }).limit(200)
    ]);
    for (var i = 0; i < r.length; i++) if (r[i].error) { $('wd-body').innerHTML = ''; return A.say('wd-msg', A.err(r[i].error)); }
    if (!r[0].data) { $('wd-body').innerHTML = ''; return A.say('wd-msg', 'Không tìm thấy từ này.'); }
    current = r[0].data;
    paint(current, r[1].data, r[2].data);
    if (edit) { var d = $('wd-edit'); d.open = true; d.scrollIntoView({ block: 'start', behavior: window.TWUi.reduceMotion ? 'auto' : 'smooth' }); }
  }

  function paint(w, revs, sents) {
    var st = stats(w, revs);
    var base = w.word.split(',')[0].trim();
    var canRelearn = w.status !== 'moi' && !(w.due_date && w.due_date <= S.localDate(0));
    var I = window.TWIcon;
    var h = '<div class="card" style="padding:18px 16px">' + (w.photo_path ? window.TWPhoto.big(w.photo_path, w.meaning) : '') + '<div class="wd-head"><h1 class="lt" style="font-size:30px">' + artWord(w.word) + '</h1>' +
      '<button type="button" class="icon-btn" data-say="' + esc(base) + '" aria-label="Nghe">' + I('volume-2') + '</button></div>' +
      '<div class="wd-tags">' + (w.word_type ? window.TWUi.tag(w.word_type) + ' ' : '') + statusTag(w, st) +
      (w.ipa ? ' <span class="muted small">' + esc(w.ipa) + '</span>' : '') + '</div><div class="sd-v" id="wd-seed"></div>' +
      '<div class="wd-mean">' + esc(w.meaning) + '</div>' +
      (w.prep_kasus ? '<div class="muted small">Giới từ + Kasus: <b style="color:var(--text)">' + esc(w.prep_kasus) + '</b></div>' : '') +
      (w.example ? '<div class="wd-ex"><div>' + esc(w.example) + '<div class="muted small">' + esc(w.example_vi || '') + '</div></div>' +
        '<button type="button" class="icon-btn" data-say="' + esc(w.example) + '" aria-label="Nghe câu mẫu">' + I('volume-2') + '</button></div>' : '') +
      '</div>';

    // Trạng thái nhớ
    var m = memory({ status: w.status, interval_days: w.interval_days, st: st });
    h += '<h3 class="sec-h">Cây của từ này</h3><div class="card wd-box"><div class="wd-verdict">' + verdict(w, st) + '</div>' +
      '<div class="prog" style="margin-bottom:12px"><b class="' + m.cls + '" style="width:' + m.pct + '%"></b></div><div class="wd-grid">' +
      cell(st.total, 'lần ôn') + cell(st.rate == null ? '–' : st.rate + '%', 'trả lời đúng') +
      cell(st.ok + ' / ' + st.bad, 'đúng / sai') + cell(w.lapses || 0, 'lần quên') +
      cell(st.lookups, 'lần tra lại') + cell((w.interval_days || 0) + ' ngày', 'khoảng cách ôn') +
      cell(w.status === 'moi' ? '–' : shortDate(w.due_date), 'ôn tiếp') + cell(st.last ? shortDate(fmtTime(st.last).slice(0, 10)) : '–', 'ôn gần nhất') +
      '</div><div class="muted small">Nạp vào kho: ' + fmtTime(w.created_at) +
      (w.learn_seconds == null ? '' : ' · thời gian nạp ' + Math.floor(w.learn_seconds / 60) + ':' + String(w.learn_seconds % 60).padStart(2, '0')) +
      ' · độ dễ ' + (w.ease || 2.5) + '</div>' +
      (canRelearn ? '<button class="btn sec" id="wd-relearn" type="button" style="margin-top:12px">' + I('repeat-2') + 'Mình vẫn phải tra từ này, ôn lại</button>' +
        '<p class="muted small" style="margin:6px 0 0">Tính như một lần quên trong SM-2: khoảng cách ôn về 1 ngày, từ vào danh sách ôn <b>ngay hôm nay</b>, rồi giãn dần lại nếu bạn nhớ.</p>' : '') +
      '</div>';

    // Câu đã đặt
    h += '<h3 class="sec-h">Câu của bạn (' + sents.length + ')</h3>' + (sents.length ? sents.map(function (s) {
      var res = s.result === 'dung' ? '<span class="tag green">Đúng</span>' : s.result === 'sai' ? '<span class="tag red">Sai</span>' : '<span class="tag">Chưa chấm</span>';
      return '<div class="wcard' + (s.result === 'sai' ? ' bad' : '') + '"><div class="muted small">' + res + ' ' + fmtTime(s.created_at) + ' · ' +
        (s.context === 'luyen_loi' ? (s.target_code ? 'Luyện lỗi ' + esc(s.target_code) : 'Viết lại câu sai') : 'Phiên học') + '</div>' +
        '<div style="margin-top:6px">' + esc(s.sentence) + '</div>' +
        (s.result === 'sai' && s.corrected ? '<div class="ok" style="margin-top:4px">' + esc(s.corrected) + '</div>' : '') +
        (s.error_codes && s.error_codes.length ? '<div style="margin-top:6px">' + s.error_codes.map(function (c) { return '<span class="tag red">' + esc(c) + '</span>'; }).join(' ') + '</div>' : '') +
        (s.explanation ? '<div class="muted small" style="margin-top:4px">' + esc(s.explanation) + '</div>' : '') + '</div>';
    }).join('') : '<p class="muted">Chưa có câu nào.</p>');

    // Lịch sử ôn
    h += '<h3 class="sec-h">Lịch sử ôn (' + revs.length + ')</h3>' + (revs.length ? '<div class="list">' +
      revs.map(function (r) {
        var ic = r.question_type === 'tra_cuu' ? I('rotate-ccw', 'muted') : r.correct ? I('circle-check', 'ok') : I('circle-x', 'bad');
        return '<div class="li" style="cursor:default">' + ic + '<div class="li-t"><b>' + esc(KIND[r.question_type] || r.question_type) + '</b>' +
          '<small>' + fmtTime(r.reviewed_at) + (r.answer ? ' · ' + esc(r.answer) : '') + '</small></div>' +
          (r.interval_before == null ? '' : '<span class="muted small" style="white-space:nowrap">' + r.interval_before + ' → ' + r.interval_after + ' ngày</span>') + '</div>';
      }).join('') + '</div>' : '<p class="muted">Chưa ôn lần nào.</p>');

    // Sửa từ
    h += '<details class="wd-edit card" id="wd-edit"><summary>' + I('pencil') + 'Sửa thông tin từ</summary><div style="padding:0 14px 14px">' +
      '<label for="we-type">Loại từ</label><select id="we-type">' + ['<option value=""></option>'].concat(P.WORD_TYPES.map(function (t) {
        return '<option' + (t === w.word_type ? ' selected' : '') + '>' + esc(t) + '</option>'; })).join('') + '</select>' +
      field('we-word', 'Từ (mạo từ, số nhiều…)', w.word) + field('we-ipa', 'IPA', w.ipa) + field('we-meaning', 'Nghĩa', w.meaning) +
      field('we-prep', 'Giới từ + Kasus', w.prep_kasus) + field('we-ex', 'Câu mẫu', w.example) + field('we-exvi', 'Nghĩa câu mẫu', w.example_vi) +
      '<button class="btn" id="we-save" type="button" style="margin-top:14px">Lưu thay đổi</button></div></details>';
    $('wd-body').innerHTML = h;
    // Đối chiếu với Kho Tageswort; lỗi mạng thì bỏ qua, không cản xem từ.
    window.TWSeed.check([w]).then(function (v) {
      if (current !== w || !$('wd-seed')) return;
      $('wd-seed').innerHTML = window.TWSeed.badge(v[0]) || '<span class="muted small">Chưa có trong Kho Tageswort.</span> <button type="button" class="link small" id="wd-give">Đóng góp từ này</button>';
    }).catch(function () { /* mất mạng: không hiện dấu */ });
  }
  function cell(v, l) { return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>'; }
  function field(id, l, v) { return '<label for="' + id + '">' + esc(l) + '</label><input id="' + id + '" value="' + esc(v || '') + '">'; }

  // Đã thuộc mà vẫn phải tra → coi như quên (SM-2 q=1), ôn ngay hôm nay.
  async function relearn(w) {
    var today = S.localDate(0), before = w.interval_days || 0;
    if (w.status === 'moi') throw new Error('Từ này chưa được gieo nên chưa có lịch ôn.');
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
    var ed = e.target.closest('[data-edit]');
    if (ed) return detail(ed.getAttribute('data-edit'), 'bank', true);
    var row = e.target.closest('[data-word]');
    if (row) {
      if (row.dataset.swiped) return;
      var wrapOpen = row.classList.contains('open');
      if (wrapOpen) { row.classList.remove('open'); row.style.transform = ''; return; }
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
        var done = await relearn(g.data);
        window.TWUi.haptic('ok');
        window.TWUi.toast(done ? 'Đã đưa vào danh sách ôn hôm nay' : 'Từ này đã có trong danh sách ôn hôm nay');
        var inBank = rl.closest('.brow-wrap');
        if (inBank) {
          var w0 = words.filter(function (x) { return x.id === g.data.id; })[0];
          if (w0 && done) { w0.due_date = done.due_date; w0.interval_days = done.interval_days; w0.status = done.status; w0.lapses = done.lapses; w0.st.lookups++; }
          render();
        } else rl.outerHTML = '<span class="tag st mid">Có trong danh sách ôn hôm nay</span>';
      } catch (err) { rl.disabled = false; window.TWUi.toast(A.err(err)); }
      return;
    }
    if (e.target.id === 'wd-give' && current) return window.TWSeed.contribute(current.word, current.meaning);
    if (e.target.id === 'wd-relearn' && current) {
      e.target.disabled = true;
      try { await relearn(current); await detail(current.id); window.TWUi.haptic('ok'); window.TWUi.toast('Đã đưa vào danh sách ôn hôm nay'); }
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
      window.TWUi.toast('Đã lưu thay đổi');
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
  // Bộ lọc nhanh (chip) điều khiển ô Trạng thái; "Lọc thêm" mở các bộ lọc còn lại.
  $('bank-quick').addEventListener('click', function (e) {
    var c = e.target.closest('[data-quick]');
    if (c) {
      $('bank-status').value = c.getAttribute('data-quick');
      syncQuick(); limit = 200; render(); return;
    }
    if (e.target.closest('#bank-more-filters')) {
      var f = $('bank-filters'); f.hidden = !f.hidden;
      $('bank-more-filters').classList.toggle('on', !f.hidden);
    }
  });
  function syncQuick() {
    var v = $('bank-status').value;
    $('bank-quick').querySelectorAll('[data-quick]').forEach(function (c) { c.classList.toggle('on', c.getAttribute('data-quick') === v); });
  }
  $('bank-status').addEventListener('change', syncQuick);
  $('bank-list').addEventListener('click', function (e) {
    if (e.target.id === 'bank-more') { limit += 200; render(); }
  });
  $('bank-list').addEventListener('keydown', function (e) {
    var r = e.target.closest('.brow');
    if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); detail(r.getAttribute('data-word'), 'bank'); }
  });
  window.TWUi.swipeRows($('bank-list'), '.brow');
  $('wd-back').onclick = function () {
    if (from === 'search' && window.TWSearch && window.TWSearch.back()) return;
    return from === 'bank' ? open() : from === 'garden' ? window.TWGarden.open() : A.home();
  };

  window.TWBank = { open: open, detail: detail, stats: stats, relearn: relearn };
})();
