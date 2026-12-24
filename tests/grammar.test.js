const assert = require('assert');
const G = require('../js/grammar-core.js');

// Dữ liệu 14 ngày
assert.strictEqual(G.DAYS.length, 14);
const seen = {};
G.DAYS.forEach((d, i) => {
  assert.strictEqual(d.n, i + 1);
  ['lv', 'de', 'vi', 'total', 'src', 'topic', 'trap', 'task', 'taskVi'].forEach(k => assert.ok(d[k], d.n + ' ' + k));
  assert.ok(d.sec.length);
  d.sec.forEach(s => { if (s.t) s.t.forEach(r => assert.strictEqual(r.length, s.t[0].length, 'bảng lệch cột ' + d.n + ' ' + s.h)); });
  if (!d.final) assert.strictEqual(d.q.length, d.total, 'đủ số câu ngày ' + d.n);
  G.builtin(d.n).forEach(it => {
    const n0 = it.a.length;
    assert.strictEqual(G.invalid(it), '', d.n + ': ' + it.q);
    assert.strictEqual(it.a.length, n0, 'đáp án xếp câu không khớp thẻ từ: ' + it.q);
    assert.ok(it.e, 'giải thích ' + it.q);
    assert.ok(!seen[G.key(it)], 'trùng ' + it.q); seen[G.key(it)] = 1;
    it.a.forEach(a => assert.ok(G.check(it, a).ok));
    if (it.o) it.o.filter(o => o !== it.a[0]).forEach(o => assert.ok(!G.check(it, o).ok, 'phương án sai được tính đúng: ' + it.q));
  });
});

// So đáp án
const L = (a) => ({ t: 'L', a: [].concat(a) });
assert.ok(G.check(L('fährt'), ' fährt. ').ok);
assert.ok(G.check(L('fährt'), 'faehrt').ok && G.check(L('fährt'), 'faehrt').note);
assert.ok(!G.check(L('hätte'), 'hatte').ok);
assert.ok(!G.check(L('würde'), 'wurde').ok);
assert.ok(!G.check(L('kommt'), '').ok);
assert.ok(G.check(L('Das ist mein Bruder, der in Bonn wohnt.'), 'Das ist mein Bruder der in Bonn wohnt').ok);
assert.ok(G.check(L('Ihr'), 'ihr').note);

// Trắc nghiệm phân biệt hoa thường, xếp câu thì không nhắc hoa thường
assert.ok(!G.check({ t: 'M', a: ['Sie'], o: ['Sie', 'sie'] }, 'sie').ok);
assert.strictEqual(G.check({ t: 'O', a: ['Heute arbeite ich.'] }, 'heute arbeite ich.').note, '');
// Đề trộn: 40 câu, đủ 13 ngày, không trùng
const mix = G.mixed(40);
assert.strictEqual(mix.length, 40);
assert.strictEqual(new Set(mix.map(G.key)).size, 40);
assert.strictEqual(new Set(mix.map(x => x.d)).size, 13);
assert.deepStrictEqual(G.chips('ich / frage mich / wann ?'), { parts: ['ich', 'frage mich', 'wann'], end: '?' });

// Prompt
for (let n = 1; n <= 14; n++) {
  const p = G.promptExercise(n, { errors: [{ wrong: 'Ich helfe die Frau', correct: 'Ich helfe der Frau' }] });
  assert.ok(p.includes('genau ' + G.day(n).total + ' NEUE') && p.includes('###UEBUNG###') && p.includes('###ENDE###') && p.includes('helfe der Frau'));
  assert.ok(!p.includes('```') && !p.includes('undefined'));
  const g = G.promptGrade(n, 'schreiben', 'Heute ich arbeite.');
  assert.ok(g.includes('Heute ich arbeite.') && g.includes('###GRAMMATIK###') && !g.includes('```') && !g.includes('undefined'));
}
assert.ok(!G.promptExercise(1, { kind: 'O' }).includes('TYP: MC'));
assert.ok(G.promptGrade(14, 'sprechen', '').includes('Audioaufnahme'));
assert.ok(G.promptGrade(14, 'sprechen', 'Ich wohne').includes('reine Textaufgabe'));

// Tách bài tập
const raw = 'Hier:\n```\n### UEBUNG ###\nTAG: 2\n###AUFGABE###\nTYP: MC\nFRAGE: Ich habe \\_\\_\\_ Hund.\nA: ein\nB: einen\nC: einem\nLOESUNG: B\nERKLAERUNG: der Hund, Akk.\n' +
  '###AUFGABE###\n**TYP:** LUECKE\nFRAGE: Er ___ gern. (lesen)\nLÖSUNG: liest\nERKLÄRUNG: e → ie\n' +
  '###AUFGABE###\nTYP: ORDNEN\nFRAGE: heute / ich / arbeite .\nLOESUNG: Heute arbeite ich. || Ich arbeite heute. || Ich arbeite morgen.\nERKLAERUNG: V2\n' +
  '###AUFGABE###\nTYP: UMFORMEN\nFRAGE: Chuyển sang bị động: Man baut das Haus.\nLOESUNG: Das Haus wird gebaut.\nERKLAERUNG: Passiv\n' +
  '###AUFGABE###\nTYP: MC\nFRAGE: Das ist ___.\nA: gut\nB: gut\nC: rot\nLOESUNG: A\nERKLAERUNG: x\n' +
  '###AUFGABE###\nTYP: ORDNEN\nFRAGE: ich / bin / da .\nLOESUNG: Ich bin hier.\nERKLAERUNG: x\n' +
  '###AUFGABE###\nTYP: LUECKE\nFRAGE: Er ___ gern. (lesen)\nLOESUNG: liest\nERKLAERUNG: x\n###ENDE###\n```';
const r = G.parseExercise(raw, 2);
assert.strictEqual(r.items.length, 4);
assert.deepStrictEqual(r.items.map(x => x.t), ['M', 'L', 'O', 'U']);
assert.deepStrictEqual(r.items[0].a, ['einen']);
assert.strictEqual(r.items[0].q, 'Ich habe ___ Hund.');
assert.strictEqual(r.items[2].a.length, 2);
assert.strictEqual(r.dropped.length, 3);
assert.ok(G.parseExercise(raw, 3).problems.some(p => p.includes('Ngày 2')));
assert.ok(G.parseExercise('abc', 1).problems.length);

// Tách kết quả chấm
const gr = G.parseGrade('###GRAMMATIK###\nTAG: 1\nSTELLE: „Heute ich arbeite“ | F | Verbposition 2\nSTELLE: Ich wohne in Hanoi | R | Präsens\nSTELLE: Ich wohne in Hanoi | R | Präsens\nSTELLE: Er kommt | richtig | Präsens\nFEHLER: POS | Heute ich arbeite | Heute arbeite ich | động từ vị trí 2\nFEHLER: ABC | mit der Bus | mit dem Bus | Dativ\nSTAERKEN: tốt\nTIPPS: - một\n- hai\nVERBESSERT: Heute arbeite ich.\n###ENDE###', 1);
assert.strictEqual(gr.uses.length, 3);
assert.strictEqual(gr.uses.filter(u => u.ok).length, 2);
assert.strictEqual(gr.errors[0].code, 'POS');
assert.strictEqual(gr.errors[1].code, 'ANDERE');
assert.ok(gr.tips.includes('hai'));
assert.deepStrictEqual(gr.problems, []);

// Thống kê
const now = new Date('2026-12-24T12:00:00');
const at = (day, kind, correct, total, ago) => ({ day, kind, source: 'app', correct, total, score: G.pct(correct, total), created_at: new Date(now - ago * 864e5).toISOString() });
const st = G.stats([at(1, 'ueben', 10, 20, 2), at(1, 'ueben', 16, 20, 1), at(1, 'schreiben', 8, 10, 1), at(2, 'ueben', 15, 20, 0), at(3, 'ueben', 5, 5, 0), at(null, 'loi', 3, 4, 0)],
  [{ day: '2026-12-24', lesson: 2, seconds: 600 }], now);
assert.ok(st.days[1].done);
assert.strictEqual(st.done, 1);
assert.strictEqual(st.next, 2);
assert.strictEqual(st.days[2].state, 'weak');
assert.ok(!st.days[3].ex, 'bộ bài thiếu câu không tính đạt');
assert.strictEqual(st.streak, 3);
assert.strictEqual(st.acc, G.pct(49, 69));
assert.strictEqual(st.seconds, 600);
// Ngày 14: cần 34/40 + viết + nói
const f = (c) => G.stats([at(14, 'ueben', c, 40, 0), at(14, 'schreiben', 8, 10, 0), at(14, 'sprechen', 8, 10, 0)], [], now).days[14];
assert.ok(f(34).done && !f(33).done);
assert.ok(!G.stats([at(14, 'ueben', 40, 40, 0), at(14, 'schreiben', 8, 10, 0)], [], now).days[14].done);
assert.ok(G.csv(st).includes('Cấu trúc câu'));
console.log('grammar.test.js: OK');
