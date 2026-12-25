// Chạy: node tests/rank-story.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const T = require('../js/rank-story.js');
const R = require('../js/rank.js');

// Cây và chương theo hạng cao nhất từng đạt, tụt hạng không nhỏ lại.
const tree = (tier, best) => T.TREES[T.treeOf({ tier, best_tier: best === undefined ? tier : best })].id;
assert.deepStrictEqual([0, 2, 4, 6, 8, 10, 12, 27].map(t => tree(t)), ['CAY-1', 'CAY-1', 'CAY-2', 'CAY-2', 'CAY-3', 'CAY-3', 'CAY-4', 'CAY-4']);
assert.strictEqual(tree(7, 8), 'CAY-3');
assert.strictEqual(T.hasProgress({ tier: 0, points: 0, best_tier: 0 }), false);
assert.strictEqual(T.hasProgress({ tier: 0, points: 4, best_tier: 0 }), true);

// Mốc lá vàng: 5★, 10★, 15★… (tier = 13 + số sao)
assert.deepStrictEqual([13, 14, 17, 18, 23, 27, 28].map(T.goldStar), [0, 0, 0, 5, 10, 0, 15]);

const ev = (key, day, event, tier) => ({ item_key: key, word_id: key.startsWith('w:') ? key.slice(2) : null, created_at: day + 'T10:00:00Z', event: event || null, tier_after: tier || 27 });
const leaves = T.deriveLeaves([
  { word_id: 'a', item_key: null, created_at: '2026-12-01T10:00:00Z', event: null, tier_after: 3 }, // lượt cũ chưa có item_key
  ev('w:a', '2026-12-09', 'len_hang', 18), // 5★ trước khi có hành trình: không cấp bù
  ev('v:gehen', '2026-12-25'),
  ev('w:b', '2026-12-26', 'len_hang', 28), // 15★ lần đầu
  ev('w:c', '2026-12-27', 'len_hang', 28), // tụt rồi lên lại 15★: không tặng nữa
  { item_key: 'w:x', word_id: null, created_at: '2026-12-28T10:00:00Z', event: 'len_hang', tier_after: 33 }, // từ đã xoá
  ev('w:b', '2026-12-29', 'len_hang', 33), // mốc 20★ đã tính cho từ đã xoá: không cấp lại
  ev('w:b', '2026-12-30', 'len_hang', 38)
]);
assert.deepStrictEqual(leaves.map(x => x.key), ['w:c', 'w:b', 'v:gehen', 'w:a']); // mỗi mục một lá
assert.deepStrictEqual(leaves.map(x => x.gold), [[], [15, 25], [], []]);
assert.strictEqual(leaves[2].verb, 'gehen');

// Ngày học theo giờ Đức
assert.strictEqual(T.berlinDay('2026-12-24T23:30:00Z'), '2026-12-25');
assert.strictEqual(T.berlinDay('2026-07-01T21:59:00Z'), '2026-07-01');

// Từ dài viết xuống dưới lá
assert.ok(T.fitsLeaf('der Baum') && T.fitsLeaf('sich erinnern'));
assert.ok(!T.fitsLeaf('die Krankenversicherung'));

// Đủ 22 ảnh, đúng chữ hoa/thường, mọi cỡ
const ids = ['LU-KHACH', 'KHUNG', 'LA-1', 'LA-2'].concat([1, 2, 3, 4, 5, 6, 7].flatMap(i => ['C' + i, 'H' + i]), [1, 2, 3, 4].map(i => 'CAY-' + i));
assert.strictEqual(ids.length, 22);
const dir = path.join(__dirname, '..'), have = new Set(fs.readdirSync(path.join(dir, 'img/rank/v1')));
ids.forEach(id => R.img(id, '64px').match(/img\/rank\/v1\/[^ "]+/g).forEach(u => assert.ok(have.has(path.basename(u)), u)));
assert.strictEqual(T.CHAPTERS.length, R.NAMES.length);
console.log('rank-story ok');
