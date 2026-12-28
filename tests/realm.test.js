// Việc nên làm ngay của bốn giới nền tảng và lịch viết lại câu sai của Hel.
const assert = require('assert');
const { suggest } = require('../js/realm.js');
const K = require('../js/errors-core.js');

// Midgard: ôn từ đến hạn trước, rồi hàng chờ, rồi nạp từ.
assert.strictEqual(suggest(1, { due: 6, queue: 9, words: 40 }).act, 'review');
assert.strictEqual(suggest(1, { due: 0, queue: 9, words: 40 }).act, 'learn');
assert.strictEqual(suggest(1, { due: 0, queue: 0, words: 40 }).title, 'Thêm từ mới');
assert.strictEqual(suggest(1, { due: 0, queue: 0, words: 0 }).title, 'Nạp những từ đầu tiên');
// Svartalfheim
assert.strictEqual(suggest(2, { due: 2, next: { n: 3, vi: 'x' } }).act, 'gram-prac');
assert.strictEqual(suggest(2, { due: 0, next: { n: 3, vi: 'x', going: true } }).title, 'Học tiếp Ngày 3');
assert.strictEqual(suggest(2, { due: 0, next: null }).act, 'gram-prac');
assert.strictEqual(suggest(2, { err: 'mất mạng' }).act, 'gram');
// Jötunheim
assert.strictEqual(suggest(3, { due: 4, next: { v: 'sein', m: 'là', lv: 'A1' } }).act, 'verb-review');
assert.strictEqual(suggest(3, { due: 0, next: { v: 'sein', m: 'là', lv: 'A1' } }).title, 'Học động từ sein');
assert.strictEqual(suggest(3, { due: 0, next: null }).act, 'verb-tab');
// Hel
assert.strictEqual(suggest(4, { due: 3, flag: { label: 'x', n: 5 } }).act, 'err-run');
assert.strictEqual(suggest(4, { due: 0, flag: { label: 'Giới từ', n: 5 }, wait: 2 }).act, 'err-top');
assert.strictEqual(suggest(4, { due: 0, wait: 2, near: 'ngày mai' }).act, 'err');
assert.strictEqual(suggest(4, { due: 0, wait: 0, all: 0 }).act, 'midgard');

// Lịch viết lại: 1, 3, 7 ngày; sai thì về đầu; đúng 3 lần liên tiếp thì xong.
const now = new Date(2026, 11, 28, 9), at = (d, h) => new Date(2026, 11, 28 + d, h == null ? 20 : h).toISOString();
const w = (id, d, x) => Object.assign({ id, sentence: 'Ich gehe zu Hause.', corrected: 'Ich gehe nach Hause.', created_at: at(d) }, x);
const t = (id, d, ok) => ({ ai_raw: 'lai:' + id, result: ok ? 'dung' : 'sai', created_at: at(d) });
const plan = (ws, ts) => K.schedule(ws, ts, now);
assert.strictEqual(plan([w('a', 0, { created_at: at(0, 7) })], []).wait[0].late, -1, 'câu sai hôm nay: gặp lại ngày mai');
assert.strictEqual(plan([w('a', -1)], []).due[0].late, 0);
assert.strictEqual(plan([w('a', -5)], [t('a', -2, true)]).wait[0].late, -1, 'đúng 1 lần: 3 ngày sau');
assert.strictEqual(plan([w('a', -9)], [t('a', -8, true), t('a', -4, true)]).wait[0].late, -3, 'đúng 2 lần: 7 ngày sau');
assert.strictEqual(plan([w('a', -20)], [t('a', -18, true), t('a', -14, true), t('a', -6, true)]).done.length, 1);
let p = plan([w('a', -20)], [t('a', -1, false), t('a', -18, true)]);
assert.strictEqual(p.due[0].streak, 0, 'sai lần gần nhất: chuỗi về 0, gặp lại hôm sau');
assert.deepStrictEqual(plan([w('a', -3), w('b', -6)], []).due.map(x => x.s.id), ['b', 'a'], 'trễ nhất lên trước');
assert.strictEqual(plan([w('a', -3)], [t('b', -1, true), { ai_raw: null, result: 'dung', created_at: at(-1) }]).due[0].tries, 0, 'không lẫn câu khác');
p = plan([w('a', -3, { corrected: null }), w('b', -3, { corrected: 'Ich gehe zu Hause' })], []);
assert.strictEqual(p.due.length + p.wait.length, 0, 'không có câu sửa hoặc câu sửa y hệt: bỏ qua');

// So câu
const R = 'Ich fahre morgen nach München.';
assert(K.compare('ich fahre morgen nach Muenchen', R, ['PRAEP']).ok);
assert(!K.compare('Ich fahre morgen zu München.', R, ['PRAEP']).ok);
assert(!K.compare('Ich fahre nach München morgen.', R, ['POS']).ok);
assert(K.compare('Ich trinke kaffee.', 'Ich trinke Kaffee.', ['KAS']).note, 'sai chữ hoa: đúng nhưng nhắc');
assert(!K.compare('Ich trinke kaffee.', 'Ich trinke Kaffee.', ['RECHT']).ok);
assert(!K.compare('', R, []).ok);
console.log('realm: ok');
