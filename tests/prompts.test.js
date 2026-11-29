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
