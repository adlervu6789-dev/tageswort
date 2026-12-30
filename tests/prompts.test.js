// Chạy: node tests/prompts.test.js
const assert = require('assert');
const P = require('../js/prompts.js');

// 1. Đúng khuôn
let r = P.parseWords(`###TAGESWORT###
WORTART: Nomen
WORT: der Antrag, -¨e
IPA: [ˈanˌtʁaːk]
BEDEUTUNG: đơn xin
PRAEP: Antrag auf + Akk
BEISPIEL: Ich stelle einen Antrag. | Tôi nộp đơn.
###ENDE###
###TAGESWORT###
WORTART: Verb
WORT: an|rufen
IPA: [ˈanˌʁuːfn̩]
BEDEUTUNG: gọi điện
PRAEP: -
BEISPIEL: Ich rufe dich morgen an. | Mai tôi gọi cho bạn.
###ENDE###`);
assert.strictEqual(r.length, 2);
assert.strictEqual(r[0].word, 'der Antrag, -¨e');
assert.strictEqual(r[0].example, 'Ich stelle einen Antrag.');
assert.strictEqual(r[0].example_vi, 'Tôi nộp đơn.');
assert.deepStrictEqual(r[0].problems, []);
assert.strictEqual(r[1].word, 'an|rufen');
assert.strictEqual(r[1].prep_kasus, '');
assert.deepStrictEqual(r[1].problems, []);

// 2. Gemini bọc markdown, chữ thừa, in đậm, khối cuối thiếu ###ENDE###
r = P.parseWords("Hier sind deine Wörter:\n```\n### TAGESWORT ###\n**WORTART:** Nomen\n**WORT:** die Miete, -n\nIPA: [ˈmiːtə]\n**BEDEUTUNG:** tiền thuê nhà\nPRAEP: -\nBEISPIEL: Die Miete ist zu hoch.\n| Tiền thuê nhà quá cao.\n```\nViel Erfolg!");
assert.strictEqual(r.length, 1);
assert.strictEqual(r[0].word, 'die Miete, -n');
assert.strictEqual(r[0].example, 'Die Miete ist zu hoch.');
assert.strictEqual(r[0].example_vi, 'Tiền thuê nhà quá cao.');

// 3. Báo thiếu
r = P.parseWords('###TAGESWORT###\nWORTART: Nomen\nWORT: Antrag\nBEDEUTUNG:\n###ENDE###');
assert.ok(r[0].problems.includes('Thiếu nghĩa (BEDEUTUNG)'));
assert.ok(r[0].problems.includes('Danh từ thiếu mạo từ der/die/das'));

// 4. Khoá so trùng
assert.strictEqual(P.wordKey('der Antrag, -¨e'), 'antrag');
assert.strictEqual(P.wordKey('sich bewerben'), 'bewerben');
assert.strictEqual(P.wordKey('an|rufen'), 'anrufen');

// 5. Prompt có điền từ
assert.ok(P.prompt1(['Antrag', 'Miete']).includes('WÖRTER:\nAntrag\nMiete'));

console.log('OK: tất cả kiểm thử bộ tách đều đạt');

// 6. Prompt 2 + bộ tách kết quả chấm
assert.ok(P.prompt2('der Antrag, -¨e', 'Ich habe ein Antrag gestellt.').includes('MEIN SATZ: Ich habe ein Antrag gestellt.'));
let k = P.parseResult("```\n###KETQUA###\nWORT: der Antrag, -¨e\nMEIN SATZ: Ich habe ein Antrag für ein Visum gestellt.\n**ERGEBNIS:** FALSCH\nKORREKTUR: Ich habe einen Antrag auf ein Visum gestellt.\nFEHLER: KAS, PRAEP\nERKLAERUNG: KAS: ein → einen, vì Antrag giống đực (Akk). PRAEP: für → auf.\n###ENDE###\n```");
assert.strictEqual(k.result, 'sai');
assert.deepStrictEqual(k.error_codes, ['KAS', 'PRAEP']);
assert.strictEqual(k.corrected, 'Ich habe einen Antrag auf ein Visum gestellt.');
assert.deepStrictEqual(k.problems, []);
k = P.parseResult('###KETQUA###\nERGEBNIS: RICHTIG\nKORREKTUR: Ich rufe dich an.\nFEHLER: KEINE\nERKLAERUNG: -\n###ENDE###');
assert.strictEqual(k.result, 'dung');
assert.deepStrictEqual(k.error_codes, []);
assert.strictEqual(k.explanation, '');
k = P.parseResult('###KETQUA###\nERGEBNIS: FALSCH\nFEHLER: GRAMMATIK\n###ENDE###');
assert.ok(k.problems.length === 2);
assert.strictEqual(P.parseResult('không có khối'), null);
console.log('OK: kiểm thử Prompt 2 đạt');

// 7. Thêm từ chưa có từ ô tìm kiếm vào danh sách chuẩn bị
let a = P.addToList('Antrag\nanrufen\n', 'sich bewerben');
assert.strictEqual(a.added, true);
assert.strictEqual(a.text, 'Antrag\nanrufen\nsich bewerben');
assert.strictEqual(a.count, 3);
a = P.addToList(a.text, 'der Antrag');           // trùng (bỏ mạo từ)
assert.strictEqual(a.added, false);
assert.strictEqual(a.count, 3);
a = P.addToList('', '  Wohnung  ');
assert.strictEqual(a.text, 'Wohnung');
assert.strictEqual(P.addToList('x', '   ').added, false);
assert.ok(P.looksGerman('Kündigung'));
assert.ok(P.looksGerman('sich bewerben'));
assert.ok(P.looksGerman('an|rufen'));
assert.ok(!P.looksGerman('nhà ở'));
assert.ok(!P.looksGerman('a'));
assert.ok(!P.looksGerman('Haus123'));
console.log('OK: kiểm thử thêm từ vào danh sách đạt');

// Nhiều công cụ AI: cả câu trả lời trong 1 khung code, ô dính trên 1 dòng, dấu # bị escape.
{
  const one = "```text\n###TAGESWORT### WORTART: Adverb WORT: unterwegs IPA: [ʊntɐˈveːks] BEDEUTUNG: đang trên đường PRAEP: - BEISPIEL: Ich bin schon unterwegs. | Tôi đang trên đường rồi. ###ENDE###\n\\#\\#\\#TAGESWORT\\#\\#\\#\n**WORTART:** Verb\n**WORT:** an|rufen\nIPA: [ˈanˌʁuːfn̩]\nBEDEUTUNG: gọi điện\nPRAEP: -\nBEISPIEL: Ruf mich morgen an. | Mai gọi cho tôi nhé.\n###ENDE###\n```";
  const ws = P.parseWords(one);
  assert.strictEqual(ws.length, 2);
  assert.strictEqual(ws[0].word, 'unterwegs');
  assert.strictEqual(ws[0].example, 'Ich bin schon unterwegs.');
  assert.strictEqual(ws[0].example_vi, 'Tôi đang trên đường rồi.');
  assert.strictEqual(ws[1].word, 'an|rufen');
  assert.strictEqual(ws[1].word_type, 'Verb');
  assert.deepStrictEqual(ws[1].problems, []);
  const r = P.parseResult('```text\n###KETQUA### WORT: unterwegs MEIN SATZ: Ich bin unterwegs. ERGEBNIS: RICHTIG KORREKTUR: Ich bin unterwegs. FEHLER: KEINE ERKLAERUNG: - ###ENDE###\n```');
  assert.strictEqual(r.result, 'dung');
  assert.strictEqual(r.sentence, 'Ich bin unterwegs.');
  assert.ok(P.prompt1(['unterwegs']).includes('Codeblock'));
  assert.ok(P.prompt2('x', 'y').includes('Codeblock'));
}
console.log('multi-AI format ok');

// ChatGPT: ERKLAERUNG để trống rồi xuống dòng "ART: …", "WAHL: …" → vẫn là phần giải thích.
{
  const r = P.parseResult('###KETQUA###\nWORT: fast\nMEIN SATZ: Ich habe fast B1 Prüfung bestanden.\nERGEBNIS: FALSCH\nKORREKTUR: Ich habe fast die B1-Prüfung bestanden.\nFEHLER: ART, WAHL\nERKLAERUNG:\nART: Thiếu mạo từ „die“ trước „B1-Prüfung“, vì đây là danh từ giống cái.\nWAHL: „fast die Prüfung bestanden“ có nghĩa là gần như đã đỗ kỳ thi, nhưng thực tế chưa đỗ.\n###ENDE###');
  assert.strictEqual(r.result, 'sai');
  assert.deepStrictEqual(r.error_codes, ['ART', 'WAHL']);
  assert.ok(r.explanation.startsWith('ART: Thiếu mạo từ'));
  assert.ok(r.explanation.includes('WAHL: „fast die Prüfung'));
  assert.deepStrictEqual(r.problems, []);
}
console.log('chatgpt explanation lines ok');

// Lọc trùng tự động
assert.ok(P.sameWord('Tisch', 'der Tisch, -e'));
assert.ok(!P.sameWord('der See', 'die See'));
assert.ok(P.sameWord('sich freuen', 'freuen'));
assert.ok(!P.sameWord('essen', 'das Essen'));
assert.ok(P.sameWord('die Zukunft (Sg.)', 'die Zukunft'));
assert.ok(P.sameWord('an|rufen', 'anrufen'));
assert.ok(!P.sameWord('Haus', 'Haushalt'));
let d = P.dedupe(['der Tisch', 'Stuhl', 'Tisch', 'die See', 'der See', 'laufen', 'essen'], ['das Laufen', 'laufen', 'das Essen']);
assert.deepStrictEqual(d.keep, ['der Tisch', 'Stuhl', 'die See', 'der See', 'essen']);
assert.deepStrictEqual(d.dropped.map(x => x.reason), ['list', 'old']);
console.log('dedupe OK');

// HILFE: từ gợi ý cho câu VORSCHLAG
{
  const r2 = P.parseWords('###TAGESWORT###\nWORTART: Adjektiv\nWORT: spannend\nIPA: [ˈʃpanənt]\nBEDEUTUNG: hấp dẫn\nPRAEP: -\nBEISPIEL: Der Film ist spannend. | Bộ phim hấp dẫn.\nVORSCHLAG: Cuốn sách này kể một câu chuyện rất hấp dẫn.\nHILFE: cuốn sách = das Buch, -¨er ; kể = erzählen → erzählt (es, Präsens) ; câu chuyện = die Geschichte, -n\n###ENDE###');
  const w = r2[0];
  if (w.hint.indexOf('erzählt') < 0) throw new Error('hint not parsed');
  const packed = P.packSuggest(w.suggest_vi, w.hint);
  const u = P.unpackSuggest(packed);
  if (u.sentence !== 'Cuốn sách này kể một câu chuyện rất hấp dẫn.') throw new Error('sentence ' + u.sentence);
  if (u.hints.length !== 3 || u.hints[1] !== 'kể = erzählen → erzählt (es, Präsens)') throw new Error('hints ' + JSON.stringify(u.hints));
  if (P.packSuggest('Câu', 'x'.repeat(500)) !== 'Câu') throw new Error('length cap');
  if (P.unpackSuggest('Chỉ câu cũ').hints.length !== 0) throw new Error('old rows');
  if (P.prompt1(['spannend']).indexOf('HILFE:') < 0) throw new Error('prompt HILFE');
  console.log('hint ok');
}
// Kết quả chấm của từ hoặc câu khác không được nhận
{
  const block = (w, s) => '###KETQUA###\nWORT: ' + w + '\nMEIN SATZ: ' + s + '\nERGEBNIS: RICHTIG\nKORREKTUR: ' + s + '\nFEHLER: KEINE\nERKLAERUNG: Tốt.\n###ENDE###';
  const P = require('../js/prompts.js');
  const want = { word: 'die Angst, ¨-e', sentence: 'Ich habe Angst.' };
  const bad = P.parseResult(block('der Hund', 'Der Hund schläft.'), want);
  if (bad.result || !bad.mismatch) throw new Error('nhận nhầm câu khác: ' + JSON.stringify(bad));
  const good = P.parseResult(block('Angst', 'ich habe  Angst'), want);
  if (!good.result || good.mismatch) throw new Error('từ chối nhầm câu đúng: ' + JSON.stringify(good));
  console.log('mismatch ok');
}
