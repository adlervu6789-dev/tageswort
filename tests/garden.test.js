// Khu vườn Midgard: các bậc của cây, "còn mấy lần nữa", chọn từ và chia câu chủ động / bị động.
const assert = require('assert');
const G = require('../js/garden-core.js');
const T = (n) => Array(n).fill(true), F = (n) => Array(n).fill(false);
const st = (a) => { const g = G.grow(a); return [g.stage, g.left]; };

assert.deepStrictEqual(st([]), [0, 10], 'vừa gieo');
assert.deepStrictEqual(st(T(9)), [0, 1]);
assert.deepStrictEqual(st(T(10)), [1, 15], '10 lần: nảy mầm');
assert.deepStrictEqual(st([false].concat(T(9))), [1, 15], 'đúng 9/10 là đủ 90%');
assert.deepStrictEqual(st(T(8).concat(F(2))), [0, 10], '8/10 chưa đủ: cần 18/20');
assert.deepStrictEqual(st(T(25)), [2, 15], '25 lần: ra hoa');
assert.deepStrictEqual(st(F(10)), [0, 18], 'sai nhiều chỉ làm cây lớn chậm');
assert.strictEqual(G.grow(T(10).concat(F(12))).stage, 1, 'không tụt bậc');
assert.strictEqual(G.grow(T(25).concat(F(40))).stage, 2, 'hoa không mất');
assert.strictEqual(G.grow(T(21).concat(F(4))).stage, 1, 'đủ số lần nhưng dưới 90%');
// "còn N lần" phải đúng thật với mọi lịch sử.
for (let k = 0; k < 500; k++) {
  const a = Array.from({ length: Math.floor(Math.random() * 40) }, () => Math.random() < 0.8), g = G.grow(a);
  if (g.left == null || g.stage >= G.FLOWER) continue;
  assert(g.left >= 1);
  assert(G.grow(a.concat(T(g.left))).stage > g.stage);
  assert.strictEqual(G.grow(a.concat(T(g.left - 1))).stage, g.stage);
}
assert.strictEqual(G.leftText(G.grow(T(7))), 'Còn 3 lần đúng nữa là nảy mầm');
assert.strictEqual(G.leftText(G.grow(T(22))), 'Còn 3 lần đúng nữa là ra hoa');

// Kết trái: 40 lần gặp + 90% + phản xạ 4/5.
const X = (s) => [...s].map((c) => c === '1');
assert.deepStrictEqual([G.grow(T(25)).left, G.grow(T(25)).rx], [15, 5]);
assert.strictEqual(G.leftText(G.grow(T(38), X('1011'))), 'Còn 2 lần ôn đúng và 1 lượt phản xạ đúng nữa là kết trái');
assert.strictEqual(G.leftText(G.grow(T(40), X('11'))), 'Còn 3 lượt phản xạ đúng nữa là kết trái');
assert.strictEqual(G.leftText(G.grow(T(39), X('11110'))), 'Còn 1 lần ôn đúng nữa là kết trái');
let q = G.grow(T(40), X('10111')); assert(q.ready && q.stage === G.GREEN);
q = G.grow(T(40).concat(F(9)), X('111110000')); assert(q.ready, 'từng đạt thì không mất');
assert.strictEqual(G.grow(T(40), X('1010101010')).rx, 3);
assert.strictEqual(G.grow(T(37).concat(F(3)), X('11111')).left, 18, '17/20 thì phải kéo lại đủ 90%');
for (let k = 0; k < 500; k++) { // số còn thiếu phải đúng thật
  const rnd = (n, p) => Array.from({ length: Math.floor(Math.random() * n) }, () => Math.random() < p);
  const a = T(25).concat(rnd(30, 0.8)), r = rnd(12, 0.6), g = G.grow(a, r);
  if (g.ready) continue;
  assert(G.grow(a.concat(T(g.left)), r.concat(T(g.rx))).ready);
  if (g.left) assert(!G.grow(a.concat(T(g.left - 1)), r.concat(T(g.rx))).ready);
  if (g.rx) assert(!G.grow(a.concat(T(g.left)), r.concat(T(g.rx - 1))).ready);
}
const fr = (step, due, picked) => G.grow(T(40), [], { step, due_date: due, picked_at: picked || null });
assert.strictEqual(fr(2, '2027-01-14').stage, G.GREEN);
assert.strictEqual(G.leftText(fr(2, '2027-01-14'), '2026-12-30'), 'Chín 2/5 nấc · hỏi lại ngày 14/01');
assert.strictEqual(G.leftText(fr(2, '2026-12-30'), '2026-12-30'), 'Chín 2/5 nấc · kiểm tra hôm nay');
assert.strictEqual(fr(5, null).stage, G.RIPE);
const row = G.fromRow({ reviews: [{ correct: false, question_type: 'go_tu', reviewed_at: '2' }, { correct: true, question_type: 'go_tu', reviewed_at: '1' }, { correct: true, question_type: 'tra_cuu', reviewed_at: '0' }], fruits: null });
assert.deepStrictEqual([row.a, row.r, row.f], [[true, false], [], null]);
const m = (id, meaning, a, r) => ({ id, meaning, word_type: 'Verb', g: G.grow(a, r) });
const V = [m('a', 'chờ, đợi', T(3)), m('b', 'đợi', T(30)), m('c', 'gọi điện', T(30), X('1111')), m('d', 'mua', T(12)), m('e', 'bán', [])];
assert.deepStrictEqual(G.reflexRound(V, 5).map((x) => x.id).slice(0, 3), ['c', 'b', 'd']);
assert.strictEqual(G.reflexRound(V, 40).length, 15);
assert.deepStrictEqual(G.wrongMeanings(V[0], V).sort(), ['bán', 'gọi điện', 'mua'], 'không đưa nghĩa trùng làm đáp án sai');
assert.strictEqual(G.wrongMeanings(V[0], V.slice(0, 4)), null);

const w = (id, due, a) => ({ id, due, g: G.grow(a) });
const farm = [w('moi', '2027-01-09', []), w('gap-nhieu', '2027-01-09', T(12)), w('hay-sai', '2027-01-09', F(4)), w('han-cu', '2026-12-28', T(3)), w('han-nay', '2026-12-30', T(1))];
assert.deepStrictEqual(G.order(farm, '2026-12-30').map((x) => x.id), ['han-cu', 'han-nay', 'hay-sai', 'moi', 'gap-nhieu']);
const r = G.round(farm, 20, '2026-12-30').map((x) => x.id);
assert.strictEqual(r.length, 15, '5 cây: mỗi cây tối đa 3 lần');
r.forEach((x, i) => assert.notStrictEqual(x, r[i + 1], 'không hỏi hai câu liền cùng một từ'));
assert.strictEqual(G.round(farm, 3, '2026-12-30').length, 3);
assert.deepStrictEqual(G.round([], 20, '2026-12-30'), []);
for (const [mix, n] of [['cd', 14], ['hh', 10], ['bd', 6]]) assert.strictEqual(G.sides(20, mix).filter(Boolean).length, n);
assert.strictEqual(G.sides(10, 'bd', [0, 0, 0, 0, 0, 0, 0, 1, 1, 1]).slice(7).every(Boolean), true, 'từ nhớ lâu, đến hạn: hỏi chủ động');
console.log('garden: OK');
