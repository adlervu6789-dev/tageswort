// Chạy: node tests/rank.test.js
const assert = require('assert');
const R = require('../js/rank.js');
assert.strictEqual(R.label(0), 'Đồng II');
assert.strictEqual(R.label(1), 'Đồng I');
assert.strictEqual(R.label(7), 'Bạch Kim I');
assert.strictEqual(R.label(13), 'Thách Đấu I');
assert.strictEqual(R.label(14), 'Thách Đấu 1★');
assert.strictEqual(R.label(20), 'Thách Đấu 7★');
assert.strictEqual(R.key(9), 'kim-cuong');
// Xếp: bậc cao hơn trước; cùng bậc thì người đang trong chuỗi > nhiều điểm hơn.
assert.ok(R.score({ tier: 3, points: 0 }) > R.score({ tier: 2, points: 100, in_series: true, series: 9 }));
assert.ok(R.score({ tier: 2, in_series: true, series: 1, points: 100 }) > R.score({ tier: 2, points: 99 }));
assert.ok(R.badge(14).indexOf('1★') > 0);
console.log('rank ok');
