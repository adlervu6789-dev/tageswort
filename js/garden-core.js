// Lõi của khu vườn Midgard: một từ lớn lên thế nào và mỗi lượt chăm cây hỏi từ nào. Kiểm thử: node tests/garden.test.js
// Một lần gặp = một lần trả lời trong bảng reviews (trừ "tra_cuu"). Cây chỉ lớn thêm, không bao giờ tụt bậc.
// Hoa kết trái khi gặp đủ 40 lần, đúng 90% và phản xạ đúng 4 trong 5 lượt liền nhau. Quả lưu ở bảng fruits;
// điều kiện kết trái phải giống hàm garden_green trong database (0037).
(function (root) {
  'use strict';
  var STAGES = [
    { key: 'gieo', name: 'Đã gieo', icon: 'sown', meets: 0 },
    { key: 'mam', name: 'Nảy mầm', icon: 'sprout', meets: 10, verb: 'nảy mầm' },
    { key: 'hoa', name: 'Ra hoa', icon: 'flower', meets: 25, verb: 'ra hoa' },
    { key: 'xanh', name: 'Quả xanh', icon: 'green', meets: 40, verb: 'kết trái' },
    { key: 'chin', name: 'Quả chín', icon: 'ripe', verb: 'chín' }
  ];
  var FLOWER = 2, GREEN = 3, RIPE = 4, STEPS = 5;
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
      while (stage < FLOWER && n >= STAGES[stage + 1].meets && rate(answers, n) >= RATE) stage += 1;
    }
    return stage;
  }
  function rate(answers, n) {
    var a = Math.max(0, n - WINDOW), ok = 0;
    for (var i = a; i < n; i++) if (answers[i]) ok += 1;
    return n ? ok / (n - a) : 0;
  }
  // Từng có lúc đủ 40 lần gặp và đúng 90%.
  function metEnough(answers) {
    for (var n = STAGES[GREEN].meets; n <= answers.length; n++) if (rate(answers, n) >= RATE) return true;
    return false;
  }
  // Còn mấy lượt phản xạ đúng nữa thì có 5 lượt liền nhau đúng ít nhất 4.
  function reflexLeft(list) {
    function ok(a, n) { return a.slice(n - 5, n).filter(Boolean).length >= 4; }
    for (var n = 5; n <= list.length; n++) if (ok(list, n)) return 0;
    var more = list.slice(), k = 0;
    while (more.length < 5 || !ok(more, more.length)) { more.push(true); k++; }
    return k;
  }
  // answers, reflex: đúng/sai theo thời gian; fruit: dòng trong bảng fruits (nếu đã kết trái).
  // Trả về left (lần ôn đúng còn thiếu), rx (lượt phản xạ đúng còn thiếu), ready (vừa đủ điều kiện, chờ ghi vào fruits).
  function grow(answers, reflex, fruit) {
    var stage = walk(answers, 0, 1), left = null, rx = 0, more = answers.slice(), ready = false;
    if (fruit) stage = fruit.step >= STEPS ? RIPE : GREEN;
    else if (stage < FLOWER) for (left = 0; walk(more, stage, more.length) === stage; left++) more.push(true);
    else {
      rx = reflexLeft(reflex || []);
      if (metEnough(answers)) left = 0;
      else for (left = 0; more.length < STAGES[GREEN].meets || rate(more, more.length) < RATE; left++) more.push(true);
      if (!left && !rx) { stage = GREEN; left = null; ready = true; }
    }
    return { stage: stage, meets: answers.length, rate: rate(answers, answers.length), left: left, rx: rx, ready: ready, fruit: fruit || null };
  }
  // Dòng words kèm reviews, reflex_answers, fruits → cây.
  function fromRow(w) {
    function by(k) { return function (x, y) { return x[k] < y[k] ? -1 : x[k] > y[k] ? 1 : 0; }; }
    function ok(x) { return x.correct; }
    var f = Array.isArray(w.fruits) ? w.fruits[0] : w.fruits;
    var a = (w.reviews || []).filter(function (x) { return x.question_type !== 'tra_cuu'; }).sort(by('reviewed_at')).map(ok);
    var r = (w.reflex_answers || []).slice().sort(by('created_at')).map(ok);
    return { a: a, r: r, f: f || null, g: grow(a, r, f || null) };
  }
  function dm(d) { return d.slice(8, 10) + '/' + d.slice(5, 7); }
  function leftText(g, today) {
    var f = g.fruit;
    if (g.stage === RIPE) return f.picked_at ? 'Trong giỏ quả: đã thuộc lòng' : 'Quả đã chín, hái được rồi';
    if (g.stage === GREEN) return !f ? 'Vừa kết trái' : 'Chín ' + f.step + '/' + STEPS + ' nấc · ' + (today && f.due_date <= today ? 'kiểm tra hôm nay' : 'hỏi lại ngày ' + dm(f.due_date));
    if (g.stage < FLOWER) return 'Còn ' + g.left + ' lần đúng nữa là ' + STAGES[g.stage + 1].verb;
    return 'Còn ' + [g.left ? g.left + ' lần ôn đúng' : '', g.rx ? g.rx + ' lượt phản xạ đúng' : ''].filter(Boolean).join(' và ') + ' nữa là kết trái';
  }

  // Luyện phản xạ: hoa gần kết trái trước, rồi tới cây lớn, cây nhỏ, cuối cùng là quả.
  function reflexOrder(words, rnd) {
    rnd = rnd || Math.random;
    function group(g) { return g.stage === FLOWER ? (g.rx ? 0 : 1) : g.stage < FLOWER ? 3 - g.stage : 4; }
    return words.map(function (w) { return { w: w, k: group(w.g), r: rnd() }; }).sort(function (a, b) {
      return a.k - b.k || (a.k === 0 ? a.w.g.rx - b.w.g.rx : 0) || a.r - b.r;
    }).map(function (x) { return x.w; });
  }
  function reflexRound(words, n, rnd) {
    var list = reflexOrder(words, rnd), out = [];
    n = size(list.length, n);
    for (var i = 0; i < n; i++) out.push(list[i % list.length]);
    return out;
  }
  // Ba nghĩa sai cho một từ: ưu tiên cùng loại từ, bỏ nghĩa trùng một phần ("chờ" và "chờ, đợi"). Thiếu thì trả về null.
  function wrongMeanings(word, words, rnd) {
    rnd = rnd || Math.random;
    function parts(m) { return String(m || '').toLowerCase().split(/[,;/]/).map(function (x) { return x.replace(/\(.*?\)/g, '').trim(); }).filter(Boolean); }
    var used = parts(word.meaning), out = [];
    words.map(function (w) { return { w: w, k: w.word_type === word.word_type ? 0 : 1, r: rnd() }; })
      .sort(function (a, b) { return a.k - b.k || a.r - b.r; }).forEach(function (x) {
        var p = parts(x.w.meaning);
        if (out.length === 3 || !p.length || p.some(function (m) { return used.indexOf(m) >= 0; })) return;
        out.push(x.w.meaning); used = used.concat(p);
      });
    return out.length === 3 ? out : null;
  }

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

  var api = { STAGES: STAGES, FLOWER: FLOWER, GREEN: GREEN, RIPE: RIPE, STEPS: STEPS, MIX: MIX, grow: grow, fromRow: fromRow, dm: dm, reflexRound: reflexRound, wrongMeanings: wrongMeanings, leftText: leftText, order: order, round: round, size: size, sides: sides };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWGardenCore = api;
})(this);
