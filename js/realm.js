// Việc nên làm ngay ở đầu mỗi giới nền tảng (Midgard, Svartalfheim, Jötunheim, Hel).
// suggest() chọn một việc duy nhất từ số liệu của giới, kiểm thử được bằng Node.
(function (root) {
  'use strict';

  function one(title, sub, btn, icon, act) { return { title: title, sub: sub, btn: btn, icon: icon, act: act }; }
  var PICK = {
    // d: due = từ đến hạn, queue = từ trong hàng chờ, words = từ trong kho
    1: function (d) {
      if (d.due) return one('Ôn ' + d.due + ' từ sắp quên', 'Khoảng ' + Math.max(1, Math.round(d.due / 3)) + ' phút. Ôn đúng lúc này thì nhớ lâu nhất.', 'Ôn ngay', 'rotate-ccw', 'review');
      if (d.queue) return one('Đặt câu với ' + d.queue + ' từ đang chờ', 'Từ chỉ vào Kho từ khi bạn đã tự đặt câu với nó.', 'Học ngay', 'book-open', 'learn');
      if (d.words) return one('Thêm từ mới', 'Hôm nay không còn từ nào cần ôn.', 'Chuẩn bị từ', 'feather', 'prep');
      return one('Nạp những từ đầu tiên', 'Gõ các từ bạn vừa gặp, nhờ AI tra cứu rồi dán kết quả vào đây.', 'Chuẩn bị từ', 'feather', 'prep');
    },
    // d: due = chủ điểm đến hạn, next = ngày kế tiếp { n, vi, going }, err = không tải được
    2: function (d) {
      if (d.err) return one('Lộ trình 14 ngày', 'Chưa tải được tiến độ của bạn. Bạn vẫn mở được bài học.', 'Mở lộ trình', 'play', 'gram');
      if (d.due) return one('Ôn ' + d.due + ' chủ điểm đến hạn', 'Trả lời vài câu ngắn trước khi học bài mới.', 'Ôn ngay', 'repeat-2', 'gram-prac');
      if (d.next) return one((d.next.going ? 'Học tiếp Ngày ' : 'Bắt đầu Ngày ') + d.next.n, d.next.vi, d.next.going ? 'Học tiếp' : 'Bắt đầu', 'play', 'gram-day');
      return one('Luyện chủ điểm còn yếu', 'Bạn đã học hết 14 ngày. App chọn câu theo chỗ bạn hay sai.', 'Luyện ngay', 'zap', 'gram-prac');
    },
    // d: due = động từ đến hạn, next = động từ chưa học { v, m, lv }
    3: function (d) {
      if (d.due) return one('Ôn ' + d.due + ' động từ đến hạn', 'Chia ngôi và dùng thì, mỗi lượt tối đa 20 câu.', 'Ôn ngay', 'rotate-ccw', 'verb-review');
      if (d.next) return one('Học động từ ' + d.next.v, d.next.m + ' · ' + d.next.lv + '. Xem bảng chia rồi bấm Học nhanh để nhớ.', 'Học ngay', 'book-a', 'verb-next');
      return one('Luyện động từ', 'Bạn đã học hết 461 động từ. Luyện lại để nhớ lâu.', 'Luyện ngay', 'zap', 'verb-tab');
    },
    // d: due = câu sai đến hạn, flag = lỗi lặp lại nhiều { code, label, n }, wait = câu còn chờ, near = ngày gần nhất, all = tổng câu sai
    4: function (d) {
      if (d.due) return one('Viết lại ' + d.due + ' câu sai', 'Sửa câu cũ cho đúng. App tự chấm, không cần AI.', 'Viết lại', 'pencil', 'err-run');
      if (d.flag) return one('Luyện lỗi ' + d.flag.label, 'Bạn mắc lỗi này ' + d.flag.n + ' lần trong 30 ngày qua.', 'Luyện ngay', 'zap', 'err-top');
      if (d.wait) return one('Hôm nay không có câu nào đến hạn', 'Lần viết lại gần nhất: ' + d.near + '.', 'Xem Sổ lỗi', 'notebook-pen', 'err');
      if (d.all) return one('Bạn đã sửa hết các câu sai', 'Lỗi mới sẽ tự vào đây khi bạn đặt câu ở Midgard.', 'Xem Sổ lỗi', 'notebook-pen', 'err');
      return one('Chưa có lỗi nào được ghi', 'Lỗi đến từ những câu bạn đặt ở Midgard. AI chấm sai câu nào, câu đó vào đây.', 'Đến Midgard', 'chevron-right', 'midgard');
    }
  };
  function suggest(n, d) { return PICK[n](d); }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { suggest: suggest }; return; }

  var data = {};
  function A() { return root.TWApp; }
  function id(x) { return document.getElementById(x); }
  var GO = {
    review: function () { id('review-start').click(); }, learn: function () { id('go-learn').click(); }, prep: function () { A().openPrep(); },
    gram: function () { root.TWGrammarUi.open(); }, 'gram-prac': function () { root.TWGrammarUi.go('prac'); }, 'gram-day': function () { root.TWGrammarUi.go('day', data[2].next.n); },
    'verb-review': function () { root.TWVerbs.reviewDue(); }, 'verb-next': function () { root.TWVerbs.learnNext(); }, 'verb-tab': function () { root.TWVerbs.open('review'); },
    'err-run': function () { root.TWErrors.redo(); }, 'err-top': function () { root.TWErrors.open(data[4].flag.code); }, err: function () { root.TWErrors.open(); }, midgard: function () { A().openRealm(1); }
  };
  function paint(n, d) {
    var box = id('rl-now-' + n), s = suggest(n, d), e = A().esc; data[n] = d;
    box.innerHTML = '<div class="rl-now-t"><small>Nên làm ngay</small><b>' + e(s.title) + '</b><p>' + e(s.sub) + '</p></div>' +
      '<button type="button" class="btn" data-now="' + s.act + '">' + root.TWIcon(s.icon) + e(s.btn) + '</button>';
  }
  // Đổi tài khoản: không để lại số liệu của người trước.
  function reset() {
    data = {};
    [1, 2, 3, 4].forEach(function (n) { id('rl-now-' + n).innerHTML = '<div class="rl-now-t"><small>Nên làm ngay</small><p>Đang tải…</p></div>'; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-now]'); if (b) GO[b.getAttribute('data-now')]();
  });
  root.TWRealm = { paint: paint, reset: reset };
})(this);
