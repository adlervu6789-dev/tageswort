// Tra cứu nhanh các từ đã nạp (nút kính lúp).
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var timer = null, lastQ = '';
  var STATUS = { moi: 'chưa học', dang_hoc: 'đang học', da_thuoc: 'đã thuộc' };

  function open() {
    if (!A.session()) return;
    $('search-modal').hidden = false;
    $('search-input').focus();
    $('search-input').select();
  }
  function close() { $('search-modal').hidden = true; }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-open-search]')) open();
    if (e.target.id === 'search-modal') close();
    var sp = e.target.getAttribute && e.target.getAttribute('data-say');
    if (sp) window.twSpeak(sp, true);
  });
  $('search-close').onclick = close;
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('search-modal').hidden) close();
  });

  $('search-input').addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(run, 250);
  });

  // Một dòng tóm tắt lịch sử: số lần ôn, tỉ lệ đúng, số lần quên / tra lại.
  function histLine(w) {
    var st = window.TWBank.stats(w, w.reviews || []);
    if (w.status === 'moi') return '<div class="muted small">Chưa học trong phiên nên chưa ôn.</div>';
    return '<div class="muted small">Đã ôn ' + st.total + ' lần' + (st.rate == null ? '' : ' · đúng ' + st.rate + '%') +
      ' · quên ' + (w.lapses || 0) + ' lần' + (st.lookups ? ' · tra lại ' + st.lookups + ' lần' : '') + '</div>';
  }

  async function run() {
    // Bỏ ký tự đặc biệt của cú pháp lọc để tránh lỗi truy vấn.
    var q = $('search-input').value.trim().replace(/[,()%*\\]/g, ' ').replace(/\s+/g, ' ');
    if (q === lastQ) return;
    lastQ = q;
    var box = $('search-results');
    if (q.length < 2) { box.innerHTML = '<p class="muted">Gõ ít nhất 2 ký tự.</p>'; return; }
    var like = '%' + q + '%', today = window.TWSrs.localDate(0);
    var res = await A.db().from('words')
      .select('id, word, word_type, ipa, meaning, prep_kasus, example, example_vi, status, due_date, lapses, reviews(correct, question_type, reviewed_at)')
      .or('word.ilike.' + like + ',meaning.ilike.' + like + ',example.ilike.' + like)
      .order('word').limit(30);
    if (q !== lastQ) return; // đã gõ tiếp
    if (res.error) { box.innerHTML = '<p class="msg err" style="display:block">' + A.esc(A.err(res.error)) + '</p>'; return; }
    // Chỉ coi là "đã có" khi trùng đúng từ (bỏ mạo từ/sich); trùng một phần (Haus ⊂ Haushalt) vẫn cho thêm.
    var key = window.TWPrompts.wordKey(q);
    var exact = res.data.some(function (w) { return window.TWPrompts.wordKey(w.word) === key; });
    var add = exact ? '' : A.addBox(q);
    if (!res.data.length) { box.innerHTML = '<p class="muted">Không tìm thấy "' + A.esc(q) + '".</p>' + add; return; }
    box.innerHTML = add + '<p class="muted">' + res.data.length + ' kết quả' + (res.data.length === 30 ? ' (hiện tối đa 30)' : '') + '</p>' +
      res.data.map(function (w) {
        return '<div class="wcard"><div class="sr-head"><b>' + A.esc(w.word) + '</b>' +
          '<button type="button" class="icon-btn" data-say="' + A.esc(w.word.split(',')[0]) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button>' +
          (w.word_type ? '<span class="tag">' + A.esc(w.word_type) + '</span>' : '') +
          '<span class="tag">' + (STATUS[w.status] || w.status) + (w.due_date && w.status !== 'moi' ? ' · ôn ' + A.esc(w.due_date.slice(8, 10) + '/' + w.due_date.slice(5, 7)) : '') + '</span></div>' +
          histLine(w) +
          (w.ipa ? '<div class="muted">' + A.esc(w.ipa) + '</div>' : '') +
          '<div style="font-weight:600;margin-top:4px">' + A.esc(w.meaning) + '</div>' +
          (w.prep_kasus ? '<div class="muted">Giới từ + Kasus: ' + A.esc(w.prep_kasus) + '</div>' : '') +
          (w.example ? '<div style="margin-top:6px">' + A.esc(w.example) +
            ' <button type="button" class="icon-btn" data-say="' + A.esc(w.example) + '" aria-label="Nghe câu mẫu">' + window.TWIcon('volume-2') + '</button></div>' +
            '<div class="muted">' + A.esc(w.example_vi || '') + '</div>' : '') +
          '<div class="sr-actions"><button type="button" class="btn ghost sm" data-word="' + w.id + '">Chi tiết & lịch sử</button>' +
          (w.status !== 'moi' && w.due_date > today ? '<button type="button" class="btn sm" data-relearn="' + w.id + '">' + window.TWIcon('repeat-2') + 'Vẫn phải tra, ôn lại</button>' : '') +
          '</div></div>';
      }).join('');
  }
})();
