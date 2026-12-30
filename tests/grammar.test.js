const assert = require('assert');
const G = require('../js/grammar-core.js');

// ---------- Dữ liệu ----------
assert.strictEqual(G.VERSION, '3.0');
assert.strictEqual(G.DAYS.length, 14);
assert.strictEqual(Object.keys(G.TOPICS).length, 62);
const prints = {};
let main = 0, chk = 0;
function sound(it, where) {
  const n0 = it.a.length;
  assert.strictEqual(G.invalid(it), '', where + ': ' + it.q);
  assert.strictEqual(it.a.length, n0, 'đáp án xếp câu không khớp thẻ từ: ' + it.q);
  assert.ok(it.e || /-C\d/.test(it.id), 'giải thích ' + it.q); // câu tự kiểm dẫn thẳng về mục lý thuyết
  assert.ok(G.TOPICS[it.c], 'mã chủ điểm ' + it.c);
  it.a.forEach(a => assert.strictEqual(G.check(it, a).st, 1, it.q + ' → ' + a));
  if (it.o) it.o.filter(o => o !== it.a[0]).forEach(o => assert.strictEqual(G.check(it, o).st, 0, 'phương án sai được tính đúng: ' + it.q));
  const p = it.t + G.loose(it.q) + G.loose(it.a[0]);
  assert.ok(!prints[p], 'trùng ' + it.q); prints[p] = 1;
}
G.DAYS.forEach((d, i) => {
  assert.strictEqual(d.n, i + 1);
  ['id', 'lv', 'de', 'vi', 'total', 'src', 'task', 'taskVi'].forEach(k => assert.ok(d[k], d.n + ' ' + k));
  assert.ok(d.goals.length && d.plan.length && d.trap.length && d.req.length && d.sec.length);
  d.sec.forEach(s => {
    assert.ok('kcn'.includes(s.k), 'mức ' + s.h);
    s.b.forEach(b => { if (b[0] === 't') b[1].forEach(r => assert.strictEqual(r.length, b[1][0].length, 'bảng lệch cột ' + d.n + ' ' + s.h)); });
  });
  const text = JSON.stringify([d.sec, d.trap, d.goals, d.plan, d.tier, d.task, d.req]);
  assert.ok(!/undefined|\[S\d|\[W\d|AI_KEY|TODO/.test(text), 'ghi chú nội bộ lọt vào bài ngày ' + d.n);
  (d.src.match(/\[[SW]\d+\]/g) || []).forEach(x => assert.ok(G.SOURCES[x.slice(1, -1)], 'nguồn ' + x));
  assert.strictEqual(G.builtin(d.n).length, d.total);
  G.builtin(d.n).forEach(it => { sound(it, 'ngày ' + d.n); main++; assert.ok(G.TOPICS[it.c][2] <= d.n, it.id + ' hỏi chủ điểm chưa học ' + it.c); });
  G.checks(d.n).forEach(it => { sound(it, 'tự kiểm ' + d.n); chk++; });
});
assert.strictEqual(main, 230); // 190 câu của ngày 1–13 + 40 câu ngày 14
assert.strictEqual(chk, 52);
const all = G.pick(Object.keys(G.TOPICS), { per: 99, max: 999 });
assert.strictEqual(all.length, 278); // 288 câu trong kho, trừ 10 câu trùng với bài chính
all.forEach(it => assert.ok(!/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽềểễệỉịọỏốồổỗộớờởỡợụủứừửữự()_]/i.test(G.full(it)), 'câu đọc lên còn lẫn chỉ dẫn: ' + G.full(it)));
all.forEach(it => sound(it, 'kho ' + it.id));
Object.keys(G.TOPICS).forEach(c => { const t = G.topic(c); assert.ok(all.filter(x => x.c === c).length >= 3, c); assert.ok(t.sec.length && t.sec.every(i => G.day(t.day).sec[i]), 'lý thuyết ' + c); });

// ---------- So đáp án ----------
const L = a => ({ t: 'L', q: 'x ___', a: [].concat(a) });
assert.ok(G.check(L('fährt'), ' fährt. ').ok);
assert.ok(G.check(L('fährt'), 'faehrt').ok);
assert.ok(!G.check(L('hätte'), 'hatte').ok);
assert.ok(!G.check(L('würde'), 'wurde').ok);
assert.ok(!G.check(L('kommt'), '').ok);
assert.strictEqual(G.check({ t: 'M', q: '___', a: ['Sie'], o: ['Sie', 'sie'] }, 'sie').st, 0);
// Viết lại câu: khác câu mẫu thì chờ xác nhận, không chấm sai
const U = { t: 'U', q: 'Nối: Er ist krank. Er arbeitet.', a: ['Er arbeitet, obwohl er krank ist.'] };
assert.strictEqual(G.check(U, 'Er arbeitet, obwohl er krank ist.').st, 1);
assert.strictEqual(G.check(U, 'Obwohl er krank ist, arbeitet er trotzdem.').st, 2);
assert.strictEqual(G.check(U, '').st, 0);
// Sửa lỗi: chép nguyên câu sai là sai
const E1 = G.builtin(1).concat(...G.DAYS.slice(1).map(d => G.builtin(d.n))).find(x => x.t === 'E');
assert.strictEqual(G.check(E1, G.source(E1)).st, 0);

// ---------- Đề ngày 14 ----------
assert.deepStrictEqual(G.exam({}, {}).map(x => x.id), G.builtin(14).map(x => x.id));
const e2 = G.exam({ 'D14-Q01': 1 }, {});
assert.strictEqual(e2.length, 40); assert.strictEqual(new Set(e2.map(x => x.id)).size, 40);
assert.deepStrictEqual(['A1', 'A2', 'B1'].map(l => e2.filter(x => G.level(x.c) === l).length), [12, 12, 16]);
assert.ok(e2.every(x => !/^D14/.test(x.id)));
assert.deepStrictEqual(G.byLevel([['D14-Q12', 'B1.X', 1, 0], ['D14-Q13', 'A1.X', 0, 0], ['D14-Q25', 'A1.X', 1, 0]]), { A1: [1, 1], A2: [0, 1], B1: [1, 1] });

// ---------- Chọn câu ôn: câu mới trước ----------
const c0 = G.DAYS[0].codes[0], pool0 = all.filter(x => x.c === c0), seen0 = {}; pool0.slice(1).forEach(x => { seen0[x.id] = 1; });
const pk = G.pick([c0], { seen: seen0, per: 3, max: 3 });
assert.strictEqual(pk[0].id, pool0[0].id); assert.ok(!pk[0].old && pk[1].old);
assert.strictEqual(G.pick([c0], { seen: seen0, per: 3, max: 3, fresh: true }).length, 1);

// ---------- Prompt và tách đề AI ----------
G.DAYS.forEach(d => { const p = G.promptExercise(d.n, {}); d.codes.forEach(c => assert.ok(p.includes(c))); assert.ok(p.includes('###ENDE###') && p.includes('genau ' + d.total)); });
const pe = G.promptExercise(null, { codes: [c0], count: 10, kind: 'O', topic: 'Arzt', errors: [{ wrong: 'Ich bist', correct: 'Ich bin' }], known: ['Ich bin da.'] });
assert.ok(pe.includes('ORDNEN') && !pe.includes('TYP: MC') && pe.includes('Ich bist') && pe.includes('Arzt') && !/TAG:/.test(pe));
const cd = G.DAYS[2].codes[0];
const ai = n => '```\n###UEBUNG###\nTAG: 3\n' + Array.from({ length: n }, (_, i) => `###AUFGABE###\nTYP: ${i % 2 ? 'LUECKE' : 'MC'}\nCODE: ${cd}\nFRAGE: Satz ${i} ich ___ gehen. ${i % 2 ? '(müssen)' : ''}\n${i % 2 ? '' : 'A: muss\nB: musst\nC: müssen\n'}LOESUNG: ${i % 2 ? 'muss' : 'A'}\nERKLAERUNG: ich → muss`).join('\n') + '\n###ENDE###\n```';
let r = G.parseExercise(ai(10), 3);
assert.strictEqual(r.items.length, 10); assert.deepStrictEqual(r.problems, []); assert.ok(r.items.every(x => x.c === cd && x.d === 3));
const known = {}; known[r.items[0].id] = 1;
assert.strictEqual(G.parseExercise(ai(10), 3, { known }).items.length, 9);
assert.strictEqual(G.parseExercise('xin chào', 3).items.length, 0);
assert.ok(G.parseExercise(ai(4).replace(/###ENDE###/, ''), 3).problems.join().includes('ngắt'));

// ---------- Chấm bài viết bằng JSON ----------
const cs = ['A1.PRESENT', 'A1.V2'].every(c => G.TOPICS[c]) ? ['A1.PRESENT', 'A1.V2'] : G.DAYS[0].codes.slice(0, 2);
const text = 'Ich wohne in Hanoi. Heute ich arbeite.', req = [['Name', 'Tên'], ['Ort', 'Nơi ở']];
const js = { schema: 'tageswort-feedback-v3', requirements: [{ id: 'r1', status: 'missing' }, { id: 'r2', status: 'met' }], occurrences: [
  { topicId: cs[0], quote: 'Ich wohne in Hanoi', status: 'correct' }, { topicId: cs[1], quote: 'Heute ich arbeite', status: 'incorrect', correction: 'Heute arbeite ich', reasonVi: 'V2' },
  { topicId: cs[1], quote: 'Heute ich arbeite', status: 'incorrect' }, { topicId: cs[0], quote: 'Ich lebe in Berlin', status: 'correct' }, { topicId: 'C2.X', quote: 'Hanoi', status: 'correct' }, { topicId: cs[0], quote: 'arbeite', status: 'uncertain' }], strengthsVi: 'Tốt' };
let g = G.parseGrade('Đây:\n```json\n' + JSON.stringify(js, null, 2) + '\n```', { text, codes: cs, req });
assert.strictEqual(g.error, ''); assert.deepStrictEqual(g.uses.map(u => u.ok), [true, false]); assert.strictEqual(g.pend.length, 1);
assert.deepStrictEqual(g.req.map(x => x.ok), [false, true]); assert.strictEqual(g.problems.length, 3);
assert.ok(G.parseGrade('{"schema": "x", "occ', { text, codes: cs, req }).error);
assert.ok(G.parseGrade('không có gì', { text, codes: cs, req }).error);
assert.ok(G.parseGrade('{"occurrences": [{"topicId": "' + cs[0] + '", "quote": "Ich wohne", "status": "correct",},]}', { text, codes: cs, req }).uses.length === 1, 'dấu phẩy thừa');
const gp = G.promptGrade({ codes: cs, task: 'T', req }, text); assert.ok(gp.includes(text) && gp.includes('r2 = Ort') && gp.includes('tageswort-feedback-v3'));
assert.ok(G.promptGrade({ codes: cs, task: 'T', req, speak: true }, '').includes('Audio'));
assert.deepStrictEqual(G.parseCheck('{"answers":[{"nr":1,"status":"correct"},{"nr":2,"status":"uncertain"},{"nr":9,"status":"correct"}]}', 2).by, { 1: { st: 1, why: '' } });
assert.strictEqual(G.bodyWords('Sehr geehrte Frau Nguyen,\n\neins zwei drei\n\nMit freundlichen Grüßen\nAn'), 3);

// ---------- Đạt mục tiêu ----------
const at = (day, kind, o) => Object.assign({ id: Math.random() + '', day, kind, v: '3.0', source: 'app', seconds: 60, created_at: '2027-01-05T10:00:00', correct: 0, total: 0, score: 0 }, o);
const work = (day, n, ok, flag, o) => at(day, 'ueben', Object.assign({ total: n, correct: ok, score: G.pct(ok, n), tr: Array.from({ length: n }, (_, i) => ['q' + i, c0, i < ok ? 1 : 0, flag || 0]) }, o));
assert.ok(G.reached(work(1, G.day(1).total, G.day(1).total)));
assert.ok(!G.reached(work(1, G.day(1).total, G.day(1).total, G.HELP)), 'có hỗ trợ không phải bằng chứng');
assert.ok(!G.reached(work(1, G.day(1).total, G.day(1).total, G.SEEN)), 'câu cũ không phải bằng chứng');
assert.ok(G.reached(work(14, 40, 34)) && !G.reached(work(14, 40, 33)));
assert.ok(!G.reached(work(14, 40, 39, 0, { pend: 1 })), 'còn câu chờ thì chưa kết luận');
assert.ok(G.reached({ day: 2, kind: 'ueben', correct: 16, total: 20 }), 'bài trước bản 3.0 giữ kết quả cũ');
const uses = (cs2, bad) => cs2.map((c, i) => ['', c, i < bad ? 0 : 1, G.USE]), three = [c0, c0, 'x', 'x', 'y', 'y'];
assert.ok(G.reached(at(1, 'schreiben', { total: 6, correct: 6, rq: true, tr: uses(three, 0) })));
assert.ok(!G.reached(at(1, 'schreiben', { total: 6, correct: 6, rq: false, tr: uses(three, 0) })));
assert.ok(!G.reached(at(1, 'schreiben', { total: 6, correct: 6, rq: true, tr: uses([c0, c0, c0, 'x', 'x', 'x'], 0) })));

// ---------- Tiến độ: Đã học tách khỏi Đạt mục tiêu ----------
const T1 = G.day(1).total, low = [work(1, T1, 5), at(1, 'schreiben', { total: 4, correct: 1, tr: uses(three.slice(0, 4), 3) })], now = '2027-01-05T20:00:00';
let s = G.stats(low, [], now, {}); assert.strictEqual(s.days[1].state, 'going'); assert.strictEqual(s.next, 1);
s = G.stats(low, [], now, { 1: { confirmed_at: now, sections: {} } }); assert.strictEqual(s.days[1].state, 'learned'); assert.strictEqual(s.learned, 1); assert.strictEqual(s.target, 0); assert.strictEqual(s.next, 2);
s = G.stats([work(1, T1, 5)], [], now, { 1: { confirmed_at: now, sections: { write: { s: 'submitted' } } } }); assert.ok(s.days[1].learned, 'đã nộp, chưa chấm vẫn là đã học');
s = G.stats([work(1, T1, 5)], [], now, { 1: { confirmed_at: now, sections: { write: { s: 'skipped' } } } }); assert.ok(!s.days[1].learned, 'bỏ qua không phải đã nộp');
s = G.stats([{ id: 'o1', day: 2, kind: 'ueben', correct: 20, total: 20, score: 100, created_at: now }, { id: 'o2', day: 2, kind: 'schreiben', correct: 6, total: 6, score: 100, created_at: now }], [], now, {}); assert.ok(s.days[2].kept && s.days[2].learned, 'hoàn thành ở bản cũ được giữ');
s = G.stats([work(1, T1, 5), work(1, T1, 18, 0, { created_at: '2027-01-05T12:00:00' })], [{ day: '2027-01-05', lesson: 1, seconds: 120 }], now, {}); assert.strictEqual(s.days[1].first, G.pct(5, T1)); assert.strictEqual(s.days[1].best, G.pct(18, T1)); assert.strictEqual(s.seconds, 120); assert.strictEqual(s.streak, 1);

// ---------- Lịch ôn +1/+3/+7/+14 theo ngày địa phương ----------
const lo = (date, ok, o) => at(null, 'loi', Object.assign({ mode: 'review', total: 1, correct: ok, created_at: date, tr: [['z' + date, c0, ok, 0]] }, o));
const due = (list, n) => G.topics(list, n || '2027-01-05T23:59:00')[c0];
assert.strictEqual(due([lo('2027-01-05T23:50:00', 1)]).due, '2027-01-06');
assert.strictEqual(due([lo('2027-01-05T23:50:00', 1)], '2027-01-05T23:59:59').late, -1);
assert.strictEqual(due([lo('2027-01-05T23:50:00', 1)], '2027-01-06T00:00:01').late, 0);
let seq = [lo('2027-01-05T10:00:00', 1), lo('2027-01-06T10:00:00', 1)]; assert.strictEqual(due(seq).due, '2027-01-08');
seq.push(lo('2027-01-08T10:00:00', 1)); assert.strictEqual(due(seq).due, '2027-01-12');
seq.push(lo('2027-01-12T10:00:00', 1)); assert.strictEqual(due(seq).due, '2027-01-19');
assert.strictEqual(due(seq.concat(lo('2027-01-13T10:00:00', 1))).due, '2027-01-19', 'ôn sớm không nhảy mốc');
assert.strictEqual(due(seq.concat(lo('2027-01-13T10:00:00', 0))).due, '2027-01-14', 'sai thì ôn lại hôm sau');
assert.strictEqual(due([lo('2027-02-27T10:00:00', 1), lo('2027-02-28T10:00:00', 1)]).due, '2027-03-02', 'qua tháng');
assert.strictEqual(G.addDays('2027-03-27', 1), '2027-03-28'); assert.strictEqual(G.addDays('2027-03-28', 1), '2027-03-29'); // đổi giờ mùa hè
assert.strictEqual(G.due(G.topics(seq, '2027-01-19T08:00:00'))[0], c0);

// ---------- Trạng thái chủ điểm ----------
const set = (date, ok, n, o) => at(null, 'loi', Object.assign({ mode: 'topic', total: n, correct: ok, created_at: date, tr: Array.from({ length: n }, (_, i) => [date + i, c0, i < ok ? 1 : 0, 0]) }, o));
const use3 = at(null, 'loi', { mode: 'satz', total: 3, correct: 3, tr: uses([c0, c0, c0], 0) });
assert.strictEqual(due([]).state, 'none'); assert.strictEqual(due([set('2027-01-05T10:00:00', 4, 4)]).state, 'few');
assert.strictEqual(due([set('2027-01-05T10:00:00', 3, 5)]).state, 'weak'); assert.strictEqual(due([set('2027-01-05T10:00:00', 10, 10)]).state, 'up');
assert.strictEqual(due([set('2027-01-05T10:00:00', 9, 10), set('2027-01-11T10:00:00', 9, 10), use3]).state, 'up', '6 ngày chưa đủ');
assert.strictEqual(due([set('2027-01-05T10:00:00', 9, 10), set('2027-01-12T10:00:00', 9, 10)]).state, 'up', 'chưa dùng khi viết, nói');
assert.strictEqual(due([set('2027-01-05T10:00:00', 9, 10), set('2027-01-12T10:00:00', 9, 10), use3]).state, 'master');
assert.strictEqual(due([set('2027-01-05T10:00:00', 4, 4, { mode: 'check' })]).state, 'none', 'tự kiểm chỉ xếp lịch');
assert.strictEqual(G.focus(G.topics([set('2027-01-05T10:00:00', 1, 5)], now))[0], c0);

// ---------- Bài cũ, CSV ----------
const old = G.trace([{ t: 'M', q: G.builtin(1)[0].q, a: G.builtin(1)[0].a, u: 'x', ok: true }, { t: 'L', q: 'lạ ___', a: ['a'], u: '', ok: false }], {});
assert.strictEqual(old[0][2], 1); assert.strictEqual(old[1][3] & G.HELP, G.HELP);
const csv = G.csv(G.stats(low, [], now, {}), G.topics(low)); assert.ok(csv.startsWith('\uFEFF') && csv.includes('Đã học') && csv.split('\r\n').length > 90);
// ---------- Trình bày câu hỏi (ask) ----------
{
  const ASK = require('../js/grammar-ask.js'), POOL = require('../js/grammar-pool.js'), list = [];
  for (let n = 1; n <= 14; n++) list.push(...G.builtin(n), ...(n < 14 ? G.checks(n) : []));
  POOL.forEach((r, i) => { const x = G.item('P' + String(i + 1).padStart(3, '0')); if (x) list.push(x); });
  assert.ok(list.length >= 282 + 270, 'số câu ' + list.length);
  list.forEach(x => {
    const k = G.ask(x);
    assert.ok(ASK[x.id] || G.ask(x).vi, x.id + ': chưa có nghĩa');
    assert.ok(k.do.length > 8 && k.vi, x.id + ': thiếu lời dặn hoặc nghĩa');
    assert.ok((k.do.match(/\*\*/g) || []).length % 2 === 0, x.id + ': dấu ** lẻ');
    assert.ok(!/[()]|Bắt đầu|Dùng/.test(k.de), x.id + ': lời dặn còn dính trong câu Đức: ' + k.de);
    if (x.t === 'E') { assert.strictEqual(k.de, G.source(x)); assert.ok(k.hint, x.id + ': câu sửa lỗi phải có gợi ý'); assert.ok(!x.a.includes(k.de)); }
    if ((x.t === 'M' || x.t === 'L') && /_{2,}/.test(x.q)) assert.ok(/_{2,}/.test(k.de), x.id);
    if (x.t === 'U' || x.t === 'E') x.a.forEach(a => assert.ok(!(k.do + ' ' + k.hint).includes(a), x.id + ': lời dặn lộ đáp án'));
    // Chữ mở đầu gợi ý phải khớp với một đáp án.
    if (k.start) assert.ok(x.a.some(a => a.startsWith(k.start.replace(/\s*…$/, ''))), x.id + ': ' + k.start);
  });
  const ids = new Set(list.map(x => x.id)); Object.keys(ASK).forEach(id => assert.ok(ids.has(id) || /^P\d+$/.test(id), 'mã lạ ' + id));
  // Câu cũ trong lịch sử không có mã vẫn tìm ra lời dặn theo nội dung.
  const old = G.item('D01-Q15'); delete old.id; assert.strictEqual(G.ask(old).vi, G.ask(G.item('D01-Q15')).vi);
  // Câu do AI soạn: có nghĩa thì hiện, bộ cũ không có nghĩa vẫn dùng được.
  const one = (typ, q, sol, more) => G.parseExercise('###UEBUNG###\nTAG: 3\n###AUFGABE###\nTYP: ' + typ + '\nCODE: ' + cd + '\nFRAGE: ' + q + '\nLOESUNG: ' + sol + '\n' + (more || '') + 'ERKLAERUNG: vì sao\n###ENDE###', 3).items[0];
  let y = one('KORRIGIEREN', 'Sửa vị trí động từ: Heute ich arbeite.', 'Heute arbeite ich.', 'BEDEUTUNG: Hôm nay tôi làm việc.\n');
  assert.strictEqual(y.v, 'Hôm nay tôi làm việc.'); assert.strictEqual(y.e, 'vì sao');
  assert.deepStrictEqual([G.ask(y).de, G.ask(y).vi, G.ask(y).hint], ['Heute ich arbeite.', 'Hôm nay tôi làm việc.', 'Sửa vị trí động từ']);
  y = one('LUECKE', 'Ich ___ heute lange. (arbeiten)', 'arbeite'); assert.ok(!y.v && !G.ask(y).vi); assert.strictEqual(G.ask(y).de, 'Ich ___ heute lange.');
  assert.ok(G.promptExercise(null, { codes: [cd], count: 10, kind: 'E' }).includes('BEDEUTUNG:'));
}
console.log('grammar: ok');
// Tra cứu: gõ có dấu, không dấu, ä/ae/a đều ra
assert.ok(G.finds(G.findText('Quá khứ với haben'), 'qua khu') && G.finds(G.findText('Quá khứ'), 'quá khứ') && G.finds(G.findText('für'), 'fur') && G.finds(G.findText('für'), 'fuer') && !G.finds(G.findText('für'), 'gegen'));
console.log('grammar search ok');
