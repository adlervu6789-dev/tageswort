const assert = require('assert');
const E = require('../js/errors-core.js');
const esc = (s) => s;
assert.strictEqual(E.mark(esc, 'Ich habe ein Hund.', 'Ich habe einen Hund.'), 'Ich habe <s>ein</s> Hund.');
assert.ok(E.isCopy('ich habe einen hund', ['Ich habe einen Hund.']));
assert.ok(!E.isCopy('Ich habe einen Bruder.', ['Ich habe einen Hund.']));
// Chép câu mẫu hoặc câu đã luyện không kéo dài chuỗi đúng; câu mới thì có
const r = (sentence, i, x) => Object.assign({ sentence, created_at: '2026-12-1' + i + 'T10:00:00Z', result: 'dung', context: 'luyen_loi', target_code: 'KAS' }, x);
const base = r('Ich habe ein Hund.', 0, { context: 'hoc', result: 'sai', corrected: 'Ich habe einen Hund.', target_code: null });
assert.strictEqual((E.practice([base, r('Ich habe einen Hund.', 1), r('Ich habe einen Hund', 2), r('ich habe einen Hund.', 3)]).KAS || []).length, 0);
assert.strictEqual(E.practice([base, r('Ich sehe den Mann.', 1), r('Ich sehe den Mann.', 2), r('Ich kaufe einen Tisch.', 3)]).KAS.length, 2);
console.log('errors-core ok');
