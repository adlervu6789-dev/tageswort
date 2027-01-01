// Tra từ: tìm trong kho của người học trước, rồi Kho Tageswort và 461 động từ. Dùng trong bong bóng (js/gop-y.js) và kính lúp ở đầu trang (js/search.js).
// Kho Tageswort tải một lần khi tra lần đầu rồi tìm ngay trên máy; kho của người học tải lại mỗi lần mở vì có thể vừa đổi.
(function () {
  'use strict';
  var C = window.TWTraCore, S = window.TWSeedCore, A = window.TWApp, P = window.TWPrompts;
  var esc = function (s) { return A.esc(s); };
  var store = null, loading = null, mine = [], uid = null, got = {};
  var STATUS = { moi: 'Trong túi hạt giống', dang_hoc: 'Trong vườn', da_thuoc: 'Trong vườn' };

  async function pages(make) { // Supabase trả tối đa 1000 dòng/lần
    for (var out = [], at = 0; ; at += 1000) {
      var r = await make().range(at, at + 999); if (r.error) throw r.error;
      out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) return out;
    }
  }
  function loadStore() {
    if (store) return Promise.resolve();
    return loading = loading || (async function () {
      try {
        var rows = await pages(function () { return A.db().from('seed_words').select('id, word, word_type, article, plural, verb_forms, prep_kasus, ipa, level, meaning, meanings, example, example_vi').order('id'); });
        var list = rows.map(function (s) { return C.index({ key: 's' + s.id, seed: s, show: S.show(s), head: s.word, forms: [s.plural, s.verb_forms], vi: [s.meaning].concat(s.meanings || []) }); });
        var has = {}; list.forEach(function (x) { has[P.wordKey(x.show)] = 1; });
        (window.TW_VERBS || []).forEach(function (v) {
          var inf = v.v.replace(/\|/g, '');
          if (!has[P.wordKey(v.v)]) list.push(C.index({ key: 'v' + v.id, verb: v, show: v.v, head: inf, forms: (v.p || []).concat([v.pt, v.pf]), vi: [v.m] }));
        });
        list.forEach(function (x) { got[x.key] = x; }); store = list;
      } finally { loading = null; }
    })();
  }
  async function loadMine() {
    var me = A.session().user.id;
    if (uid !== me) { mine = []; uid = me; }
    if (A.isOwner()) { mine = []; return; } // tài khoản quản trị không có kho riêng
    var rows = await pages(function () { return A.db().from('words').select('id, word, word_type, ipa, meaning, prep_kasus, example, example_vi, status').order('id'); });
    if (uid === me) mine = rows.map(function (w) { return C.index({ key: 'm' + w.id, own: w, show: w.word, head: w.word, vi: [w.meaning] }); });
  }
  function load() { return Promise.all([loadMine(), loadStore()]); }
  function owned(x) { var k = P.wordKey(x.show); return mine.filter(function (m) { return P.wordKey(m.show) === k && P.sameWord(m.show, x.show); })[0]; }
  // Từ đã có trong kho của người học chỉ hiện một lần, ở phần của họ.
  function find(q) {
    var m = C.find(mine, q, 10), s = store ? C.find(store, q, 40) : [];
    s.forEach(function (x) { var o = owned(x); if (o && m.indexOf(o) < 0) m.push(o); });
    return { mine: m, store: s.filter(function (x) { return !owned(x); }).slice(0, 20) };
  }

  function card(x) {
    var own = x.own, s = x.seed, v = x.verb, w = own || s || {};
    var say = x.show.split(',')[0], ex = v ? v.ex : w.example, prep = w.prep_kasus;
    var full = own ? standard(x) : s, type = v ? 'Verb' : w.word_type, lv = s ? s.level : v ? v.lv : '';
    var forms = v ? [v.p[2], v.pt, v.pf].filter(Boolean).join(', ') : full ? full.verb_forms || (full.plural ? 'Số nhiều: ' + full.plural : '') : '';
    var more = s ? (s.meanings || []).filter(function (m) { return s.meaning.toLowerCase().indexOf(m.toLowerCase()) < 0; }).slice(0, 4).join(', ') : '';
    return '<div class="wcard tra-c"><div class="sr-head"><b lang="de">' + esc(x.show.replace(/\|/g, '')) + '</b>' + listen(say, 'Nghe từ') + (type ? window.TWUi.tag(type) : '') + (lv ? window.TWUi.tag(lv) : '') +
      (own ? '<span class="tag green">' + STATUS[own.status] + '</span>' : '') + '</div>' +
      '<div class="tra-m">' + esc(v ? v.m : w.meaning) + (more ? '<span class="muted">, ' + esc(more) + '</span>' : '') + '</div>' +
      (forms ? '<div class="muted small" lang="de">' + esc(forms) + '</div>' : '') + (prep ? '<div class="muted small" lang="de">' + esc(prep) + '</div>' : '') +
      (ex ? '<div class="tra-e"><span lang="de">' + esc(ex) + '</span>' + listen(ex, 'Nghe câu mẫu') + '</div>' + (w.example_vi ? '<div class="muted small">' + esc(w.example_vi) + '</div>' : '') : '') +
      (own || A.isOwner() ? '' : '<div class="sr-actions"><button type="button" class="btn sec sm" data-tra-add="' + esc(x.key) + '">' + window.TWIcon('plus') + (v ? 'Thêm vào danh sách chuẩn bị' : 'Thêm vào túi hạt giống') + '</button></div>') + '</div>';
  }
  // Từ của người học không lưu riêng số nhiều, dạng chia: lấy từ kho chuẩn nếu có.
  function standard(x) { var k = P.wordKey(x.show), h = (store || []).filter(function (s) { return s.seed && P.wordKey(s.show) === k && P.sameWord(s.show, x.show); })[0]; return h && h.seed; }
  function listen(t, label) { return '<button type="button" class="icon-btn" data-tra-say="' + esc(t) + '" aria-label="' + label + '">' + window.TWIcon('volume-2') + '</button>'; }
  function section(title, list) { return list.length ? '<h3 class="sr-sec">' + title + ' <span class="muted small">' + list.length + '</span></h3>' + list.map(card).join('') : ''; }
  // Kết quả đầy đủ cho bong bóng.
  function html(q) {
    if (C.query(q).length < 2) return '<p class="muted small">Gõ tiếng Đức hoặc tiếng Việt, không dấu cũng được.</p>';
    var r = find(q), none = !r.mine.length && !r.store.length, w = A.cleanQuery(q);
    return section('Kho của bạn', r.mine) + section('Kho Tageswort và động từ', r.store) +
      (none ? '<p class="muted">Chưa có từ "' + esc(w) + '" trong các kho.</p>' + (P.looksGerman(w) && !A.isOwner() ? '<button type="button" class="btn sec sm" data-tra-prep="' + esc(w) + '">' + window.TWIcon('plus') + 'Thêm vào danh sách chuẩn bị</button>' : '') : '');
  }

  function done(b, t) { b.outerHTML = '<span class="tra-ok">' + window.TWIcon('check') + esc(t) + '</span>'; }
  function prep(b, word) {
    var r = A.addToPrep(word);
    if (r.status === 'fail') return window.TWUi.toast('Trình duyệt chặn lưu tạm, chưa thêm được');
    done(b, r.status === 'added' ? 'Đã thêm vào danh sách chuẩn bị' : 'Đã có trong danh sách chuẩn bị');
  }
  async function add(b) {
    var x = got[b.getAttribute('data-tra-add')]; if (!x) return;
    if (x.verb) return prep(b, x.show.replace(/\|/g, ''));
    b.disabled = true;
    try {
      await loadMine(); // có thể vừa thêm ở màn khác hoặc máy khác
      if (!owned(x)) { var r = await A.db().from('words').insert([S.toRow(x.seed)]); if (r.error) throw r.error; await loadMine(); }
      window.TWGarden.setQueue(mine.filter(function (m) { return m.own.status === 'moi'; }).length); A.recheck();
      done(b, 'Đã có trong túi hạt giống');
    } catch (e) { b.disabled = false; window.TWUi.toast('Chưa thêm được: ' + A.err(e)); }
  }
  // Trả về true nếu cú chạm thuộc về một kết quả tra từ.
  function click(e) {
    var b = e.target.closest && e.target.closest('[data-tra-say], [data-tra-add], [data-tra-prep]'); if (!b) return false;
    if (b.hasAttribute('data-tra-say')) window.twSpeak(b.getAttribute('data-tra-say'), true);
    else if (b.hasAttribute('data-tra-add')) add(b); else prep(b, b.getAttribute('data-tra-prep'));
    return true;
  }
  document.addEventListener('click', click);

  window.TWTra = { load: load, loadStore: loadStore, loadMine: loadMine, ready: function () { return !!store; }, find: find, html: html, section: section, click: click };
})();
