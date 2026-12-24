// Hồ sơ năng lực cho cả app: 6 kỹ năng, 9 nhóm ngữ pháp, trình độ ước tính, tiến độ, chỗ nên luyện trước.
// Chỉ đọc dữ liệu đã có (ôn từ, động từ, Ngữ Pháp, Luyện đọc, Luyện nói, câu tự viết, câu AI). Cách tính: TWNap.profile.
(function () {
  'use strict';
  var N = window.TWNap, S = window.TWSprechen;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s == null ? '' : String(s)); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function btn(act, html, cls) { return '<button type="button" class="' + (cls == null ? 'btn' : cls) + '" data-hs="' + act + '">' + html + '</button>'; }
  var P = null, prog = null, owner = '';

  // Tối đa `max` dòng mới nhất trong khoảng ngày được tính.
  async function recent(table, cols, at, max, more) {
    var from = new Date(Date.now() - N.DAYS * 864e5).toISOString(), out = [];
    while (out.length < max) {
      var q = A().db().from(table).select(cols).gte(at, from); if (more) q = more(q);
      var r = await q.order(at, { ascending: false }).range(out.length, Math.min(out.length + 1000, max) - 1);
      if (r.error) throw r.error;
      out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) break;
    }
    return out;
  }
  async function count(table, f) { var r = await f(A().db().from(table).select('*', { count: 'exact', head: true })); if (r.error) throw r.error; return r.count || 0; }
  async function fetchAll() {
    var id = function (q) { return q; };
    var x = await Promise.all([
      window.TWGrammarUi.data(),
      recent('reviews', 'question_type, correct, reviewed_at', 'reviewed_at', 2000),
      recent('verb_reviews', 'verb_id, mode, correct, reviewed_at', 'reviewed_at', 1000),
      recent('reading_sets', 'meta, last, created_at', 'created_at', 200, function (q) { return q.gt('tries', 0); }),
      recent('sprechen_attempts', 'part, score, created_at', 'created_at', 200),
      recent('sentences', 'result, created_at', 'created_at', 500),
      recent('ai_answers', 'area, topic, level, correct, helped, first, created_at', 'created_at', 3000),
      count('words', function (q) { return q.in('status', ['dang_hoc', 'da_thuoc']); }),
      count('words', function (q) { return q.eq('status', 'da_thuoc'); }),
      count('verb_progress', id)
    ]);
    var lv = {}; window.TW_VERBS.forEach(function (v) { lv[v.id] = v.lv; });
    P = N.profile({ attempts: x[0].attempts, reviews: x[1], verbs: x[2], verbLv: lv, reading: x[3], speaking: x[4], sentences: x[5], answers: x[6], partLv: function (n) { return (S.part(n) || {}).lv; } });
    var spoken = {}; x[4].forEach(function (a) { if (a.score >= S.PASS) spoken[a.part] = 1; });
    prog = [['Giáo trình Ngữ Pháp', x[0].stats.learned, 14, 'ngày'], ['Luyện nói', Object.keys(spoken).length, 21, 'phần đạt'], ['Từ đã thuộc', x[8], x[7], 'từ trong kho'], ['Động từ đã học', x[9], window.TW_VERBS.length, 'động từ']];
  }

  async function open() {
    if (owner !== A().session().user.id) { P = null; owner = A().session().user.id; }
    A().show('hs-view'); window.scrollTo(0, 0);
    if (!P) $('hs-body').innerHTML = '<p class="muted small" style="margin:14px 6px">Đang tính từ các bài bạn đã làm…</p>';
    try { await fetchAll(); }
    catch (e) { P = null; $('hs-body').innerHTML = '<div class="msg err" style="display:block">Chưa tải được dữ liệu: ' + esc(A().err(e)) + '</div>' + btn('retry', ic('rotate-ccw') + 'Thử lại', 'btn sec'); return; }
    if (!$('hs-view').classList.contains('hidden')) render();
  }

  function row(x, act) {
    var none = x.pct == null, d = x.delta;
    return '<button type="button" class="hs-row" data-hs="' + act + '"><span class="hs-l"><span>' + esc(x.vi) + '</span><b>' + (none ? x.n + '/' + x.min + ' ' + (x.k === 'noi' ? 'lượt' : 'câu') : x.pct + '%') + '</b></span>' +
      '<span class="hs-bar" aria-hidden="true"><i class="' + x.tone + '" style="width:' + (none ? 0 : Math.max(3, x.pct)) + '%"></i></span>' +
      '<small><em class="' + x.tone + '">' + N.TONES[x.tone] + '</em>' + (x.src ? ' · ' + x.src : '') + (d ? ' · ' + (d > 0 ? 'tăng ' : 'giảm ') + Math.abs(d) + '% so với đợt trước' : '') + '</small></button>';
  }
  function render() {
    var h = '', have = P.skills.concat(P.groups).filter(function (x) { return x.pct != null; }).length;
    if (!P.total) h += '<div class="card gr-card"><h3>Chưa có dữ liệu</h3><p>Hồ sơ tự điền khi bạn ôn từ, làm bài Ngữ Pháp, đọc, nói hoặc làm câu hỏi AI. Mỗi mục cần ít nhất ' + N.MIN + ' câu (Nói cần 2 lượt chấm).</p>' + btn('nap', 'Làm câu hỏi đầu tiên') + '</div>';
    else {
      h += '<div class="card gr-card hs-lv"><small class="muted">Ước tính theo bài làm trong app</small><h3>' + (P.firm ? 'Bạn đang vững ở mức ' + P.firm : P.levels.some(function (l) { return l.pct != null; }) ? 'Chưa vững mức nào' : 'Chưa đủ mẫu để ước tính trình độ') + '</h3><div class="hs-lvs">' +
        P.levels.map(function (l) { return '<div class="' + l.tone + '"><b>' + l.k + '</b><span>' + (l.pct == null ? l.n + '/' + l.min + ' câu' : l.pct + '%') + '</span><small>' + N.TONES[l.tone] + '</small></div>'; }).join('') +
        '</div><p class="muted small">Đây không phải kết quả thi và chưa đo phần nghe, vì app chưa có bài luyện nghe.</p></div>';
      if (P.weak.length) h += '<div class="sec-h">Nên luyện trước</div><div class="card hs-weak">' + P.weak.map(function (x, i) { return '<div><span class="num">' + (i + 1) + '</span><span class="t"><b>' + esc(x.vi) + '</b><small>đúng ' + x.pct + '%</small></span>' + btn('go:' + x.k, 'Luyện ngay', 'btn soft sm') + '</div>'; }).join('') + '</div>';
      else if (have) h += '<div class="card gr-card"><p><b>Các mục đủ dữ liệu đều từ 80% trở lên.</b> Hãy tăng độ khó hoặc làm các mục còn ghi "Chưa đủ mẫu".</p></div>';
    }
    h += '<div class="sec-h">Kỹ năng</div><div class="card hs-list">' + P.skills.map(function (x) { return row(x, 'go:' + x.k); }).join('') + '</div>';
    h += '<div class="sec-h">Ngữ pháp theo nhóm</div><div class="card hs-list">' + P.groups.map(function (x) { return row(x, 'go:' + x.k); }).join('') + '</div>' + btn('topics', 'Xem chi tiết 62 chủ điểm ngữ pháp', 'btn sec');
    h += '<div class="sec-h">Tiến độ</div><div class="card hs-list">' + prog.map(function (x) { var p = x[2] ? Math.min(100, Math.round(x[1] / x[2] * 100)) : 0; return '<div class="hs-row"><span class="hs-l"><span>' + x[0] + '</span><b>' + x[1] + '/' + x[2] + '</b></span><span class="hs-bar" aria-hidden="true"><i class="prog" style="width:' + p + '%"></i></span><small>' + p + '% · ' + x[3] + '</small></div>'; }).join('') + '</div>';
    h += '<details class="card gr-card hs-how"><summary>Hồ sơ này được tính thế nào?</summary><ul><li>Mỗi thanh là tỉ lệ đúng của ' + N.WIN + ' câu gần nhất trong ' + N.DAYS + ' ngày. Dưới ' + N.MIN + ' câu thì ghi "Chưa đủ mẫu". Phần Nói lấy trung bình 5 lượt chấm gần nhất.</li><li><b>Vững</b>: từ 80%. <b>Đang tiến bộ</b>: 50 đến 79%. <b>Cần luyện</b>: dưới 50%.</li><li>Với bài Ngữ Pháp và câu hỏi AI, chỉ tính lần làm đầu tiên và câu bạn tự làm, không xem gợi ý.</li><li>Câu do AI soạn có thể dễ hoặc khó hơn đề thật, nên hãy xem đây là hướng dẫn để chọn bài luyện.</li><li>Màu của Tiến độ chỉ cho biết bạn đã học bao nhiêu, không nói lên trình độ.</li></ul></details>';
    $('hs-body').innerHTML = h;
  }
  function go(k) {
    var x = P.skills.concat(P.groups).filter(function (y) { return y.k === k; })[0]; if (!x) return;
    if (x.area === 'lesen') return window.TWLesenUi.open();
    if (x.area === 'noi') return window.TWSprechenUi.open();
    window.TWNapUi.open(x.area, { codes: x.codes });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-hs]'); if (!t) return;
    var v = t.getAttribute('data-hs').split(':');
    if (v[0] === 'home') A().home(); else if (v[0] === 'retry') open(); else if (v[0] === 'nap') window.TWNapUi.open(); else if (v[0] === 'topics') window.TWGrammarUi.topics(); else if (v[0] === 'go') go(v[1]);
  });
  window.TWHoSo = { open: open };
})();
