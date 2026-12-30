const assert = require('assert');
const D = require('../js/sprechen-data.js');
const S = require('../js/sprechen-core.js');

// Dữ liệu 21 phần đủ trường
assert.strictEqual(D.PARTS.length, 21);
D.PARTS.forEach((p, i) => {
  assert.strictEqual(p.n, i + 1);
  ['lv', 'exam', 'teil', 'kind', 'crit', 'de', 'vi', 'task', 'taskVi', 'goal'].forEach(k => assert.ok(p[k], 'part ' + p.n + ' ' + k));
  assert.ok(S.CRIT[p.crit], 'crit ' + p.crit);
  assert.ok(p.target[0] < p.target[1]);
  assert.ok(p.frame.length && p.red.length && p.tips.length && p.cards.length, 'content ' + p.n);
  p.focus.forEach(c => assert.ok(S.CODES[c], 'focus code ' + c));
});
assert.ok(D.PARTS[20].final);

// Prompt
const pr = S.prompt(15, { support: 'tukhoa', seconds: 185 });
assert.ok(pr.includes('Goethe-Zertifikat B1') && pr.includes('Interaktion') && pr.includes('###SPRECHEN###') && pr.includes('3:05'));
assert.ok(pr.includes('Audioaufnahme'));
assert.ok(!pr.includes('```'));
const pt = S.prompt(1, { text: 'Ich heiße Adler.' });
assert.ok(pt.includes('reine Textaufgabe') && pt.includes('Ich heiße Adler.'));

// Parse
const ai = "Hier ist die Bewertung:\n```\n### SPRECHEN ###\nTEIL: 15\nTRANSKRIPT: Ich schlage vor, wir besuchen ihn am Freitag.\nDann wir fahren mit Bus.\n**KRITERIUM:** Erfüllung | B | Bạn nói đủ 4 ý nhưng ý 4 hơi ngắn.\nKRITERIUM: Interaktion | C | Bạn ít hỏi lại.\nKRITERIUM: Wortschatz | B | ổn\nKRITERIUM: Strukturen | Stufe C | lỗi vị trí động từ\nKRITERIUM: Aussprache | A | rõ\nFEHLER: POS | „Dann wir fahren mit Bus.“ | Dann fahren wir mit dem Bus. | Sau Dann động từ đứng vị trí 2.\nFEHLER: XYZ | mit Bus | mit dem Bus | thiếu mạo từ\nSTAERKEN: Bạn chủ động mở lời.\nTIPPS: - Hỏi lại bạn nhiều hơn.\n- Tóm tắt cuối bài.\nVERBESSERT: Ich schlage vor, dass wir ihn am Freitag besuchen.\nREDEMITTEL: Was meinst du? | Bạn nghĩ sao?\n###ENDE###\n```";
const r = S.parse(ai, 15);
assert.deepStrictEqual(r.problems, []);
assert.strictEqual(r.part, 15);
assert.ok(r.transcript.includes('Dann wir fahren'));
assert.strictEqual(r.criteria.length, 5);
assert.strictEqual(r.criteria.find(c => c.k === 'STRUK').grade, 'C');
assert.strictEqual(r.errors.length, 2);
assert.strictEqual(r.errors[0].wrong, 'Dann wir fahren mit Bus.');
assert.strictEqual(r.errors[1].code, 'ANDERE');
assert.ok(r.tips.includes('Tóm tắt'));
assert.deepStrictEqual(r.red[0], ['Was meinst du?', 'Bạn nghĩ sao?']);
const sc = S.score(15, r.criteria);
assert.strictEqual(sc.pct, Math.round((75 + 50 + 75 + 50 + 100) / 5));
assert.ok(sc.pass);

// Erfüllung E → 0 cả phần
assert.strictEqual(S.score(17, [{ k: 'ERF', grade: 'E' }, { k: 'KOH', grade: 'A' }, { k: 'WORT', grade: 'A' }, { k: 'STRUK', grade: 'A' }, { k: 'AUS', grade: 'A' }]).pct, 0);
// Mock B1: tên "Teil 2 Wortschatz" khớp đúng nhóm; Teil 1 Erfüllung E chỉ làm 0 nhóm 1
const mock = S.parse('###SPRECHEN###\nTEIL: 21\nKRITERIUM: Teil 1 Erfüllung | E | -\nKRITERIUM: Teil 1 Interaktion | A | -\nKRITERIUM: Teil 2 Wortschatz | A | -\nKRITERIUM: Aussprache | B | -\n###ENDE###', 21);
assert.deepStrictEqual(mock.criteria.map(c => c.k), ['T1ERF', 'T1INT', 'T2WORT', 'AUS']);
assert.strictEqual(S.score(21, mock.criteria).pct, Math.round((0 + 0 + 100 + 75) / 4));
assert.ok(mock.problems.some(p => p.includes('Thiếu tiêu chí')));
// Sai phần
assert.ok(S.parse('###SPRECHEN###\nTEIL: 3\nKRITERIUM: Erfüllung | A | x\n###ENDE###', 4).problems.some(p => p.includes('phần 3')));
assert.ok(S.parse('không có gì', 1).problems.length);

// Thống kê
const now = new Date('2026-12-20T12:00:00');
const at = (part, score, daysAgo) => ({ part, score, created_at: new Date(now - daysAgo * 864e5).toISOString() });
const st = S.stats([at(1, 40, 6), at(1, 70, 5), at(2, 55, 4), at(2, 65, 1), at(3, 30, 0)], now);
assert.strictEqual(st.parts[1].best, 70);
assert.strictEqual(st.parts[2].prev, 55);
assert.strictEqual(st.passed, 2);
assert.strictEqual(st.tried, 3);
assert.strictEqual(st.streak, 2);
assert.strictEqual(st.next, 3);
assert.strictEqual(st.series.length, 14);
assert.ok(S.unlocked(4, st) && !S.unlocked(5, st));
console.log('sprechen OK');

// Theo tiêu chí Goethe A1–B2: A2 có Tương tác & du/Sie, B1 Teil 3 có Tương tác, gõ chữ thì bỏ Phát âm
assert.ok(S.crit(8).some(c => c.k === 'INT'));
assert.ok(!S.crit(9).some(c => c.k === 'INT'));
assert.ok(S.crit(20).some(c => c.k === 'INT'));
assert.ok(S.crit(21).some(c => c.k === 'T3INT'));
assert.ok(!S.crit(15, true).some(c => c.k === 'AUS'));
const tp = S.prompt(15, { text: 'Wir besuchen ihn am Freitag.' });
assert.ok(!tp.includes('KRITERIUM: Aussprache') && tp.includes('Aussprache deshalb NICHT'));
assert.ok(S.prompt(8).includes('mindestens 15 von 25') && S.prompt(1).includes('maximal 15 Punkte') && S.prompt(17).includes('ab 60 Punkten'));
const tr = S.parse('###SPRECHEN###\nKRITERIUM: Erfüllung | A | x\nKRITERIUM: Interaktion | B | x\nKRITERIUM: Wortschatz | B | x\nKRITERIUM: Strukturen | C | x\n###ENDE###', 15, { text: true });
assert.deepStrictEqual(tr.problems, []);
assert.strictEqual(S.score(15, tr.criteria).pct, Math.round((100 + 75 + 75 + 50) / 4));
assert.deepStrictEqual(S.examPoints(1, 100), { pts: 3, max: 3, whole: false }); // một Teil không được quy ra cả bài thi
assert.strictEqual(S.examPoints(2, 100).max, 6);
assert.strictEqual(S.examPoints(8, 68), null); assert.strictEqual(S.examPoints(15, 68), null); assert.strictEqual(S.examPoints(7, 68), null);
assert.deepStrictEqual(S.examPoints(14, 68), { pts: 17, max: 25, whole: true });
assert.deepStrictEqual(S.examPoints(21, 64), { pts: 64, max: 100, whole: true });
// Gõ chữ đếm riêng: vẫn mở phần sau nhưng không thành "đạt" và không vào điểm trung bình
const ty = S.stats([{ part: 1, score: 95, input: 'text', created_at: '2026-12-10T10:00:00Z' }, { part: 1, score: 40, input: 'audio', created_at: '2026-12-10T11:00:00Z' }, { part: 2, score: 90, input: 'text', created_at: '2026-12-10T12:00:00Z' }], '2026-12-10T13:00:00Z');
assert.strictEqual(ty.passed, 0); assert.strictEqual(ty.week, 40); assert.strictEqual(ty.total, 1); assert.strictEqual(ty.typed, 2);
assert.strictEqual(ty.parts[1].best, 40); assert.strictEqual(ty.parts[1].typedBest, 95); assert.ok(S.unlocked(3, ty));
assert.ok(S.crit(1).every(c => c.hint));
console.log('goethe criteria OK');
assert.deepStrictEqual(S.parse('###SPRECHEN###\nKRITERIUM: Sprache | C | x\nKRITERIUM: Aussprache | B | y\n###ENDE###', 1).criteria.map(c => c.k), ['REAL', 'AUS']);
