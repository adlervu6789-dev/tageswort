// Chạy: node tests/timeboard.test.js
const assert = require('assert');
const T = require('../js/timeboard.js');
const now = new Date(2026, 10, 30, 20, 0, 0);
const at = (d, h, m, s) => new Date(2026, 10, d, h, m, s || 0).toISOString();

// Ôn tập: câu đầu 20s, các câu sau = khoảng cách (≤ 3 phút); cách xa > 3 phút = lượt mới.
let rs = T.reviewSeconds([at(30, 9, 0), at(30, 9, 0, 30), at(30, 9, 1, 10), at(30, 10, 0), at(29, 8, 0)]);
assert.strictEqual(rs['2026-11-30'], 20 + 30 + 40 + 20);
assert.strictEqual(rs['2026-11-29'], 20);
// Có số giây thật thì dùng số đó, dòng cũ không có thì ước tính.
rs = T.reviewSeconds([{ reviewed_at: at(30, 9, 0), seconds: 12.5 }, { reviewed_at: at(30, 9, 0, 30), seconds: null }, { reviewed_at: at(30, 9, 5), seconds: 40 }]);
assert.strictEqual(rs['2026-11-30'], 12.5 + 30 + 40);

const out = T.compute(
  [{ total_seconds: 300, started_at: at(30, 7, 0), words: [{ learn_seconds: 999 }] }, { total_seconds: null, started_at: at(28, 7, 0), words: [{ learn_seconds: 200 }, { learn_seconds: 40 }, { learn_seconds: null }] }, { total_seconds: null, created_at: at(30, 6, 0), words: [] }],
  [at(30, 9, 0), at(30, 9, 0, 30)],
  [{ day: '2026-11-30', kind: 'hoc', seconds: 600 }, { day: '2026-11-30', kind: 'on', seconds: 60 }, { day: '2026-11-01', kind: 'hoc', seconds: 100 }],
  now);
assert.deepStrictEqual(out.today, { bank: 300, review: 50, verbs: 660 });
assert.deepStrictEqual(out.total, { bank: 540, review: 50, verbs: 760 });

assert.strictEqual(T.fmt(0), '0 phút');
assert.strictEqual(T.fmt(5400), '1 giờ 30 phút');
assert.strictEqual(T.fmt(7200), '2 giờ');
assert.strictEqual(T.clock(5400), '1:30');
console.log('timeboard ok');
