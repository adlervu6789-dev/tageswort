// Tra cứu nhanh (nút kính lúp), mở được ở mọi màn hình sau khi đăng nhập.
// Tìm trong Kho từ của người học (bảng words), Kho Tageswort (js/tra.js), Động từ và bài ngữ pháp.
// Mở chi tiết từ kết quả → nút "← Kết quả tra cứu" đưa về đúng màn hình cũ (phiên học, câu ôn đang làm…)
// và mở lại bảng tra cứu với kết quả cũ.
(function () {
  'use strict';
  var A = window.TWApp;
  var $ = function (id) { return document.getElementById(id); };
  var timer = null, lastQ = '';
  var ret = null; // { view, y, tabbar }: màn hình đang dùng trước khi mở chi tiết từ tra cứu
  var STATUS = { moi: 'chờ gieo', dang_hoc: 'trong vườn', da_thuoc: 'trong vườn' };

  function open() {
    if (!A.session()) return;
    $('search-modal').hidden = false;
    $('search-input').focus();
    $('search-input').select();
  }
  function close() { $('search-modal').hidden = true; }
  function curView() { var el = document.querySelector('#main > section:not(.hidden)'); return el ? el.id : null; }

  // Mở chi tiết (từ trong Kho từ hoặc động từ) mà không làm mất màn hình đang dùng.
  function openDetail(kind, id, ids) {
    var v = curView();
    // Đang xem chi tiết mở từ tra cứu rồi lại tra tiếp: giữ nguyên chỗ quay về ban đầu.
    if (!(ret && (v === 'word-view' || v === 'verb-view' || v === 'gr-look-view'))) {
      ret = { view: v, y: window.scrollY, tabbar: document.body.classList.contains('has-tabbar') };
    }
    close();
    if (kind === 'verb') window.TWVerbs.showFromSearch(id, ids);
    else if (kind === 'gram') window.TWGrammarUi.look(id);
    else window.TWBank.detail(id, 'search');
    // Đang ở màn không có thanh tab (phiên học, ôn tập…) thì giữ ẩn, tránh lỡ tay thoát ra.
    if (!ret.tabbar) document.body.classList.remove('has-tabbar');
  }
  function back() {
    if (!ret || !ret.view) return false;
    var r = ret; ret = null;
    window.TWApp.show(r.view);
    window.scrollTo(0, r.y || 0);
    open();
    return true;
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-open-search]')) open();
    var sw = e.target.closest('[data-sword]');
    if (sw) return openDetail('word', sw.getAttribute('data-sword'));
    var sv = e.target.closest('[data-sverb]');
    if (sv) {
      var ids = Array.prototype.map.call($('search-results').querySelectorAll('[data-sverb]'), function (b) { return b.getAttribute('data-sverb'); });
      return openDetail('verb', sv.getAttribute('data-sverb'), ids);
    }
    var sg = e.target.closest('[data-sgram]');
    if (sg) return openDetail('gram', sg.getAttribute('data-sgram'));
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
    if (w.status === 'moi') return '<div class="muted small">Đang ở túi hạt giống: chưa đặt câu nên chưa vào Kho từ, chưa ôn.</div>';
    return '<div class="muted small">Đã ôn ' + st.total + ' lần' + (st.rate == null ? '' : ' · đúng ' + st.rate + '%') +
      ' · quên ' + (w.lapses || 0) + ' lần' + (st.lookups ? ' · tra lại ' + st.lookups + ' lần' : '') + '</div>';
  }

  async function run() {
    // Bỏ ký tự đặc biệt của cú pháp lọc để tránh lỗi truy vấn.
    var q = A.cleanQuery($('search-input').value).replace(/[,()%*\\]/g, ' ').replace(/\s+/g, ' ');
    if (q === lastQ) return;
    lastQ = q;
    var box = $('search-results');
    if (q.length < 2) { box.innerHTML = '<p class="muted">Gõ ít nhất 2 ký tự.</p>'; return; }
    var COLS = 'id, word, word_type, ipa, meaning, prep_kasus, example, example_vi, status, due_date, lapses, reflex_answers(correct, created_at), fruits(step, due_date, picked_at), reviews(correct, question_type, reviewed_at)';
    var like = '%' + q + '%', today = window.TWSrs.localDate(0);
    var res = await A.db().from('words')
      .select(COLS)
      .or('word.ilike.' + like + ',meaning.ilike.' + like + ',example.ilike.' + like + ',example_vi.ilike.' + like + ',prep_kasus.ilike.' + like)
      .order('word').limit(30);
    // Gõ nghĩa không dấu ("nha") mà không ra gì: tìm lại với nguyên âm bất kỳ rồi lọc lại cho đúng.
    if (!res.error && !res.data.length && q === lastQ && /^[\x20-\x7e]+$/.test(q) && q.replace(/[aeiouyd\s]/gi, '').length >= 2) {
      var G = window.TWGrammar, r2 = await A.db().from('words').select(COLS).ilike('meaning', '%' + q.replace(/[aeiouyd]/gi, '_') + '%').order('word').limit(200);
      if (!r2.error) res.data = r2.data.filter(function (w) { return G.finds(G.findText(w.meaning), q); }).slice(0, 30);
    }
    if (q !== lastQ) return; // đã gõ tiếp
    if (res.error) { box.innerHTML = '<p class="msg err" style="display:block">' + A.esc(A.err(res.error)) + '</p>'; return; }
    // Chỉ coi là "đã có" khi trùng đúng từ (bỏ mạo từ/sich); trùng một phần (Haus ⊂ Haushalt) vẫn cho thêm.
    var key = window.TWPrompts.wordKey(q);
    var exact = res.data.some(function (w) { return window.TWPrompts.wordKey(w.word) === key; });
    // Kho Tageswort: từ chưa có trong kho của người học, thêm thẳng vào túi được. Không tải được thì các phần khác vẫn hiện.
    var seeds = [];
    try { await window.TWTra.load(); seeds = window.TWTra.find(q).store.filter(function (x) { return x.seed; }); } catch (e) { /* bỏ qua */ }
    if (q !== lastQ) return;
    var inStore = seeds.some(function (x) { return window.TWPrompts.wordKey(x.show) === key; }), seedHtml = window.TWTra.section('Kho Tageswort', seeds);
    var add = exact || inStore ? '' : A.addBox(q);
    var verbs = window.TWVerb && window.TW_VERBS ? window.TWVerb.search(window.TW_VERBS, q, 20) : [];
    var gram = window.TWGrammarUi ? window.TWGrammarUi.find(q) : { hit: [], more: [] };
    if (!res.data.length && !seeds.length && !verbs.length && !gram.hit.length && !gram.more.length) { box.innerHTML = '<p class="muted">Không tìm thấy "' + A.esc(q) + '".</p>' + add; return; }
    box.innerHTML = add + '<h3 class="sr-sec">Kho từ <span class="muted small">' + (res.data.length ? res.data.length + ' kết quả' + (res.data.length === 30 ? ' (hiện tối đa 30)' : '') : 'không có') + '</span></h3>' +
      res.data.map(function (w) {
        return '<div class="wcard"><div class="sr-head"><b>' + A.esc(w.word) + '</b>' +
          '<button type="button" class="icon-btn" data-say="' + A.esc(w.word.split(',')[0]) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button>' +
          (w.word_type ? window.TWUi.tag(w.word_type) : '') +
          '<span class="tag">' + (STATUS[w.status] || w.status) + (w.due_date && w.status !== 'moi' ? ' · ôn ' + A.esc(w.due_date.slice(8, 10) + '/' + w.due_date.slice(5, 7)) : '') + '</span></div>' +
          histLine(w) +
          (w.ipa ? '<div class="muted">' + A.esc(w.ipa) + '</div>' : '') +
          '<div style="font-weight:600;margin-top:4px">' + A.esc(w.meaning) + '</div>' +
          (w.prep_kasus ? '<div class="muted">Giới từ + Kasus: ' + A.esc(w.prep_kasus) + '</div>' : '') +
          (w.example ? '<div style="margin-top:6px">' + A.esc(w.example) +
            ' <button type="button" class="icon-btn" data-say="' + A.esc(w.example) + '" aria-label="Nghe câu mẫu">' + window.TWIcon('volume-2') + '</button></div>' +
            '<div class="muted">' + A.esc(w.example_vi || '') + '</div>' : '') +
          '<div class="sr-actions"><button type="button" class="btn ghost sm" data-sword="' + w.id + '">Chi tiết & lịch sử</button>' +
          (w.status !== 'moi' && w.due_date > today ? '<button type="button" class="btn sm" data-relearn="' + w.id + '">' + window.TWIcon('repeat-2') + 'Vẫn phải tra, ôn lại</button>' : '') +
          '</div></div>';
      }).join('') + seedHtml + (gram.hit.length ? gramHtml(gram) + verbHtml(verbs) : verbHtml(verbs) + gramHtml(gram));
  }

  // Bài ngữ pháp: khớp tên bài trước; bài chỉ nhắc đến chữ này thì hiện tối đa 5 bài.
  function gramHtml(g) {
    var list = g.hit.slice(0, 8).concat(g.more.slice(0, g.hit.length ? 2 : 5));
    if (!list.length) return '';
    return '<h3 class="sr-sec">Ngữ pháp <span class="muted small">' + list.length + ' bài</span></h3>' + list.map(function (c) {
      var t = window.TWGrammar.topic(c);
      return '<div class="wcard"><div class="sr-head"><b>' + A.esc(t.vi) + '</b><span class="tag c-blue">' + t.lv + '</span></div><div class="muted" lang="de">' + A.esc(t.de) + '</div>' +
        '<div class="sr-actions"><button type="button" class="btn ghost sm" data-sgram="' + c + '">Đọc bài này</button></div></div>';
    }).join('');
  }

  function verbHtml(verbs) {
    if (!verbs.length) return '';
    return '<h3 class="sr-sec">Động từ <span class="muted small">' + verbs.length + ' kết quả' + (verbs.length === 20 ? ' (hiện tối đa 20)' : '') + '</span></h3>' +
      verbs.map(function (v) {
        var inf = v.v.replace(/\|/g, '');
        return '<div class="wcard"><div class="sr-head"><b>' + A.esc(inf) + '</b>' +
          '<button type="button" class="icon-btn" data-say="' + A.esc(inf.replace(/\(.*?\)/g, '').trim()) + '" aria-label="Nghe">' + window.TWIcon('volume-2') + '</button>' +
          window.TWUi.tag(v.lv) + '</div>' +
          '<div style="font-weight:600;margin-top:4px">' + A.esc(v.m) + '</div>' +
          '<div class="muted">' + A.esc(v.p[2]) + ' · ' + A.esc(v.pt) + ' · ' + A.esc(v.pf) + '</div>' +
          (v.ex ? '<div style="margin-top:6px">' + A.esc(v.ex) + '</div>' : '') +
          '<div class="sr-actions"><button type="button" class="btn ghost sm" data-sverb="' + A.esc(v.id) + '">Chia đủ ngôi & lịch ôn</button></div></div>';
      }).join('');
  }

  window.TWSearch = { open: open, back: back };
})();
