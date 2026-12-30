// Lõi của khu vườn Midgard: một từ lớn lên thế nào và mỗi lượt chăm cây hỏi từ nào. Kiểm thử: node tests/garden.test.js
// Một lần gặp = một lần trả lời trong bảng reviews (trừ "tra_cuu"). Cây chỉ lớn thêm, không bao giờ tụt bậc.
(function (root) {
  'use strict';
  var STAGES = [
    { key: 'gieo', name: 'Đã gieo', icon: 'sown', meets: 0 },
    { key: 'mam', name: 'Nảy mầm', icon: 'sprout', meets: 10, verb: 'nảy mầm' },
    { key: 'hoa', name: 'Ra hoa', icon: 'flower', meets: 25, verb: 'ra hoa' }
  ];
  var WINDOW = 20, RATE = 0.9; // đúng 90% trong 20 lần gặp gần nhất
  var MIX = {
    cd: { name: 'Chủ động', active: 0.7, sub: 'Nhìn nghĩa Việt, nhớ ra từ Đức' },
    hh: { name: 'Hỗn hợp', active: 0.5, sub: 'Nửa này, nửa kia' },
    bd: { name: 'Bị động', active: 0.3, sub: 'Nghe và đọc tiếng Đức, nhớ ra nghĩa' }
  };
  var REPEAT = 3; // vườn còn ít cây: trong một lượt mỗi từ gặp tối đa 3 lần

  // answers: đúng/sai theo thứ tự thời gian. left = còn mấy lần đúng nữa thì lên bậc (null nếu đã ở bậc cao nhất đang mở).
  function walk(answers, stage, from) {
    for (var n = from; n <= answers.length; n++) {
      while (STAGES[stage + 1] && n >= STAGES[stage + 1].meets && rate(answers, n) >= RATE) stage += 1;
    }
    return stage;
  }
  function rate(answers, n) {
    var a = Math.max(0, n - WINDOW), ok = 0;
    for (var i = a; i < n; i++) if (answers[i]) ok += 1;
    return n ? ok / (n - a) : 0;
  }
  function grow(answers) {
    var stage = walk(answers, 0, 1), left = null;
    if (STAGES[stage + 1]) {
      var more = answers.slice();
      for (left = 0; walk(more, stage, more.length) === stage; left++) more.push(true);
    }
    return { stage: stage, meets: answers.length, rate: rate(answers, answers.length), left: left };
  }
  function leftText(g) { return g.left == null ? 'Đã ra hoa' : 'Còn ' + g.left + ' lần đúng nữa là ' + STAGES[g.stage + 1].verb; }

  // Thứ tự chăm: từ đến hạn, từ hay sai, rồi từ ít gặp nhất. words: [{ id, due, g }]
  function order(words, today, rnd) {
    rnd = rnd || Math.random;
    function group(w) { return w.due && w.due <= today ? 0 : w.g.meets && w.g.rate < RATE ? 1 : 2; }
    return words.map(function (w) { return { w: w, k: group(w), r: rnd() }; }).sort(function (a, b) {
      return a.k - b.k || (a.k === 0 ? (a.w.due < b.w.due ? -1 : a.w.due > b.w.due ? 1 : 0) : a.w.g.meets - b.w.g.meets) || a.r - b.r;
    }).map(function (x) { return x.w; });
  }
  function size(words, want) { return Math.min(want, words * REPEAT); }
  // Một lượt n câu: đi hết các từ rồi mới quay lại từ đầu, nên cùng một từ không bị hỏi hai câu liền (trừ khi vườn chỉ có một cây).
  function round(words, n, today, rnd) {
    var list = order(words, today, rnd), out = [];
    n = size(list.length, n);
    for (var i = 0; i < n; i++) out.push(list[i % list.length]);
    return out;
  }
  // Chia câu chủ động / bị động đúng tỉ lệ đã chọn. hard[i] = từ đã nhớ lâu và đến hạn: ưu tiên hỏi chủ động.
  function sides(n, mix, hard, rnd) {
    rnd = rnd || Math.random;
    var act = Math.round(n * (MIX[mix] || MIX.hh).active), idx = [], out = [], i;
    for (i = 0; i < n; i++) { idx.push({ i: i, h: hard && hard[i] ? 0 : 1, r: rnd() }); out.push(false); }
    idx.sort(function (a, b) { return a.h - b.h || a.r - b.r; });
    for (i = 0; i < act; i++) out[idx[i].i] = true;
    return out;
  }

  var api = { STAGES: STAGES, MIX: MIX, grow: grow, leftText: leftText, order: order, round: round, size: size, sides: sides };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWGardenCore = api;
})(this);
