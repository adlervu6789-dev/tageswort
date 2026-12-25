// Chạy: node tests/rank.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const R = require('../js/rank.js');
const profile = fs.readFileSync(path.join(__dirname, '../js/profile.js'), 'utf8');

assert.strictEqual(R.label(0), 'Lữ Khách II');
assert.strictEqual(R.label(1), 'Lữ Khách I');
assert.strictEqual(R.label(7), 'Sứ Giả I');
assert.strictEqual(R.label(8), 'Kỵ Sĩ II');
assert.strictEqual(R.label(13), 'Huyền Thoại I');
assert.strictEqual(R.label(14), 'Huyền Thoại 1★');
assert.strictEqual(R.label(27), 'Huyền Thoại 14★');
// Mốc kế tiếp
assert.strictEqual(R.nextLabel(5), 'Sứ Giả II');
assert.strictEqual(R.nextLabel(12), 'Huyền Thoại I');
assert.strictEqual(R.nextLabel(13), '1★');
assert.strictEqual(R.nextLabel(27), '15★');
// Mã hạng ổn định, trùng với khung ảnh đại diện trong profile.js
assert.strictEqual(R.key(9), 'kim-cuong');
assert.ok(profile.includes('[' + R.RANKS.map(r => "'" + r.key + "'").join(', ') + ']'));
// Xếp: bậc cao hơn trước; cùng bậc thì nhiều điểm hơn trước.
assert.ok(R.score({ tier: 3, points: 0 }) > R.score({ tier: 2, points: 99 }));
assert.ok(R.score({ tier: 2, points: 60 }) > R.score({ tier: 2, points: 59 }));
// Huy hiệu theo hạng; sau Huyền Thoại vẫn là H7
assert.ok(R.badge(0).includes('H1-'));
assert.ok(R.badge(27).includes('H7-'));
console.log('rank ok');
