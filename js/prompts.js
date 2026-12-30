// Prompt cố định + bộ tách kết quả AI. Không phụ thuộc trình duyệt để kiểm thử được bằng Node.
(function (root) {
  'use strict';

  var LV = typeof module !== 'undefined' && module.exports ? require('./level-core.js') : root.TWLevelCore;
  var ERROR_CODES = ['ART', 'KAS', 'PRAEP', 'POS', 'KONJ', 'TRENN', 'WAHL', 'RECHT', 'ANDERE'];
  var WORD_TYPES = ['Nomen', 'Verb', 'Adjektiv', 'Adverb', 'Präposition', 'Konjunktion', 'Andere'];

  // lv: trình độ người dùng chọn ngay trên nút Copy (A1–C2)
  function prompt1(words, lv) {
    lv = LV.ok(lv); var L = LV.of(lv);
    var list = (words && words.length) ? words.join('\n') : '[12 từ mới, mỗi từ một dòng]';
    return [
      'Du bist mein Deutschlehrer (mein Niveau: ' + lv + ') und Muttersprachler.',
      'Aufgabe (reine Textaufgabe): Erstelle Vokabelkarten für die Wörter unten.',
      'Antworte nur mit den Blöcken im Format unten, als EIN Markdown-Codeblock, damit ich sie kopieren kann. Keine Einleitung, kein Fettdruck, jedes Feld in einer eigenen Zeile.',
      ''
    ].concat(LV.lines(lv), [
      '- Nur die Wörter aus meiner Liste dürfen schwerer sein als ' + lv + '.',
      '',
      'WÖRTER:',
      list,
      '',
      'Schreibe für JEDES Wort einen eigenen Block.',
      '',
      'Regeln:',
      '0. VORLAGE: der Eintrag aus meiner Liste, Zeichen für Zeichen kopiert. Ein Eintrag darf auch vietnamesisch oder englisch sein: Dann ist WORT das deutsche Wort, das man im Alltag am häufigsten dafür benutzt, und BEDEUTUNG passt zu meinem Eintrag. Ist ein Eintrag schon ein deutsches Wort, nimm genau dieses Wort.',
      '1. WORTART: Nomen, Verb, Adjektiv, Adverb, Präposition, Konjunktion oder Andere.',
      '2. WORT: korrekte Schreibweise. Nomen mit Artikel und Plural (z.B. der Antrag, -¨e). Verben: Infinitiv; trennbar mit | (an|rufen); reflexiv mit sich.',
      '3. IPA: Aussprache in IPA, in eckigen Klammern.',
      '4. BEDEUTUNG: genau EINE Kernbedeutung auf Vietnamesisch, die häufigste auf Niveau ' + lv + '.',
      '5. PRAEP: obligatorische Präposition + Kasus (Akk/Dat/Gen) oder "-" wenn keine.',
      '6. BEISPIEL: ein Satz (höchstens ' + L.max + ' Wörter) | vietnamesische Übersetzung. Der Satz muss so klingen, wie Muttersprachler im Alltag wirklich sprechen: idiomatisch, keine doppelte Bedeutung (z.B. NICHT "auf dem Weg unterwegs"), nur Grammatik auf Niveau ' + lv + ' (siehe oben), das Wort in der angegebenen BEDEUTUNG.',
      '7. VORSCHLAG: ein ANDERER Satz auf VIETNAMESISCH (nicht die Übersetzung von BEISPIEL), den ich selbst ins Deutsche übersetzen soll. Eine typische, echte Alltagssituation, in der man genau dieses Wort oft benutzt (Wohnung, Arbeit, Einkaufen, Behörde, Arzt, Freunde, Familie …). ' + L.vi + ' Wörter, natürliches Vietnamesisch. Die deutsche Übersetzung muss das Wort in der angegebenen BEDEUTUNG enthalten und darf nur Wortschatz und Grammatik bis Niveau ' + lv + ' brauchen. Schreibe NUR den vietnamesischen Satz, KEINE deutsche Übersetzung.',
      '8. HILFE: Wortschatz-Hilfe, damit ich VORSCHLAG selbst übersetzen kann. Nimm die 2 bis 5 wichtigsten Wörter aus VORSCHLAG (NICHT das gelernte WORT selbst) und schreibe für jedes: vietnamesisches Wort = deutsches Wort. Nomen mit Artikel und Plural (cuốn sách = das Buch, -¨er). Bei Verben: Infinitiv → die Form, die genau in diesem Satz gebraucht wird, mit Person und Zeit in Klammern (kể = erzählen → erzählt (es, Präsens)); trennbare Verben mit | im Infinitiv. Adjektive in der Grundform. Alles in EINER Zeile, Einträge mit " ; " trennen. Nicht den ganzen deutschen Satz verraten.',
      '',
      'SELBSTKONTROLLE (still, nicht ausgeben): Prüfe vor der Antwort jedes Feld noch einmal: Schreibweise, Artikel, Plural, IPA, Präposition + Kasus, Grammatik und Natürlichkeit des Beispielsatzes, Übersetzung, und ob VORSCHLAG vietnamesisch ist und sich auf Niveau ' + lv + ' mit dem Wort übersetzen lässt, und ob die Verbformen in HILFE genau zum Satz passen. Korrigiere jeden Fehler, bevor du antwortest.',
      '',
      '###TAGESWORT###',
      'VORLAGE:',
      'WORTART:',
      'WORT:',
      'IPA:',
      'BEDEUTUNG:',
      'PRAEP:',
      'BEISPIEL:',
      'VORSCHLAG:',
      'HILFE:',
      '###ENDE###'
    ]).join('\n');
  }

  // Bỏ ký tự markdown hay gặp từ Gemini/ChatGPT: **đậm**, `code`, gạch đầu dòng.
  function cleanLine(line) {
    return line.replace(/\r/g, '')
      .replace(/^\s*[-*•>]\s+/, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim();
  }

  // Từ gõ trong ô tìm kiếm có trông như một từ tiếng Đức không (để hiện nút "thêm vào danh sách").
  // Chặn chữ có dấu tiếng Việt (ă, ơ, ê, ạ…) vì đó là tìm theo nghĩa.
  function looksGerman(q) {
    q = String(q || '').trim();
    return q.length >= 2 && q.length <= 60 && /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß|\s\-]*$/.test(q);
  }
  // Thêm 1 từ vào cuối danh sách (mỗi từ 1 dòng), không thêm nếu đã có (so theo wordKey).
  function addToList(text, word) {
    word = String(word || '').trim().replace(/\s+/g, ' ');
    var lines = String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var key = wordKey(word);
    if (!key) return { text: lines.join('\n'), added: false, count: lines.length };
    if (lines.some(function (l) { return wordKey(l) === key; })) return { text: lines.join('\n'), added: false, count: lines.length };
    lines.push(word);
    return { text: lines.join('\n'), added: true, count: lines.length };
  }

  function normKey(k) {
    return k.toUpperCase()
      .replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE')
      .replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
  }

  var FIELDS = {
    TAGESWORT: ['VORLAGE', 'WORTART', 'WORT', 'IPA', 'BEDEUTUNG', 'PRAEP', 'BEISPIEL', 'VORSCHLAG', 'HILFE'],
    KETQUA: ['WORT', 'MEIN SATZ', 'ERGEBNIS', 'KORREKTUR', 'FEHLER', 'ERKLAERUNG']
  };

  // Tách các khối giữa ###MARKER### và ###ENDE###, trả về danh sách {KEY: value}.
  function parseBlocks(text, marker) {
    // Mỗi công cụ AI hiển thị/copy khác nhau (ChatGPT, Gemini, Claude, Copilot…): có khi dính nhiều ô trên 1 dòng,
    // có khi thêm **đậm** hoặc \#. Chuẩn hoá trước: tách dấu mốc và tên ô ra dòng riêng.
    text = String(text || '').replace(/\r/g, '').replace(/\\#/g, '#').replace(/\*\*/g, '').replace(/\u00a0/g, ' ')
      .replace(/(#{2,}\s*(?:TAGESWORT|KETQUA|ENDE)\s*#{2,})/gi, '\n$1\n')
      .replace(/[ \t]+(?=(?:VORLAGE|WORTART|WORT|IPA|BEDEUTUNG|PRAEP|BEISPIEL|VORSCHLAG|HILFE|MEIN SATZ|ERGEBNIS|KORREKTUR|FEHLER|ERKLAERUNG):)/g, '\n');
    // Dòng ``` (khung code của AI) được coi như kết thúc khối đang mở.
    var lines = text.split('\n').map(function (l) {
      return /^\s*```/.test(l) ? '###ENDE###' : cleanLine(l);
    });
    var blocks = [];
    var cur = null, lastKey = null;
    var startRe = new RegExp('^#{2,}\\s*' + marker + '\\s*#{2,}$', 'i');
    var endRe = /^#{2,}\s*ENDE\s*#{2,}$/i;
    lines.forEach(function (line) {
      if (startRe.test(line)) { cur = {}; lastKey = null; return; }
      if (endRe.test(line)) { if (cur) blocks.push(cur); cur = null; return; }
      if (!cur || !line) return;
      var m = line.match(/^([A-Za-zÄÖÜäöü ]{2,20}):\s*(.*)$/);
      // Chỉ tên ô của khuôn mới mở ô mới. "ART: thiếu mạo từ…" trong phần giải thích là chữ của ô trước.
      if (m && FIELDS[marker.toUpperCase()] && FIELDS[marker.toUpperCase()].indexOf(normKey(m[1])) < 0) m = null;
      if (m) {
        lastKey = normKey(m[1]);
        cur[lastKey] = m[2].trim();
      } else if (lastKey) {
        // Dòng tiếp nối của ô trước (AI xuống dòng giữa chừng).
        // Dòng bắt đầu bằng mã lỗi ("KAS: …") giữ xuống dòng; dòng bị AI ngắt giữa câu thì nối bằng dấu cách.
        cur[lastKey] = (cur[lastKey] ? cur[lastKey] + (/^[A-Z]{2,7}\s*:/.test(line) ? '\n' : ' ') : '') + line;
      }
    });
    if (cur && Object.keys(cur).length) blocks.push(cur); // thiếu ###ENDE### ở khối cuối
    return blocks;
  }

  // Câu gợi ý + từ gợi ý lưu chung một ô suggest_vi (≤400 ký tự): dòng 1 = câu, các dòng sau = từng từ gợi ý.
  function hintList(h) {
    return String(h || '').split(/\s*(?:;|\n)\s*/).map(function (x) { return x.replace(/^[-*•]\s*/, '').trim(); })
      .filter(function (x) { return x && x !== '-'; });
  }
  function packSuggest(sentence, hint) {
    sentence = String(sentence || '').trim().replace(/\s*\n\s*/g, ' ');
    if (!sentence) return '';
    var out = sentence.slice(0, 400);
    hintList(hint).forEach(function (x) {
      if ((out + '\n' + x).length <= 400) out += '\n' + x;
    });
    return out;
  }
  function unpackSuggest(v) {
    var lines = String(v || '').split('\n');
    return { sentence: (lines.shift() || '').trim(), hints: lines.map(function (x) { return x.trim(); }).filter(Boolean) };
  }

  function dashToEmpty(v) {
    v = (v || '').trim();
    return (v === '-' || v === '–' || v === '—') ? '' : v;
  }

  // Kết quả Prompt 1 → danh sách từ + lỗi của từng từ.
  function parseWords(text) {
    return parseBlocks(text, 'TAGESWORT').map(function (b) {
      var ex = b.BEISPIEL || '';
      var cut = ex.lastIndexOf('|');
      var w = {
        source: dashToEmpty(b.VORLAGE), // chữ người học đã nhập, để ghép ảnh đồ vật về đúng từ
        word_type: b.WORTART || '',
        word: b.WORT || '',
        ipa: dashToEmpty(b.IPA),
        meaning: b.BEDEUTUNG || '',
        prep_kasus: dashToEmpty(b.PRAEP),
        example: cut >= 0 ? ex.slice(0, cut).trim() : ex.trim(),
        example_vi: cut >= 0 ? ex.slice(cut + 1).trim() : '',
        suggest_vi: dashToEmpty(b.VORSCHLAG).replace(/\s*\n\s*/g, ' '),
        hint: dashToEmpty(b.HILFE)
      };
      w.problems = checkWord(w);
      return w;
    });
  }

  function checkWord(w) {
    var p = [];
    if (!w.word) p.push('Thiếu từ (WORT)');
    if (!w.meaning) p.push('Thiếu nghĩa (BEDEUTUNG)');
    if (!w.example) p.push('Thiếu câu mẫu (BEISPIEL)');
    if (w.example && !w.example_vi) p.push('Câu mẫu thiếu nghĩa tiếng Việt (sau dấu |)');
    if (w.word_type && WORD_TYPES.indexOf(w.word_type) < 0) p.push('Loại từ lạ: ' + w.word_type);
    if (w.word_type === 'Nomen' && w.word && !/^(der|die|das)\s/i.test(w.word)) p.push('Danh từ thiếu mạo từ der/die/das');
    return p;
  }

  // Lấy phần "lõi" của từ để so trùng: bỏ mạo từ, số nhiều, "sich", dấu |.
  function wordKey(word) {
    return String(word || '').toLowerCase()
      .split(',')[0]
      .replace(/^(der|die|das)\s+/, '')
      .replace(/^sich\s+/, '')
      .replace(/\|/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/\(.*?\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Mạo từ của danh từ (nếu có) để phân biệt der See / die See.
  function wordArt(word) {
    var m = String(word || '').toLowerCase().trim().match(/^(der|die|das)\s+/);
    return m ? m[1] : '';
  }
  // Hai từ có phải cùng một từ không: cùng phần lõi; nếu cả hai đều có mạo từ thì mạo từ phải giống nhau.
  // "Tisch" = "der Tisch"; "der See" ≠ "die See"; "sich freuen" = "freuen".
  function sameWord(a, b) {
    var ka = wordKey(a);
    if (!ka || ka !== wordKey(b)) return false;
    var x = wordArt(a), y = wordArt(b);
    if (x && y) return x === y;
    if (!x && !y) return true;
    // Một bên có mạo từ (danh từ), bên kia không: chỉ trùng khi bên kia cũng viết hoa như danh từ ("Tisch" = "der Tisch", "essen" ≠ "das Essen").
    var bare = String(x ? b : a).trim();
    return /^[A-ZÄÖÜ]/.test(bare);
  }
  // Lọc trùng: giữ lần xuất hiện đầu tiên, bỏ các từ đã có trong `existing` (mảng chuỗi từ) hoặc lặp lại trong danh sách.
  // getWord(item) trả về chuỗi từ của phần tử. Trả về { keep: [...], dropped: [{ item, reason, other }] }.
  function dedupe(items, existing, getWord) {
    getWord = getWord || function (x) { return x; };
    var idx = {};
    function add(w, from) { var k = wordKey(w); if (k) (idx[k] = idx[k] || []).push({ w: w, from: from }); }
    (existing || []).forEach(function (w) { add(w, 'old'); });
    var keep = [], dropped = [];
    items.forEach(function (it) {
      var w = getWord(it), k = wordKey(w);
      var hit = k && (idx[k] || []).find(function (o) { return sameWord(w, o.w); });
      if (hit) { dropped.push({ item: it, reason: hit.from === 'old' ? 'old' : 'list', other: hit.w }); return; }
      keep.push(it); add(w, 'list');
    });
    return { keep: keep, dropped: dropped };
  }

  var CODE_DE = {
    ART: 'Artikel/Genus', KAS: 'Kasus-Endung (auch Adjektivendung)', PRAEP: 'Präposition', POS: 'Verbposition (V2, Verb am Ende im Nebensatz)', KONJ: 'Konjugation, Zeitform, Partizip',
    TRENN: 'trennbares oder reflexives Verb', WAHL: 'Wortwahl, Kollokation, falsche Bedeutung', RECHT: 'Rechtschreibung, Großschreibung, Umlaut', ANDERE: 'anderer Fehler'
  };
  function one(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  // o: { lv: trình độ, meaning: nghĩa của từ, suggest: câu tiếng Việt được gợi ý để dịch, focus: mã lỗi đang luyện ở Sổ lỗi }
  function prompt2(word, sentence, o) {
    o = o || {};
    var lv = LV.ok(o.lv), meaning = one(o.meaning), suggest = one(o.suggest), focus = CODE_DE[o.focus] ? o.focus : '', extra = [];
    if (suggest) extra.push('VIETNAMESISCHE VORLAGE: Meistens übersetze ich diesen Satz, ich darf aber auch einen ganz eigenen Satz schreiben. Ist MEIN SATZ erkennbar eine Übersetzung der Vorlage, muss er dasselbe aussagen (wer, was, wann, Verneinung). Eine freie, sinngemäße Übersetzung ist RICHTIG. Sagt der Satz etwas anderes aus, ist er FALSCH (Code WAHL), und ERKLAERUNG nennt den Unterschied. Ist MEIN SATZ offensichtlich ein eigener Satz zu einem anderen Thema, ignoriere die Vorlage.');
    if (focus) extra.push('ÜBUNGSZIEL: Ich übe gerade gezielt den Fehler ' + focus + ' (' + CODE_DE[focus] + '). Prüfe diesen Punkt im Satz besonders genau. Kommt dieser Fehler vor, muss ' + focus + ' bei FEHLER an erster Stelle stehen. Melde ihn aber nur, wenn er wirklich da ist.');
    return [
      'Du bist ein strenger, aber fairer Deutschprüfer. Mein Niveau: ' + lv + ' (GER).',
      'Aufgabe (reine Textaufgabe): Korrigiere MEINEN SATZ.',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck, jedes Feld in einer eigenen Zeile.',
      '',
      'WORT: ' + (word || '')
    ].concat(meaning ? ['BEDEUTUNG DES WORTES, die ich lerne: ' + meaning] : [], suggest ? ['VIETNAMESISCHE VORLAGE: ' + suggest] : [], [
      'MEIN SATZ: ' + (sentence || ''),
      '',
      'Regeln:',
      '1. Bewerte NUR echte Fehler: Grammatik, Wortwahl, Rechtschreibung. Stil, Eleganz oder "natürlicher klingen" sind KEINE Fehler. Ein Satz, der grammatisch korrekt und verständlich ist, ist RICHTIG, außer Regel 2' + (suggest ? ' oder 7' : '') + ' ist verletzt.',
      '2. Das WORT muss im Satz vorkommen und in der ' + (meaning ? 'angegebenen' : 'richtigen') + ' Bedeutung benutzt werden. Fehlt es oder ist die Bedeutung falsch, ist der Satz FALSCH (Code WAHL).',
      '3. ERGEBNIS: genau RICHTIG oder FALSCH.',
      '4. KORREKTUR: bei FALSCH der Satz mit möglichst wenigen Änderungen korrigiert, mit Wörtern und Strukturen, die man auf Niveau ' + lv + ' versteht; bei RICHTIG der Satz unverändert.',
      '5. FEHLER: bei FALSCH 1 bis 3 Codes, durch Komma getrennt, nur aus dieser Liste:',
      '   ART = Artikel/Genus',
      '   KAS = Kasus-Endung (auch Adjektivendung)',
      '   PRAEP = Präposition',
      '   POS = Verbposition (V2, Verb am Ende im Nebensatz)',
      '   KONJ = Konjugation, Zeitform, Partizip',
      '   TRENN = trennbares oder reflexives Verb',
      '   WAHL = Wortwahl, Kollokation, falsche Bedeutung',
      '   RECHT = Rechtschreibung, Großschreibung, Umlaut',
      '   ANDERE = anderer Fehler',
      '   Bei RICHTIG: KEINE.',
      '6. ERKLAERUNG: auf Vietnamesisch, verständlich für Niveau ' + lv + ', pro Fehler 1 kurzer Satz (max. 3 Sätze insgesamt), im Format "Mã: sai → đúng, vì …". Bei RICHTIG: "-".'
    ], extra.map(function (x, i) { return (7 + i) + '. ' + x; }), [
      '',
      '###KETQUA###',
      'WORT:',
      'MEIN SATZ:',
      'ERGEBNIS:',
      'KORREKTUR:',
      'FEHLER:',
      'ERKLAERUNG:',
      '###ENDE###'
    ]).join('\n');
  }

  // So hai câu bỏ qua dấu câu, hoa thường, khoảng trắng và cách gõ ae/ä: AI hay chép lại câu hơi khác ở những chỗ này.
  function sentKey(s) {
    return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9à-ỹ]+/g, ' ').trim();
  }
  function sameSentence(a, b) { return sentKey(a) === sentKey(b); }
  function fits(b, want) {
    var mine = b['MEIN SATZ'];
    if (mine) return sameSentence(mine, want.sentence);
    return !b.WORT || !want.word || wordKey(b.WORT) === wordKey(want.word); // AI bỏ trống câu: chỉ so được từ
  }

  // Kết quả Prompt 2 → {result:'dung'|'sai'|'', corrected, explanation, error_codes[], unknownCodes[], problems[]}
  // want { word, sentence }: từ và câu đang làm. Dán cả đoạn trò chuyện có nhiều khối thì lấy đúng khối chấm câu này;
  // không khối nào khớp thì trả về mismatch (lời báo) và không có kết quả, để không ghi nhầm điểm của câu khác.
  function parseResult(text, want) {
    var all = parseBlocks(text, 'KETQUA');
    if (!all.length) return null;
    var b = all[0], miss = '';
    if (want) {
      var fit = all.filter(function (x) { return fits(x, want); });
      if (fit.length) b = fit[fit.length - 1];
      else if (/RICHTIG|FALSCH/i.test(b.ERGEBNIS || '')) {
        b = all[all.length - 1];
        miss = b['MEIN SATZ'] ? 'Kết quả này chấm một câu khác: "' + b['MEIN SATZ'].slice(0, 120) + '". Hãy copy lại Prompt 2 và nhờ AI chấm câu hiện tại.'
          : 'Kết quả này chấm cho từ khác: "' + String(b.WORT || '').slice(0, 60) + '". Hãy copy lại Prompt 2 và nhờ AI chấm câu hiện tại.';
      }
    }
    if (miss) return { result: '', sentence: b['MEIN SATZ'] || '', corrected: '', explanation: '', error_codes: [], unknownCodes: [], problems: [miss], mismatch: miss };
    var erg = (b.ERGEBNIS || '').toUpperCase();
    var result = /FALSCH/.test(erg) ? 'sai' : /RICHTIG/.test(erg) ? 'dung' : '';
    var codes = [], unknown = [];
    (b.FEHLER || '').toUpperCase().split(/[,;\s]+/).forEach(function (c) {
      c = c.replace(/[^A-Z]/g, '');
      if (!c || c === 'KEINE') return;
      if (ERROR_CODES.indexOf(c) >= 0) { if (codes.indexOf(c) < 0) codes.push(c); }
      else unknown.push(c);
    });
    var r = {
      result: result,
      sentence: b['MEIN SATZ'] || '',
      corrected: dashToEmpty(b.KORREKTUR),
      explanation: dashToEmpty(b.ERKLAERUNG),
      error_codes: codes,
      unknownCodes: unknown,
      problems: []
    };
    if (!result) r.problems.push('Không đọc được ERGEBNIS (RICHTIG/FALSCH)');
    if (result === 'sai' && !codes.length) r.problems.push('Câu sai nhưng không có mã lỗi hợp lệ');
    if (unknown.length) r.problems.push('Mã lỗi lạ: ' + unknown.join(', '));
    return r;
  }

  var api = { ERROR_CODES: ERROR_CODES, WORD_TYPES: WORD_TYPES, prompt1: prompt1, prompt2: prompt2, parseResult: parseResult, sameSentence: sameSentence, sentKey: sentKey,
              parseBlocks: parseBlocks, parseWords: parseWords, checkWord: checkWord, wordKey: wordKey, sameWord: sameWord, dedupe: dedupe,
              looksGerman: looksGerman, addToList: addToList, hintList: hintList, packSuggest: packSuggest, unpackSuggest: unpackSuggest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWPrompts = api;
})(this);
