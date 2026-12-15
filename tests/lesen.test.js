// Chạy: node tests/lesen.test.js
const assert = require('assert');
const L = require('../js/lesen-core.js');

// 1. Danh mục: đủ 3 tổ chức × 4 trình độ, mỗi phần có dạng câu hợp lệ.
['goethe', 'osd', 'telc'].forEach(function (o) {
  L.LEVELS.forEach(function (lv) {
    const x = L.level(o, lv);
    assert.ok(x && x.teile.length, o + ' ' + lv);
    x.teile.forEach(function (t) { assert.ok(L.TYPES[t.typ], o + lv + t.k); assert.ok(t.n > 0 && t.min > 0); });
  });
});
assert.strictEqual(L.level('osd', 'B1').teile, L.level('goethe', 'B1').teile); // đề chung
assert.ok(/ÖSD Zertifikat B1/.test(L.promptExam('osd', 'B1', 'T3', '')));
assert.ok(/Österreich/.test(L.promptExam('osd', 'B1', 'T3', '')));
assert.ok(/telc Deutsch B2/.test(L.promptExam('telc', 'B2', 'SB2', 'Arbeit')));
assert.ok(/Thema: Arbeit/.test(L.promptExam('telc', 'B2', 'SB2', 'Arbeit')));
const all = L.promptExam('goethe', 'B1', 'ALL', '');
assert.ok(/Teil 1/.test(all) && /Teil 5/.test(all) && /eigenem ###TEIL###/.test(all));
assert.ok(!/```/.test(all), 'prompt không được có ``` (Gemini từ chối)');
assert.ok(/Wort für Wort/.test(L.promptFree('A2', 'Ich wohne in Berlin.', '', 'vua')));
assert.ok(/ca\. 500 Wörter/.test(L.promptFree('B1', '', 'Arzt', 'dai')));

// 2. Tách 1 phần Đúng/Sai + a/b/c, có khung code, **đậm**, a) b) c)
let r = L.parse('Hier ist die Übung:\n```\n###LESEN###\nTITEL: **Der mobile Supermarkt**\nPRUEFUNG: Goethe\nNIVEAU: B1\n###TEIL###\nNAME: Teil 1\nAUFGABE: Lesen Sie den Text.\n###TEXT###\nID: 1\nTITEL: Eifel\nINHALT:\nSeit März fährt ein kleiner Lastwagen durch die Dörfer. Zweimal pro Woche hält er auf dem Marktplatz.\n\nViele ältere Menschen sind erleichtert.\n###FRAGE###\nNR: 1\nTYP: RF\nFRAGE: Der Wagen kommt jeden Tag.\nLOESUNG: Falsch\nBELEG: „Zweimal pro Woche hält er auf dem Marktplatz."\nERKLAERUNG: 2 lần mỗi tuần.\n###FRAGE###\nNR: 2\nTYP: MC\nFRAGE: Wer ist erleichtert?\na) Kinder\nb) ältere Menschen\nc) Touristen\nLOESUNG: b\nBELEG: Viele ältere Menschen sind erleichtert\nERKLAERUNG: Người lớn tuổi.\n###FRAGE###\nNR: 3\nTYP: RF\nFRAGE: Der Wagen ist rot.\nLOESUNG: R\nBELEG: Der Wagen ist knallrot und groß.\nERKLAERUNG: bịa\n###ENDE###\n```');
assert.strictEqual(r.title, 'Der mobile Supermarkt');
assert.strictEqual(r.sections.length, 1);
const s = r.sections[0];
assert.strictEqual(s.name, 'Teil 1');
assert.strictEqual(s.texts.length, 1);
assert.ok(/\n\nViele/.test(s.texts[0].body), 'giữ đoạn văn');
assert.strictEqual(s.questions[0].answer, 'F');
assert.strictEqual(s.questions[0].verified, true);
assert.strictEqual(s.questions[1].options.length, 3);
assert.strictEqual(s.questions[1].answer, 'B');
assert.strictEqual(s.questions[1].verified, true);
assert.strictEqual(s.questions[2].verified, false, 'câu bằng chứng bịa thì không được tính');
assert.deepStrictEqual(r.problems, []);
let sc = L.score(r, { 1: 'F', 2: 'A', 3: 'R' });
assert.strictEqual(sc.total, 2); assert.strictEqual(sc.right, 1); assert.strictEqual(sc.skipped, 1); assert.strictEqual(sc.pct, 50);

// 3. Ghép nối với quảng cáo + X, và ghép với OPTIONEN (tiêu đề)
r = L.parse('###LESEN###\nTITEL: Anzeigen\n###TEXT###\nID: a\nTITEL: Sprachkurs\nINHALT:\nDeutschkurse am Abend, 18 Uhr.\n###TEXT###\nID: b\nINHALT:\nFahrradverleih am Bahnhof, ab 8 Euro.\n###FRAGE###\nNR: 1\nTYP: ZU\nFRAGE: Sie möchten abends Deutsch lernen.\nLOESUNG: a\nBELEG: Deutschkurse am Abend\nERKLAERUNG: x\n###FRAGE###\nNR: 2\nTYP: ZU\nFRAGE: Sie suchen eine Wohnung.\nLOESUNG: X (keine Anzeige)\nBELEG: -\nERKLAERUNG: không có\n###ENDE###');
assert.strictEqual(r.sections[0].questions[0].options.length, 2);
assert.strictEqual(r.sections[0].questions[0].options[0].text, 'Sprachkurs');
assert.strictEqual(r.sections[0].questions[1].answer, 'x');
assert.ok(L.hasNone(r.sections[0]));
assert.strictEqual(r.sections[0].questions[1].verified, true); // "không có" thì không cần bằng chứng
r = L.parse('###TEIL###\nNAME: Aufgabe 1\n###TEXT###\nID: 1\nINHALT:\nDie Stadt baut neue Radwege.\n###OPTIONEN###\nA: Mehr Platz für Räder\nB) Neues Kino\nC. Teurere Tickets\n###FRAGE###\nNR: 1\nTYP: ZU\nFRAGE: Text 1\nLOESUNG: A\nBELEG: Die Stadt baut neue Radwege.\n###ENDE###');
assert.strictEqual(r.sections[0].options.length, 3);
assert.strictEqual(r.sections[0].questions[0].answer, 'a');
assert.ok(L.isRight(r.sections[0].questions[0], 'a'));

// 4. Điền từ tự gõ: nhiều đáp án, không phân biệt hoa thường, ß = ss
r = L.parse('###TEXT###\nID: 1\nINHALT:\nWir freuen uns (1) Ihren Besuch.\n###FRAGE###\nNR: 1\nTYP: LW\nFRAGE: Lücke 1\nLOESUNG: auf / über\nBELEG: -\n###ENDE###');
const q = r.sections[0].questions[0];
assert.strictEqual(q.verified, true);
assert.ok(L.isRight(q, 'Auf')); assert.ok(L.isRight(q, ' über ')); assert.ok(!L.isRight(q, 'für'));
r = L.parse('###TEXT###\nID: 1\nINHALT:\nx\n###FRAGE###\nNR: 1\nTYP: LW\nFRAGE: Lücke 1\nLOESUNG: groß\n###ENDE###');
assert.ok(L.isRight(r.sections[0].questions[0], 'gross'));

// 5. Nhiều phần (cả bài) + Wortschatz
r = L.parse('###LESEN###\nTITEL: Test\n###TEIL###\nNAME: Teil 1\n###TEXT###\nID: 1\nINHALT:\nAnna wohnt in Wien.\n###FRAGE###\nNR: 1\nTYP: RF\nFRAGE: Anna wohnt in Graz.\nLOESUNG: F\nBELEG: Anna wohnt in Wien.\n###TEIL###\nNAME: Teil 2\n###TEXT###\nID: 1\nINHALT:\nDas Kino ist neu.\n###FRAGE###\nNR: 2\nTYP: JN\nFRAGE: Ist das Kino neu?\nLOESUNG: Ja\nBELEG: Das Kino ist neu.\n###WORTSCHATZ###\nder Lastwagen, - | xe tải\n2. erleichtert | nhẹ nhõm\n###ENDE###');
assert.strictEqual(r.sections.length, 2);
assert.strictEqual(r.sections[1].questions[0].answer, 'J');
assert.strictEqual(r.words.length, 2);
assert.strictEqual(r.words[1].word, 'erleichtert');

// 6. Lỗi: không có khối nào / thiếu đáp án
assert.ok(L.parse('xin chào').problems.length);
r = L.parse('###TEXT###\nID: 1\nINHALT:\nHallo.\n###FRAGE###\nNR: 1\nTYP: MC\nFRAGE: ?\nA: x\nB: y\nLOESUNG: D\n###ENDE###');
assert.ok(/không có trong A\/B\/C/.test(r.problems[0]));

console.log('lesen.test.js: OK');
