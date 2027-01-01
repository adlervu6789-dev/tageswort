// Tra từ: tiếng Đức, dạng chia, số nhiều, tiếng Việt có dấu và không dấu.
const assert = require('assert'), C = require('../js/tra-core.js');
const L = [
  { head: 'Tisch', forms: ['die Tische'], vi: ['cái bàn', 'bàn', 'bàn ăn'] }, { head: 'Freund', forms: ['die Freunde'], vi: ['bạn', 'bạn bè'] }, { head: 'Haus', forms: ['die Häuser'], vi: ['ngôi nhà', 'nhà'] },
  { head: 'Haushalt', forms: [], vi: ['việc nhà', 'hộ gia đình'] }, { head: 'gehen', forms: ['geht, ging, ist gegangen'], vi: ['đi (bộ)', 'đi'] }, { head: 'auf|stehen', forms: ['steht auf, stand auf, ist aufgestanden'], vi: ['dậy, đứng dậy'] },
  { head: 'schön', vi: ['đẹp'] }, { head: 'schon', vi: ['đã, rồi'] }, { head: 'der Urlaub, -e', vi: ['kỳ nghỉ'] }, { head: 'sich freuen', vi: ['vui mừng'] }, { head: 'Straße', forms: ['die Straßen'], vi: ['con đường'] }, { head: 'gern', vi: ['thích'] }, { head: 'Ei', forms: ['die Eier'], vi: ['quả trứng'] }
].map(C.index);
const f = (q, n) => C.find(L, q, n).map(x => x.head);
assert.deepStrictEqual(f('Haus'), ['Haus', 'Haushalt']);
assert.deepStrictEqual(f('der Tisch, -e'), ['Tisch']);
assert.strictEqual(f('Häuser')[0], 'Haus'); assert.strictEqual(f('hauser')[0], 'Haus');
assert.strictEqual(f('gegangen')[0], 'gehen'); assert.strictEqual(f('ging')[0], 'gehen'); assert.strictEqual(f('aufstehen')[0], 'auf|stehen');
assert.deepStrictEqual(f('bàn'), ['Tisch']); assert.deepStrictEqual(f('bạn'), ['Freund']); assert.deepStrictEqual(f('ban').sort(), ['Freund', 'Tisch']);
assert.strictEqual(f('ngoi nha')[0], 'Haus'); assert.strictEqual(f('đi')[0], 'gehen'); assert.strictEqual(f('di')[0], 'gehen');
assert.strictEqual(f('schon')[0], 'schon'); assert(f('schon').includes('schön')); assert.deepStrictEqual(f('schön'), ['schön']);
assert.strictEqual(f('urlaub')[0], 'der Urlaub, -e'); assert.strictEqual(f('freuen')[0], 'sich freuen'); assert.strictEqual(f('sich freuen')[0], 'sich freuen');
assert.strictEqual(f('strasse')[0], 'Straße'); assert.strictEqual(f('Ei')[0], 'Ei'); assert.deepStrictEqual(f('a'), []); assert.deepStrictEqual(f('xyz'), []);
console.log('tra: OK');
