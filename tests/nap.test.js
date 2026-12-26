// node tests/nap.test.js — nạp câu hỏi bằng AI và Hồ sơ năng lực (js/nap-core.js)
const assert = require('assert');
const N = require('../js/nap-core.js');
const G = require('../js/grammar-core.js');
const SP = require('../js/sprechen-data.js');
const L = require('../js/lesen-core.js');
global.window = {}; require('../js/verbs-data.js'); const VERBS = window.TW_VERBS || require('../js/verbs-data.js');

// ---------- Mã nội dung ----------
// Cả 62 chủ điểm ngữ pháp đều thuộc đúng một nhóm trong Hồ sơ.
const inGroups = N.GROUPS.flatMap(g => g[2]);
Object.keys(G.TOPICS).forEach(c => assert.strictEqual(inGroups.filter(x => x === c).length, 1, 'chủ điểm ' + c));
inGroups.forEach(c => assert.ok(G.TOPICS[c] || N.TOPICS.verb[c] || N.TOPICS.loi[c] || N.TOPICS.vocab[c], 'mã lạ ' + c));

// ---------- Prompt ----------
const words = [{ w: 'der Termin, -e', m: 'cuộc hẹn' }, { w: 'sich bewerben', m: 'ứng tuyển', x: 'um + Akk' }];
['vocab', 'verb', 'loi'].forEach(a => {
  const p = N.prompt(a, { count: 30, kind: 'L', diff: 'kho', level: 'A2', sit: 'khám bệnh', words: a === 'loi' ? [] : words, errors: [{ wrong: 'Ich gehe zu Arzt.', correct: 'Ich gehe zum Arzt.' }], known: ['Der Termin ist um acht.'] });
  assert.ok(p.includes('genau 30 NEUE Aufgaben') && p.includes('NIVEAU: A2') && p.includes('khám bệnh') && p.includes('BEREICH: ' + N.AREAS[a].de), a);
  assert.ok(p.includes('Ich gehe zum Arzt.') && p.includes('Der Termin ist um acht.') && p.includes('SCHWIERIGKEIT'), a);
  assert.ok(!/undefined|null|NaN|\[object/.test(p), a + ': chuỗi hỏng trong prompt');
  assert.ok((p.match(/###AUFGABE###/g) || []).length === 1, a + ': chỉ một dạng thì chỉ một mẫu');
});
Object.keys(N.KINDS).forEach(a => Object.keys(N.KINDS[a]).forEach(k => assert.ok(N.prompt(a, { kind: k }).includes('###ENDE###'), a + k)));
assert.ok(N.prompt('gram', { codes: ['A2.PERFEKT'], count: 40, diff: 'de' }).includes('BEREICH: GRAMMATIK'));

// ---------- Đọc kết quả AI ----------
const task = (o) => '###AUFGABE###\n' + Object.keys(o).map(k => k + ': ' + o[k]).join('\n');
const wrap = (de, l) => 'Gerne!\n```\n###UEBUNG###\nBEREICH: ' + de + '\n' + l.map(task).join('\n') + '\n###ENDE###\n```';
const vocabRaw = wrap('WORTSCHATZ', [
  { TYP: 'MC', CODE: 'TU.NGHIA', WORT: 'Termin', STUFE: 'leicht', ANWEISUNG: 'Chọn từ đúng nghĩa', FRAGE: 'Ich habe morgen einen ___ beim Arzt.', A: 'Termin', B: 'Tisch', C: 'Urlaub', LOESUNG: 'A', BEDEUTUNG: 'Ngày mai tôi có hẹn ở bác sĩ.', ERKLAERUNG: 'Termin là cuộc hẹn.' },
  { TYP: 'LUECKE', CODE: 'TU.KOMBI', WORT: 'sich bewerben', STUFE: 'mittel', ANWEISUNG: 'Điền giới từ', FRAGE: 'Ich bewerbe mich ___ die Stelle.', LOESUNG: 'um || auf', BEDEUTUNG: 'Tôi ứng tuyển vị trí đó.', ERKLAERUNG: 'sich bewerben um + Akkusativ.' },
  { TYP: 'UMFORMEN', CODE: 'TU.SATZ', WORT: 'der Termin, -e', STUFE: 'schwer', ANWEISUNG: 'Dịch sang tiếng Đức, dùng: der Termin', FRAGE: 'Tôi muốn dời lịch hẹn.', LOESUNG: 'Ich möchte den Termin verschieben.', BEDEUTUNG: 'Tôi muốn dời lịch hẹn.', ERKLAERUNG: 'den Termin là Akkusativ.' },
  { TYP: 'LUECKE', CODE: 'TU.NGHIA', WORT: 'Termin', FRAGE: 'Câu thiếu đáp án ___ .', LOESUNG: '' }
]);
assert.strictEqual(N.detect(vocabRaw), 'vocab');
const own = [{ id: 'w1', w: 'der Termin, -e' }, { id: 'w2', w: 'sich bewerben' }];
const v = N.parse('vocab', vocabRaw, { words: own });
assert.strictEqual(v.items.length, 3); assert.ok(v.problems.length, 'phải báo câu bị bỏ');
assert.deepStrictEqual(v.items.map(x => x.wid), ['w1', 'w2', 'w1'], 'gắn về đúng từ trong kho dù AI bỏ mạo từ');
assert.deepStrictEqual(v.items.map(x => x.s), ['de', 'tb', 'kho']);
assert.ok(G.check(v.items[1], 'auf').ok && G.check(v.items[1], 'um').ok && !G.check(v.items[1], 'für').ok);
assert.ok(G.check(v.items[2], 'Ich möchte den Termin verschieben.').ok);
// Nạp lại đúng bộ cũ: không còn câu nào.
const known = {}; v.items.forEach(x => { known[x.id] = 1; });
assert.strictEqual(N.parse('vocab', vocabRaw, { words: own, known }).items.length, 0);
assert.strictEqual(N.detect(wrap('VERBEN', [])), 'verb'); assert.strictEqual(N.detect('###LESEN###\nTITEL: x'), 'lesen');
assert.strictEqual(N.detect('###UEBUNG###\nCODE: V.PERF'), 'verb'); assert.strictEqual(N.detect('###UEBUNG###\nCODE: B1.DAMIT'), 'gram'); assert.strictEqual(N.detect('xin chào'), '');
const e1 = N.parse('loi', wrap('FEHLER', [{ TYP: 'KORRIGIEREN', CODE: 'KAS', STUFE: 'mittel', ANWEISUNG: 'Xem lại mạo từ', FRAGE: 'Ich helfe den Mann.', LOESUNG: 'Ich helfe dem Mann.', BEDEUTUNG: 'Tôi giúp người đàn ông.', ERKLAERUNG: 'helfen + Dativ.' }]), {}).items;
assert.strictEqual(e1.length, 1); assert.strictEqual(e1[0].c, 'KAS'); assert.ok(G.check(e1[0], 'Ich helfe dem Mann.').ok && !G.check(e1[0], 'Ich helfe den Mann.').ok);
assert.strictEqual(G.source(e1[0]), 'Ich helfe den Mann.');

// ---------- Đề nói ----------
const partOf = n => SP.PARTS[n - 1];
SP.PARTS.forEach(p => { const t = N.promptSpeak(p, { diff: 'kho', sit: 'nhà ở' }); assert.ok(t.includes('TEIL: ' + p.n) && t.includes('nhà ở') && !/undefined|\[object/.test(t), 'phần ' + p.n); });
const sraw = '```\n###SPRECHAUFGABE###\nTEIL: 1\nTHEMA: Im Sprachkurs\nTHEMA_VI: Ở lớp tiếng\nAUFGABE: Stellen Sie sich im Kurs vor.\nAUFGABE_VI: Giới thiệu trong lớp.\nKARTEN: Name? | Land? | Beruf?\nPARTNER: Wie heißen Sie?\nPARTNER: Woher kommen Sie?\nRAHMEN: Ich heiße ___.\nREDEMITTEL: Freut mich. | Rất vui.\nTIPP: Nói chậm.\n###ENDE###\n```';
assert.strictEqual(N.detect(sraw), 'noi');
const sp = N.parseSpeak(sraw, partOf, 5);
assert.strictEqual(sp.n, 1); assert.deepStrictEqual(sp.data.cards, ['Name?', 'Land?', 'Beruf?']); assert.strictEqual(sp.data.partner.length, 2); assert.deepStrictEqual(sp.data.red, [['Freut mich.', 'Rất vui.']]);
assert.ok(N.parseSpeak(sraw.replace('###ENDE###', ''), partOf).error); assert.ok(N.parseSpeak(sraw.replace(/^RAHMEN.*$/m, ''), partOf).error);

// ---------- Kho ----------
const D = '2026-12-24', row = (i, o) => Object.assign({ id: 'q' + i, area: 'vocab', topic: 'TU.NGHIA', diff: 'tb', qtype: 'M', data: { q: 'x' + i }, hash: 'h' + i, tries: 0, rights: 0, streak: 0, last_ok: null, due_date: null, hidden: false }, o);
const rows = [row(1), row(2, { diff: 'kho' }), row(3, { diff: 'de' }), row(4, { tries: 1, last_ok: true, due_date: '2026-12-23' }), row(5, { tries: 1, last_ok: false, due_date: D }), row(6, { tries: 1, last_ok: true, due_date: '2026-12-30' }), row(7, { hidden: true }), row(8, { area: 'verb' }), row(9, { area: 'noi', qtype: 'DE' })];
const bk = N.bank(rows, 'vocab', D);
assert.deepStrictEqual([bk.all, bk.fresh, bk.due, bk.wrong, bk.done, bk.low], [6, 3, 2, 1, 3, true]);
assert.deepStrictEqual(N.choose(rows, 'vocab', { mode: 'fresh', max: 20, today: D }).map(x => x.bid), ['q3', 'q1', 'q2'], 'dễ trước, khó sau');
assert.deepStrictEqual(N.choose(rows, 'vocab', { mode: 'due', max: 20, today: D }).map(x => x.bid), ['q5', 'q4'], 'câu sai trước');
const many = []; for (let i = 0; i < 60; i++) many.push(row(100 + i, { diff: i < 40 ? 'de' : 'kho' }));
assert.strictEqual(N.choose(many, 'vocab', { mode: 'fresh', max: 20, today: D }).filter(x => +x.bid.slice(1) >= 140).length, 10, 'chia đều mức khó');
const back = N.toRow('vocab', v.items[0], { level: 'A2' });
assert.ok(back.ref === 'w1' && back.level === 'A2' && back.diff === 'de' && back.hash === v.items[0].id);
assert.strictEqual(N.toRow('gram', { id: 'a', t: 'L', c: 'B1.DAMIT', q: 'q', a: ['a'] }).level, 'B1');
assert.strictEqual(G.idOf(N.fromRow(Object.assign({ id: 'z', tries: 0 }, back))), back.hash, 'cất rồi lấy ra vẫn cùng mã');

// ---------- Chọn từ, động từ, độ khó ----------
const w = [{ id: 1, word: 'a', meaning: 'x', lapses: 0, reps: 5, due_date: '2027-01-01', created_at: '2026-01-01' }, { id: 2, word: 'b', meaning: 'x', lapses: 4, reps: 5, due_date: '2027-01-01', created_at: '2026-02-01' }, { id: 3, word: 'c', meaning: 'x', lapses: 0, reps: 5, due_date: D, created_at: '2026-03-01' }];
assert.deepStrictEqual(N.pickWords(w, 2, 'yeu', D).map(x => x.w), ['b', 'c']); assert.deepStrictEqual(N.pickWords(w, 1, 'moi', D).map(x => x.w), ['c']);
assert.ok(VERBS.length > 400);
const lvOf = {}; VERBS.forEach(x => { lvOf[x.id] = x; });
assert.ok(N.pickVerbs(VERBS, { level: 'A1', src: 'ngau', codes: ['V.TRENN'], n: 10 }).every(x => lvOf[x.id].lv === 'A1' && lvOf[x.id].g.includes('tach')));
assert.ok(N.pickVerbs(VERBS, { level: 'B1', src: 'ngau', codes: ['V.REFL'], n: 5 }).every(x => lvOf[x.id].g.includes('sich')));
const hard = VERBS.filter(x => x.lv === 'B1')[5];
assert.strictEqual(N.pickVerbs(VERBS, { level: 'B1', src: 'yeu', prog: { [hard.id]: { wrong_count: 3 } }, n: 3 })[0].id, hard.id, 'động từ hay sai lên đầu');
assert.deepStrictEqual([null, 40, 70, 90].map(a => N.auto('vocab', { acc: a }).diff), ['mix', 'de', 'tb', 'kho']);

// ---------- Hồ sơ năng lực ----------
const now = +new Date('2026-12-24T12:00:00Z'), at = d => new Date(now - d * 864e5).toISOString(), rep = (n, f) => Array.from({ length: n }, (_, i) => f(i));
let p = N.profile({}, now);
assert.ok(p.skills.every(s => s.pct === null && s.tone === 'none' && s.cap === null) && p.level === '' && p.lows.length === 0 && p.known === 0 && p.total === 0);
const tr = (code, ok, fl) => ['id', code, ok, fl || 0];
p = N.profile({
  attempts: [{ kind: 'loi', created_at: at(1), tr: [].concat(rep(9, () => tr('B1.PASSIV.VORGANG', 0)), [tr('B1.PASSIV.VORGANG', 1)], rep(12, () => tr('A2.PERFEKT', 1)), rep(20, () => tr('B1.RELATIV.NOM', 1, G.HELP)), rep(20, () => tr('B1.RELATIV.NOM', 0, G.SEEN)), [tr('A2.PERFEKT', 2)]) }],
  reviews: rep(50, i => ({ question_type: 'trac_nghiem', correct: i < 30, reviewed_at: at(i / 10) })),
  reading: [{ meta: { level: 'B1' }, last: { right: 9, total: 10, at: at(3) }, created_at: at(9) }],
  speaking: [{ part: 1, score: 70, created_at: at(2) }, { part: 2, score: 50, created_at: at(1) }], partLv: () => 'A1',
  answers: [].concat(rep(10, i => ({ area: 'vocab', topic: 'TU.NGHIA', correct: true, helped: false, first: true, level: 'A2', created_at: at(200) })), rep(5, () => ({ area: 'gram', topic: 'A2.PERFEKT', correct: false, first: true, created_at: at(1) })), rep(11, () => ({ area: 'loi', topic: 'KAS', correct: false, first: true, level: 'A2', created_at: at(1) })))
}, now);
const S = k => p.skills.find(x => x.k === k), g = k => p.groups.find(x => x.k === k);
assert.strictEqual(S('tu').pct, 75, '40 câu gần nhất: 30 đúng'); assert.strictEqual(S('tu').n, 40);
assert.strictEqual(g('bd').pct, 10); assert.strictEqual(g('bd').tone, 'low'); assert.strictEqual(g('thi').pct, 100, 'câu chờ xác nhận và câu AI ngữ pháp không tính hai lần');
assert.strictEqual(g('qh').pct, null, 'câu có trợ giúp hoặc câu cũ không tính'); assert.strictEqual(g('cach').pct, 0);
assert.strictEqual(S('doc').pct, 90); assert.strictEqual(S('noi').pct, 60); assert.strictEqual(S('viet').pct, null);
assert.deepStrictEqual(N.weakCodes(rep(4, i => ({ area: 'verb', topic: 'V.PERF', correct: i === 0 })), 'verb'), ['V.PERF']);
// Trình độ của từng kỹ năng: n câu, ok câu đúng, trải trên d ngày.
const ans = (area, lv, n, ok, d = 3) => rep(n, i => ({ area, topic: { vocab: 'TU.NGHIA', verb: 'V.PERF', loi: 'KAS' }[area], level: lv, correct: i < ok, first: true, created_at: at(1 + i % d) }));
const sk = (p, k) => p.skills.find(x => x.k === k), lvOfSkill = (answers, k = 'tu') => sk(N.profile({ answers }, now), k);
assert.strictEqual(lvOfSkill(ans('vocab', 'A1', 20, 18)).level, 'A1');
assert.strictEqual(lvOfSkill(ans('vocab', 'A1', 20, 17)).level, '', 'mới 20 câu thì 85% chưa đủ chắc');
assert.strictEqual(lvOfSkill(ans('vocab', 'A1', 60, 50)).level, 'A1', '60 câu thì 83% là đủ');
assert.strictEqual(lvOfSkill(ans('vocab', 'A1', 40, 40, 2)).cap, null, 'dồn vào 2 ngày thì chưa đo');
assert.strictEqual(lvOfSkill(ans('vocab', 'A1', 19, 19)).cap, null, 'dưới 20 câu thì chưa đo');
let x1 = lvOfSkill([].concat(ans('vocab', 'A1', 30, 29), ans('vocab', 'A2', 30, 28), ans('vocab', 'B1', 30, 12)));
assert.deepStrictEqual([x1.level, x1.levels.map(l => l.tone).join()], ['A2', 'ok,ok,low,none']);
x1 = lvOfSkill([].concat(ans('vocab', 'A1', 30, 10), ans('vocab', 'B1', 30, 30)));
assert.deepStrictEqual([x1.level, x1.cap, x1.under], ['', -1, 'A1'], 'mức dưới chưa vững thì không nhảy lên mức trên');
x1 = lvOfSkill(ans('vocab', 'B1', 30, 15)); assert.deepStrictEqual([x1.level, x1.cap, x1.under], ['', 1, 'B1'], 'chỉ đo B1 và chưa vững: dưới B1');
assert.strictEqual(lvOfSkill([].concat(ans('vocab', 'A1', 60, 60).map(a => Object.assign(a, { created_at: at(30 + a.created_at.length % 5) })), ans('vocab', 'A1', 60, 20))).level, '', 'câu mới đẩy câu cũ ra');
// Trình độ chung: ít nhất 3 kỹ năng, theo kỹ năng thấp nhất. Nói: 3 lượt trong 2 ngày.
const talk = (part, sc, ds) => ds.map(d => ({ part, score: sc, created_at: at(d) })), base2 = [].concat(ans('vocab', 'A2', 30, 30), ans('verb', 'B1', 30, 30));
assert.strictEqual(N.profile({ answers: base2 }, now).level, '', 'mới 2 kỹ năng');
p = N.profile({ answers: base2, speaking: talk(1, 90, [1, 2, 3]), partLv: () => 'A1' }, now);
assert.deepStrictEqual([p.level, p.lows.join(), p.known], ['A1', 'Nói', 3]);
assert.strictEqual(sk(N.profile({ speaking: talk(1, 90, [1, 1, 1]), partLv: () => 'A1' }, now), 'noi').cap, null);
// Bài đọc làm lại không tính, chỉ lấy lần đầu.
p = N.profile({ reading: rep(3, i => ({ meta: { level: 'A2' }, created_at: at(i + 1), last: { right: 10, total: 10, at: at(0), first: { right: 5, total: 10, at: at(i + 1) } } })) }, now);
assert.deepStrictEqual([sk(p, 'doc').pct, sk(p, 'doc').under], [50, 'A2']);
// Việc nên luyện: mức thấp trước, đã đo mà chưa vững trước chưa đo; kỹ năng đã tới mức cao nhất thì thôi.
p = N.profile({ answers: [].concat(base2, ans('vocab', 'B1', 30, 15), ans('verb', 'B2', 30, 30)), speaking: talk(1, 50, [1, 2, 3]), partLv: () => 'A1' }, now);
assert.deepStrictEqual(p.steps.map(s => s.k + s.lv), ['noiA1', 'gramA1', 'docA1']); assert.strictEqual(p.steps[1].codes.length, 5);
assert.ok(p.steps[1].codes.every(c => G.level(c) === 'A1')); assert.ok(!p.steps.some(s => s.k === 'verb'));
assert.strictEqual(N.profile({}, now).steps[0].why, 'Cần thêm 20 câu để đo');

// ---------- Dán nhầm chính prompt ----------
['gram', 'vocab', 'verb', 'loi'].forEach(a => { const r = N.parse(a, N.prompt(a, {}), {}); assert.strictEqual(r.items.length, 0, a); assert.strictEqual(r.problems[0], G.PASTED); });
assert.strictEqual(N.parseSpeak(N.promptSpeak(SP.PARTS[14], {}), partOf).error, G.PASTED);
[L.promptExam('goethe', 'B1', 'T1', ''), L.promptFree('B1', '', '', 'vua')].forEach(t => assert.ok(G.isPrompt(t)));
assert.ok(!G.isPrompt(vocabRaw) && !G.isPrompt('Du bist krank.'));

// ---------- Luyện đọc: tuỳ chỉnh ----------
assert.ok(/genau 15 Verständnisaufgaben, alle vom TYP MC/.test(L.promptFree('B1', '', '', 'vua', { count: 15, kind: 'MC', diff: 'kho' })));
assert.ok(/SCHWIERIGKEIT: anspruchsvoll/.test(L.promptExam('goethe', 'B1', 'T1', '', { diff: 'kho' })) && /genau wie in der echten Prüfung/.test(L.promptExam('goethe', 'B1', 'T1', '')));
console.log('nap: OK');
