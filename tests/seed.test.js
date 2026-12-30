// node tests/seed.test.js — Kho Tageswort: đọc file 15 cột, đổi thành hạt giống, tìm trong kho.
const assert = require('assert');
const C = require('../js/seed-core.js'), P = require('../js/prompts.js'), S = require('../js/srs.js');
const row = o => C.COLS.map(c => Object.assign({ tu: 'Termin', loai_tu: 'Nomen', mao_tu: 'der', so_nhieu: 'die Termine', trinh_do: 'A1', nghia_vi: 'cuộc hẹn', nghia_khac: 'lịch hẹn; buổi hẹn', vi_du_de: 'Ich habe einen Termin.', vi_du_vi: 'Tôi có hẹn.', chu_de: 'Sức khỏe' }, o)[c]);
const read = (...rows) => C.read([{ name: 'A1', rows: [C.COLS].concat(rows) }]);
const verb = o => row(Object.assign({ loai_tu: 'Verb', mao_tu: '', so_nhieu: '' }, o));

let r = read(row({}), row({ tu: 'See', so_nhieu: 'die Seen', nghia_vi: 'hồ' }), row({ tu: 'See', mao_tu: 'die', so_nhieu: '-', nghia_vi: 'biển' }), row({ tu: 'Eltern', mao_tu: '', so_nhieu: 'die Eltern' }), verb({ tu: 'warten' }), C.COLS.map(() => ''));
assert.strictEqual(r.words.length, 5); assert.deepStrictEqual(r.bad, []); assert.deepStrictEqual(r.words[0].meanings, ['lịch hẹn', 'buổi hẹn']);

// Dòng có lỗi không được nạp và nói rõ lý do.
[[{ tu: '' }, 'thiếu từ'], [{ nghia_vi: ' ' }, 'thiếu nghĩa'], [{ vi_du_vi: '' }, 'câu ví dụ'], [{ trinh_do: 'A7' }, 'trình độ lạ'], [{ loai_tu: 'Danh từ' }, 'loại từ lạ'], [{ mao_tu: '' }, 'mạo từ'], [{ mao_tu: 'der/der' }, 'mạo từ'],
  [{ tu: 'der Termin' }, 'kèm mạo từ'], [{ ghi_chu: 'KIỂM TRA: số nhiều' }, 'KIỂM TRA'], [{ tu: 'Haupt-' }, 'thành tố'], [{ nghia_vi: 'x'.repeat(301) }, 'quá dài']].forEach(([o, why]) => {
  const x = read(row(o)); assert.strictEqual(x.words.length, 0, why); assert(x.bad[0].why.includes(why), x.bad[0].why); assert.strictEqual(x.bad[0].at, 'A1, dòng 2');
});
r = read(row({}), row({})); assert.strictEqual(r.words.length, 1); assert(r.bad[0].why.includes('trùng với A1, dòng 2'));
assert(C.read([{ name: 'X', rows: [['tu'], ['Haus']] }]).bad[0].why.includes('thiếu cột'));
assert.strictEqual(read(row({ ghi_chu: 'Ở Áo là bài kiểm tra viết.' })).words.length, 1);
assert.strictEqual(C.read([{ name: 'kho', rows: [C.COLS, row({})] }, { name: 'Báo cáo', rows: [['', 'Số từ']] }, { name: 'trống', rows: [] }]).bad.length, 0); // trang phụ thì bỏ qua
assert(C.read([{ name: 'Báo cáo', rows: [['x']] }]).bad[0].why.includes('cột tu'));

// Dạng từ giống thẻ từ app vẫn dùng.
const show = o => C.show(read(row(o)).words[0]);
assert.strictEqual(show({}), 'der Termin, -e');
assert.strictEqual(show({ tu: 'Arzt', so_nhieu: 'die Ärzte' }), 'der Arzt, -¨e');
assert.strictEqual(show({ tu: 'Mutter', mao_tu: 'die', so_nhieu: 'die Mütter' }), 'die Mutter, -¨');
assert.strictEqual(show({ tu: 'Tür', mao_tu: 'die', so_nhieu: 'die Türen' }), 'die Tür, -en');
assert.strictEqual(show({ tu: 'Kühlschrank', so_nhieu: 'die Kühlschränke' }), 'der Kühlschrank, -¨e');
assert.strictEqual(show({ tu: 'Pommes frites', mao_tu: '', so_nhieu: 'die Pommes frites' }), 'die Pommes frites, (Pl.)');
assert(S.checkTyped('entweder oder', 'entweder … oder').ok);
assert.strictEqual(show({ tu: 'Lehrer', so_nhieu: 'die Lehrer' }), 'der Lehrer, -');
assert.strictEqual(show({ tu: 'Datum', mao_tu: 'das', so_nhieu: 'die Daten' }), 'das Datum, Daten');
assert.strictEqual(show({ tu: 'Milch', mao_tu: 'die', so_nhieu: '-' }), 'die Milch');
assert.strictEqual(show({ tu: 'Eltern', mao_tu: '', so_nhieu: 'die Eltern' }), 'die Eltern, (Pl.)');
const v = (tu, f) => C.show(read(verb({ tu, dang_dong_tu: f })).words[0]);
assert.strictEqual(v('anrufen', 'ruft an, rief an, hat angerufen'), 'an|rufen');
assert.strictEqual(v('sich anmelden', 'meldet sich an, meldete sich an, hat sich angemeldet'), 'sich an|melden');
assert.strictEqual(v('sich freuen', 'freut sich, freute sich, hat sich gefreut'), 'sich freuen');
assert.strictEqual(v('warten', 'wartet, wartete, hat gewartet'), 'warten');

// Hàng ghi vào túi hạt giống: hợp với bộ kiểm và các câu hỏi ôn của app, không tự đặt trạng thái.
const seed = read(row({ ipa: 'tɛʁˈmiːn' })).words[0], w = C.toRow(seed);
assert.deepStrictEqual(P.checkWord(w), []); assert.strictEqual(w.ipa, '[tɛʁˈmiːn]'); assert(!('status' in w)); assert(P.sameWord(w.word, 'der Termin, -e'));
assert(S.checkTyped('der Termin', w.word).ok);
const eltern = C.toRow(read(row({ tu: 'Eltern', mao_tu: '', so_nhieu: 'die Eltern' })).words[0]); assert.deepStrictEqual(P.checkWord(eltern), []); assert(S.checkTyped('die Eltern', eltern.word).ok);

const list = [Object.assign({ has: '' }, seed), { word: 'Käse', meaning: 'phô mai', meanings: ['pho mát'], topic: 'Ăn uống', has: 'bag' }], f = o => C.filter(list, o).map(x => x.word);
assert.deepStrictEqual(f({ q: 'cuoc hen' }), ['Termin']); assert.deepStrictEqual(f({ q: 'der term' }), ['Termin']); assert.deepStrictEqual(f({ q: 'kase' }), ['Käse']);
assert.deepStrictEqual(f({ topic: 'Ăn uống' }), ['Käse']); assert.deepStrictEqual(f({ fresh: true }), ['Termin']); assert.strictEqual(f({}).length, 2);
// So từ của người học với kho: khớp, khác mạo từ, số nhiều, nghĩa, chưa có.
const V = (word, meaning, word_type) => C.verdict({ word, meaning, word_type }, [seed]);
assert.strictEqual(V('der Termin, -e', 'một cuộc hẹn').state, 'ok'); assert.strictEqual(V('das Quatsch', 'x').state, 'none'); assert.strictEqual(V('terminieren', 'x').state, 'none');
assert(/Mạo từ/.test(V('die Termin', 'cuộc hẹn').why[0])); assert(/Số nhiều/.test(V('der Termin, -en', 'cuộc hẹn').why[0])); assert(/Nghĩa/.test(V('der Termin', 'con mèo').why[0]));
assert.deepStrictEqual(C.spellings('sich an|melden'), ['anmelden', 'Anmelden', 'sich anmelden']);
assert.strictEqual(C.verdict(C.toRow(seed), [seed]).state, 'ok');
console.log('seed: OK');
