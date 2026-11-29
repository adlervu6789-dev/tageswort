// Chạy: node tests/srs.test.js
const assert = require('assert');
const S = require('../js/srs.js');
const T = '2026-11-30T09:00:00';

// SM-2
let w = { ease: 2.5, reps: 0, interval_days: 0, lapses: 0 };
w = Object.assign(w, S.sm2(w, 5, T)); assert.strictEqual(w.interval_days, 1); assert.strictEqual(w.due_date, '2026-12-01');
w = Object.assign(w, S.sm2(w, 4, T)); assert.strictEqual(w.interval_days, 6);
w = Object.assign(w, S.sm2(w, 5, T)); assert.ok(w.interval_days >= 15);
const before = w.ease;
w = Object.assign(w, S.sm2(w, 1, T)); assert.strictEqual(w.interval_days, 1); assert.strictEqual(w.reps, 0); assert.strictEqual(w.lapses, 1); assert.ok(w.ease < before);
let big = S.sm2({ ease: 2.5, reps: 5, interval_days: 20, lapses: 0 }, 5, T); assert.strictEqual(big.status, 'da_thuoc');

// Chấm gõ
assert.ok(S.checkTyped('der Antrag', 'der Antrag, -¨e').ok);
assert.ok(S.checkTyped('Der antrag', 'der Antrag, -¨e').ok);
let r = S.checkTyped('die Antrag', 'der Antrag, -¨e'); assert.ok(!r.ok && r.articleWrong);
r = S.checkTyped('Antrag', 'der Antrag, -¨e'); assert.ok(!r.ok && r.missingArticle);
r = S.checkTyped('der Antrak', 'der Antrag, -¨e'); assert.ok(r.ok && r.nearly);
assert.ok(S.checkTyped('anrufen', 'an|rufen').ok);
assert.ok(S.checkTyped('sich versoehnen', 'sich versöhnen').ok);
assert.ok(!S.checkTyped('Haus', 'der Antrag').ok);

// Đục lỗ
let c = S.findCloze('Ich stelle morgen einen Antrag auf ein Visum.', 'der Antrag, -¨e');
assert.strictEqual(c.answer, 'Antrag');
c = S.findCloze('Ich rufe meine Mutter jeden Tag an.', 'an|rufen');
assert.strictEqual(c.answer, 'rufe');
c = S.findCloze('Wir haben uns gestern versöhnt.', 'sich versöhnen');
assert.strictEqual(c.answer, 'versöhnt');
c = S.findCloze('Die Betreuung der Kinder ist wichtig.', 'die Betreuung, -en');
assert.strictEqual(c.answer, 'Betreuung');
assert.strictEqual(S.findCloze('Das ist gut.', 'der Antrag'), null);

console.log('OK: kiểm thử ôn tập đạt');
