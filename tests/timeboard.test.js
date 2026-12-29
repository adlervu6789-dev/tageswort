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

// Mỗi ngày: cộng các nguồn cũ, rồi lấy số lớn hơn giữa nguồn cũ và realm_time (không cộng hai lần).
const per = T.perDay(
  [{ total_seconds: 300, started_at: at(30, 7, 0), words: [{ learn_seconds: 999 }] }, { total_seconds: null, started_at: at(28, 7, 0), words: [{ learn_seconds: 200 }, { learn_seconds: 40 }, { learn_seconds: null }] }, { total_seconds: null, created_at: at(30, 6, 0), words: [] }],
  [at(30, 9, 0), at(30, 9, 0, 30)],
  [{ day: '2026-11-30', seconds: 600 }, { day: '2026-11-30', seconds: 60 }, { day: '2026-11-01', seconds: 100 }],
  [{ day: '2026-11-30', seconds: 1000 }, { day: '2026-11-30', seconds: 500 }, { day: '2026-11-28', seconds: 10 }, { day: '2026-11-29', seconds: 70 }]);
assert.deepStrictEqual(per, { '2026-11-30': 1500, '2026-11-28': 240, '2026-11-01': 100, '2026-11-29': 70 });
let sum = T.summary(per, now);
assert.strictEqual(sum.total, 1910); assert.strictEqual(sum.today, 1500); assert.strictEqual(sum.streak, 3);
assert.deepStrictEqual(sum.week.map(w => w.s), [0, 0, 0, 0, 240, 70, 1500]);
sum = T.summary({ '2026-11-29': 60 }, now); // hôm nay chưa học: chuỗi tính tới hôm qua
assert.strictEqual(sum.streak, 1); assert.strictEqual(sum.today, 0);
assert.strictEqual(T.summary({}, now).total, 0);

assert.strictEqual(T.fmt(0), '0 phút');
assert.strictEqual(T.fmt(5400), '1 giờ 30 phút');
assert.strictEqual(T.fmt(7200), '2 giờ');
// Đếm giờ theo giới: nghỉ tay tới 30 phút vẫn tính, quá 30 phút thì bỏ cả khoảng.
const R = require('../js/realm-time.js');
assert.strictEqual(R.credit(0, 20 * 60e3), 1200); assert.strictEqual(R.credit(0, 30 * 60e3), 1800);
assert.strictEqual(R.credit(0, 30 * 60e3 + 1000), 0); assert.strictEqual(R.credit(5000, 1000), 0);
[['home-view', 1, 0], ['realm-view', 6, 0], ['realm-view', 7, 0], ['realm-view', 5, 5], ['gr-run-view', 4, 4], ['gr-run-view', 0, 2], ['vrv-view', 1, 3], ['lesen-do-view', 9, 9], ['lesen-do-view', 0, 5], ['sp-part-view', 9, 9], ['sp-view', 0, 8], ['word-view', 0, 1], ['nap-view', 0, 0], ['settings-view', 2, 0]]
  .forEach(x => assert.strictEqual(R.realmOf(x[0], x[1]), x[2], x.join()));
console.log('timeboard ok');
