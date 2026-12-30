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
assert.deepStrictEqual(st(T(25)), [2, null], '25 lần: ra hoa');
assert.deepStrictEqual(st(F(10)), [0, 18], 'sai nhiều chỉ làm cây lớn chậm');
assert.strictEqual(G.grow(T(10).concat(F(12))).stage, 1, 'không tụt bậc');
assert.strictEqual(G.grow(T(25).concat(F(40))).stage, 2, 'hoa không mất');
assert.strictEqual(G.grow(T(21).concat(F(4))).stage, 1, 'đủ số lần nhưng dưới 90%');
// "còn N lần" phải đúng thật với mọi lịch sử.
for (let k = 0; k < 500; k++) {
  const a = Array.from({ length: Math.floor(Math.random() * 40) }, () => Math.random() < 0.8), g = G.grow(a);
  if (g.left == null) continue;
  assert(g.left >= 1);
  assert(G.grow(a.concat(T(g.left))).stage > g.stage);
  assert.strictEqual(G.grow(a.concat(T(g.left - 1))).stage, g.stage);
}
assert.strictEqual(G.leftText(G.grow(T(7))), 'Còn 3 lần đúng nữa là nảy mầm');
assert.strictEqual(G.leftText(G.grow(T(22))), 'Còn 3 lần đúng nữa là ra hoa');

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
