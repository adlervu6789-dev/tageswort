// Hồ sơ năng lực: trình độ ước tính, việc nên luyện tiếp, từng kỹ năng theo từng mức; mục Hành trình do js/journey.js vẽ, mục Valkyrie nằm sẵn trong index.html.
// Chỉ đọc dữ liệu đã có (ôn từ, động từ, Ngữ Pháp, Luyện đọc, Luyện nói, câu tự viết, câu AI). Cách tính: TWNap.profile.
(function () {
  'use strict';
  var N = window.TWNap, S = window.TWSprechen;
  var $ = function (id) { return document.getElementById(id); };
  function A() { return window.TWApp; }
  function esc(s) { return A().esc(s == null ? '' : String(s)); }
  function ic(n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function btn(act, html, cls) { return '<button type="button" class="' + (cls == null ? 'btn' : cls) + '" data-hs="' + act + '">' + html + '</button>'; }
  var ALL = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  // Kỹ năng đo bằng bài của một giới còn khoá: hiện "Sắp mở", không gợi ý luyện.
  function locked(k) { return k === 'doc' ? !window.TWOpen.any([5, 9]) : k === 'noi' && !window.TWOpen.is(8); }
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
      recent('sprechen_attempts', 'part, score, input, created_at', 'created_at', 200),
      recent('sentences', 'result, created_at', 'created_at', 500),
      recent('ai_answers', 'area, topic, level, correct, helped, first, created_at', 'created_at', 3000),
      count('words', function (q) { return q.in('status', ['dang_hoc', 'da_thuoc']); }),
      count('words', function (q) { return q.eq('status', 'da_thuoc'); }),
      count('verb_progress', id)
    ]);
    var lv = {}; window.TW_VERBS.forEach(function (v) { lv[v.id] = v.lv; });
    P = N.profile({ skip: ['doc', 'noi'].filter(locked), attempts: x[0].attempts, reviews: x[1], verbs: x[2], verbLv: lv, reading: x[3], speaking: x[4], sentences: x[5], answers: x[6], partLv: function (n) { return (S.part(n) || {}).lv; } });
    var spoken = {}; x[4].forEach(function (a) { if (a.score >= S.PASS && a.input !== 'text') spoken[a.part] = 1; });
    prog = [['Giáo trình Ngữ Pháp', x[0].stats.learned, 14, 'ngày'], ['Luyện nói', Object.keys(spoken).length, 21, 'phần đạt'], ['Từ đã thuộc', x[8], x[7], 'từ trong kho'], ['Động từ đã học', x[9], window.TW_VERBS.length, 'động từ']].filter(function (x) { return x[0] !== 'Luyện nói' || !locked('noi'); });
  }

  async function open() {
    if (owner !== A().session().user.id) { P = null; owner = A().session().user.id; }
    setTab('nl'); A().show('hs-view'); window.scrollTo(0, 0);
    window.TWJourney.paintHoso();
    if (!P) $('hs-body').innerHTML = '<p class="muted small" style="margin:14px 6px">Đang tính từ các bài bạn đã làm…</p>';
    try { await fetchAll(); }
    catch (e) { P = null; $('hs-body').innerHTML = '<div class="msg err" style="display:block">Chưa tải được dữ liệu: ' + esc(A().err(e)) + '</div>' + btn('retry', ic('rotate-ccw') + 'Thử lại', 'btn sec'); return; }
    if (!$('hs-view').classList.contains('hidden')) render();
  }

  // Một mức của một kỹ năng: thanh đầy theo tỉ lệ đúng; chưa đủ câu thì ghi còn thiếu gì.
  function lvCell(l, unit) {
    var none = l.pct == null, p = none ? Math.min(100, l.n / l.need * 100) : l.pct;
    var txt = !l.n ? 'Chưa đo' : none ? (l.n < l.need ? l.n + '/' + l.need + ' ' + unit : l.days + '/' + l.span + ' ngày') : l.pct + '%';
    return '<span class="hv-l ' + l.tone + '"><span class="hs-bar" aria-hidden="true"><i class="' + l.tone + '" style="width:' + (l.n ? Math.max(4, p) : 0) + '%"></i></span><b>' + l.k + (l.tone === 'ok' ? ic('check') : '') + '</b><small>' + txt + '</small></span>';
  }
  function soonRow(vi, n) { return '<div class="hv-row"><span class="hv-h"><b>' + vi + '</b><em>' + window.TWOpen.label(n) + '</em></span></div>'; }
  function skillRow(s) {
    if (locked(s.k)) return soonRow(esc(s.vi), s.k === 'noi' ? 8 : 5);
    var word = s.cap === null ? 'Chưa đủ mẫu' : s.under ? 'Dưới ' + s.under : 'Vững ' + s.level;
    return '<button type="button" class="hv-row" data-hs="go:' + s.k + '"><span class="hv-h"><b>' + esc(s.vi) + '</b><em class="' + (s.level ? 'ok' : '') + '">' + word + '</em>' + ic('chevron-right') + '</span>' +
      '<span class="hv-ls n' + s.levels.length + '">' + s.levels.map(function (l) { return lvCell(l, s.k === 'noi' ? 'lượt' : 'câu'); }).join('') + '</span></button>';
  }
  function groupRow(x) {
    var none = x.pct == null;
    return '<button type="button" class="hs-row" data-hs="go:' + x.k + '"><span class="hs-l"><span>' + esc(x.vi) + '</span><b>' + (none ? x.n + '/' + x.min + ' câu' : x.pct + '%') + '</b></span>' +
      '<span class="hs-bar" aria-hidden="true"><i class="' + x.tone + '" style="width:' + (none ? 0 : Math.max(3, x.pct)) + '%"></i></span><small><em class="' + x.tone + '">' + N.TONES[x.tone] + '</em></small></button>';
  }
  function levelCard() {
    var at = P.level ? ALL.indexOf(P.level) : -1, open = ALL.indexOf('B1'), next = at < open ? ALL[at + 1] : '';
    var few = !P.lows.length, head = few ? 'Chưa đủ dữ liệu' : P.level ? 'Vững ' + P.level : 'Đang xây ' + next;
    var text = few ? 'Cần đo được ít nhất ' + N.ENOUGH + ' kỹ năng. Bạn đã có ' + P.known + '.' :
      'Đo được ' + P.known + '/7 kỹ năng. ' + (next ? 'Để lên ' + next + ', hãy luyện ' + P.lows.join(', ') + '.' : 'Đây là mức cao nhất app đo được lúc này.');
    return '<div class="card hv-lv"><small class="muted">Trình độ ước tính</small><h2>' + head + '</h2><p>' + text + '</p><div class="hv-track" role="img" aria-label="' + (P.level ? 'Đang vững ' + P.level : 'Chưa vững mức nào') + '">' +
      ALL.map(function (k, i) { return '<span class="' + (i <= at ? 'on' : i > open ? 'soon' : k === next && !few ? 'next' : '') + '"><i></i><b>' + k + '</b></span>'; }).join('') +
      '</div><p class="muted small">Không phải kết quả thi. B2 đến C2 mở khi app có thêm bài ở các mức này.</p></div>';
  }
  function stepsCard() {
    if (!P.steps.length) return '<h2 class="h-sec">Luyện gì tiếp</h2><div class="card gr-card"><p>Bạn đã vững mọi mức app đo được. Hãy giữ nhịp ôn mỗi ngày.</p></div>';
    return '<h2 class="h-sec">Luyện gì tiếp</h2><div class="card hv-next">' + P.steps.map(function (x, i) {
      return '<div><span class="t"><b>' + esc(x.vi) + ' ' + x.lv + '</b><small>' + x.why + '</small></span>' + btn('step:' + i, 'Luyện', 'btn sm' + (i ? ' soft' : '')) + '</div>';
    }).join('') + '</div>';
  }
  function render() {
    var weak = P.groups.filter(function (g) { return g.pct != null && g.pct < 80; }).length;
    $('hs-body').innerHTML = '<div class="hv-grid"><div>' + levelCard() + stepsCard() + '</div><div class="hv-s">' +
      '<h2 class="h-sec">Bảy kỹ năng</h2><div class="card hv-list">' + '<p class="muted small" style="margin:10px 0 2px"><b>Chưa đo</b> không có nghĩa là bạn chưa học. App chỉ tính câu mới do bạn tự làm, không xem gợi ý hay đáp án.</p>' + P.skills.map(skillRow).join('') +
      soonRow('Nghe', 6) + '</div></div><div>' +
      '<details class="card gr-card hs-how"><summary>9 nhóm ngữ pháp<small>' + (weak ? weak + ' nhóm cần luyện thêm' : 'Xem từng nhóm') + '</small>' + ic('chevron-down') + '</summary><div class="hs-list">' + P.groups.map(groupRow).join('') + '</div>' + btn('topics', 'Xem 62 chủ điểm', 'btn sec') + '</details>' +
      '<details class="card gr-card hs-how"><summary>Đã học được bao nhiêu<small>Khối lượng, không nói lên trình độ</small>' + ic('chevron-down') + '</summary><div class="hs-list">' + prog.map(function (x) { var p = x[2] ? Math.min(100, Math.round(x[1] / x[2] * 100)) : 0; return '<div class="hs-row"><span class="hs-l"><span>' + x[0] + '</span><b>' + x[1] + '/' + x[2] + ' ' + x[3] + '</b></span><span class="hs-bar" aria-hidden="true"><i class="prog" style="width:' + p + '%"></i></span></div>'; }).join('') + '</div></details>' +
      '<details class="card gr-card hs-how"><summary>Trình độ được tính thế nào?' + ic('chevron-down') + '</summary><ul>' +
      '<li>Mỗi kỹ năng đo riêng ở từng mức, bằng ' + N.RULE.win + ' câu mới nhất trong ' + N.DAYS + ' ngày.</li>' +
      '<li>Cần ít nhất ' + N.RULE.need + ' câu, làm trong ' + N.RULE.span + ' ngày khác nhau. Phần Nói cần 3 lượt chấm bằng file ghi âm trong 2 ngày, bài gõ chữ không tính.</li>' +
      '<li><b>Vững</b> là đúng từ 80%. Làm càng ít câu thì càng phải đúng nhiều mới được công nhận.</li>' +
      '<li>Trình độ chung lấy theo kỹ năng thấp nhất trong các kỹ năng đã đo được.</li>' +
      '<li>Chỉ tính lần làm đầu tiên và câu bạn tự làm, không xem gợi ý. Riêng ôn động từ tính mọi lần ôn.</li>' +
      '<li>Ôn từ trong Kho từ và câu bạn tự viết chưa có trình độ, nên chưa tính vào đây. Để đo Từ vựng, hãy làm câu hỏi AI.</li>' +
      '<li>Câu do AI soạn có thể dễ hoặc khó hơn đề thật. Thời gian học và huy hiệu không làm tăng trình độ.</li></ul></details></div></div>';
  }
  function setTab(k) {
    ['nl', 'hh', 'vk'].forEach(function (x) { $('hs-tab-' + x).classList.toggle('on', x === k); $('hs-tab-' + x).setAttribute('aria-selected', x === k); });
    $('hs-body').hidden = k !== 'nl'; $('hs-journey').hidden = k !== 'hh'; $('hs-vk').hidden = k !== 'vk';
  }
  // step: { codes, lv } khi bấm từ "Luyện gì tiếp".
  async function go(k, step) {
    var x = P.skills.concat(P.groups).filter(function (y) { return y.k === k; })[0]; if (!x) return;
    if (x.area === 'lesen') return window.TWLesenUi.open();
    if (x.area === 'noi') return window.TWSprechenUi.open();
    if (x.area === 'verb') return window.TWVerbs.open('review');
    if (x.area === 'gram' && (step || x).codes.length) { try { if (await window.TWGrammarUi.practice((step || x).codes)) return; } catch (e) { return window.TWUi.toast(A().err(e)); } }
    window.TWNapUi.open(x.area, step ? { codes: step.codes, level: step.lv } : { codes: x.codes });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-hs]'); if (!t) return;
    var v = t.getAttribute('data-hs').split(':');
    if (v[0] === 'home') A().home(); else if (v[0] === 'retry') open(); else if (v[0] === 'nap') window.TWNapUi.open(); else if (v[0] === 'topics') window.TWGrammarUi.topics(); else if (v[0] === 'tab') setTab(v[1]); else if (v[0] === 'step') go(P.steps[v[1]].k, P.steps[v[1]]); else if (v[0] === 'go') go(v[1]);
  });
  window.TWHoSo = { open: open };
})();
