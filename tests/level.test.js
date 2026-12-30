// Trình độ trong prompt AI, thông tin gửi khi chấm câu, chặn dán nhầm prompt, lọc động từ theo nội dung.
const assert = require('assert');
const C = require('../js/level-core.js'), P = require('../js/prompts.js'), N = require('../js/nap-core.js'), L = require('../js/lesen-core.js'), S = require('../js/sprechen-core.js'), G = require('../js/grammar-core.js');
const VD = require('../js/verbs-data.js'), VERBS = Array.isArray(VD) ? VD : VD.VERBS || Object.values(VD)[0];
assert.deepStrictEqual(C.ALL.filter(l => !C.isOpen(l)), ['C1', 'C2']);
const make = [l => P.prompt1(['der Tisch'], l), l => P.prompt2('der Tisch', 'Das ist ein Tisch.', { lv: l }), l => L.promptFree(l, '', '', 'vua', {})]
  .concat(['vocab', 'verb', 'loi'].map(a => l => N.prompt(a, { level: l, words: a === 'loi' ? [] : [{ w: 'gehen', m: 'đi' }] })));
make.forEach((f, i) => {
  const all = C.ALL.map(f);
  assert.strictEqual(new Set(all).size, 6, 'mỗi trình độ một prompt khác nhau: ' + i);
  all.forEach((t, k) => { assert.ok(t.includes(C.ALL[k]) && !/undefined|null|NaN/.test(t) && !/Goethe-Zertifikat B1/.test(t)); });
});
// Prompt chấm câu
let t = P.prompt2('kündigen', 'Ich kündige.', { lv: 'A2', meaning: 'xin thôi việc', suggest: 'Tôi muốn thôi việc.' });
assert.ok(t.includes('xin thôi việc') && t.includes('Tôi muốn thôi việc.') && t.includes('Regel 2 oder 7') && !t.includes('ÜBUNGSZIEL'));
t = P.prompt2('kündigen', 'Ich kündige.', { focus: 'KAS' });
assert.ok(t.includes('ÜBUNGSZIEL') && t.includes('Fehler KAS') && !t.includes('VORLAGE'));
// Dán nhầm chính prompt: không được chấm điểm, không tạo bài
for (let n = 1; n <= 21; n++) for (const x of ['', 'Hallo']) { const r = S.parse(S.prompt(n, { text: x }), n, { text: x }); assert.ok(!r.criteria.length && /prompt/.test(r.problems[0])); }
for (const x of [L.promptExam('goethe', 'B1', 'T1', '', {}), L.promptFree('A2', '', '', 'vua', {})]) { const r = L.parse(x); assert.ok(!r.sections.length && /prompt/.test(r.problems[0])); }
C.ALL.forEach(l => assert.ok(G.isPrompt(N.prompt('vocab', { level: l, words: [{ w: 'a', m: 'b' }] }))));
// Động từ đúng nội dung đã chọn, kèm giới từ
const pick = (codes, level = 'B1') => N.pickVerbs(VERBS, { level, codes, src: 'ngau', n: 20 }), by = Object.fromEntries(VERBS.map(v => [v.id, v]));
pick(['V.PRAEP']).forEach(v => assert.ok(/(Akk|Dat)/.test(v.x), v.w + ' | ' + v.x));
assert.strictEqual(pick(['V.PRAEP']).length, 20);
pick(['V.KASUS']).forEach(v => assert.ok(/(Akk|Dat)/.test(by[v.id].r + by[v.id].v), v.w));
let m = pick(['V.TRENN', 'V.PERF']); assert.ok(m.length === 20 && m.filter(v => by[v.id].g.includes('tach')).length >= 10);
m = pick(['V.MODAL']); assert.ok(m.length && m.every(v => by[v.id].g.includes('modal')));
assert.strictEqual(pick([], 'C1').length, 20);
console.log('level: OK');
