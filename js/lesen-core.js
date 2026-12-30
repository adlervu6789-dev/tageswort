// Luyện đọc: danh mục dạng đề (Goethe, ÖSD, telc · A1–B2), prompt cho AI, bộ tách kết quả và chấm điểm.
// Không phụ thuộc trình duyệt để kiểm thử được bằng Node (tests/lesen.test.js).
// Nguồn dạng đề: đề mẫu chính thức (Goethe Modellsatz/Übungssatz, ÖSD Modellsatz, telc Übungstest), đối chiếu 15/12/2026.
(function (root) {
  'use strict';

  // Dạng câu hỏi app hiển thị.
  //  RF = Richtig/Falsch · JN = Ja/Nein · MC = a/b/c (hoặc a/b) · ZU = ghép (chọn từ danh sách, có thể "x = không có")
  //  LW = điền từ tự gõ
  var TYPES = {
    RF: { vi: 'Đúng / Sai', tag: 'c-green' },
    JN: { vi: 'Ja / Nein', tag: 'c-teal' },
    MC: { vi: 'Trắc nghiệm', tag: 'c-blue' },
    ZU: { vi: 'Ghép nối', tag: 'c-orange' },
    LW: { vi: 'Điền từ', tag: 'c-pink' }
  };

  // ---------- Danh mục dạng đề ----------
  // Mỗi phần: k (mã), name (tên trong đề), vi (mô tả tiếng Việt), typ, n (số câu), min (phút gợi ý), de (mô tả cho AI).
  var GOETHE = {
    A1: { exam: 'Goethe-Zertifikat A1: Start Deutsch 1', min: 25, teile: [
      { k: 'T1', name: 'Teil 1', vi: '2 e-mail/thư ngắn · 5 câu Đúng/Sai', typ: 'RF', n: 5, min: 8,
        de: 'Zwei kurze private E-Mails oder Briefe (je 40–70 Wörter, als 2 TEXTE mit ID 1 und 2). Dazu 5 Aussagen Richtig/Falsch (erste Aussagen zu Text 1, dann zu Text 2).' },
      { k: 'T2', name: 'Teil 2', vi: 'Chọn trang web/quảng cáo đúng (a/b) · 5 câu', typ: 'MC', n: 5, min: 8,
        de: '5 Situationen ("Sie wollen …"). Zu jeder Situation zwei kurze Anzeigen oder Internetseiten a und b (je 1–3 Zeilen), direkt als Optionen A und B in der FRAGE. Frage: Wo finden Sie Informationen? Kein eigener TEXT nötig: schreibe einen TEXT mit ID 0 und INHALT "Lesen Sie die Situationen und die Anzeigen."' },
      { k: 'T3', name: 'Teil 3', vi: '5 biển báo, thông báo · 5 câu Đúng/Sai', typ: 'RF', n: 5, min: 9,
        de: '5 kurze Schilder, Aushänge oder Notizen (an der Tür, im Geschäft, in der Praxis …), als 5 TEXTE mit ID 1–5. Zu jedem Text 1 Aussage Richtig/Falsch.' }
    ] },
    A2: { exam: 'Goethe-Zertifikat A2', min: 30, unsure: true, teile: [
      { k: 'T1', name: 'Teil 1', vi: 'Bài báo ngắn · 5 câu a/b/c', typ: 'MC', n: 5, min: 8,
        de: 'Ein kurzer Zeitungsartikel (ca. 150 Wörter). 5 Aufgaben mit drei Optionen a/b/c.' },
      { k: 'T2', name: 'Teil 2', vi: 'Bảng chỉ dẫn (trung tâm thương mại, toà nhà) · 5 câu a/b/c', typ: 'MC', n: 5, min: 7,
        de: 'Eine Informationstafel/ein Wegweiser (z. B. Kaufhaus mit Stockwerken, Ärztehaus). 5 Situationen, je Optionen a/b/c (z. B. Stockwerke), eine Option darf "anderer Stock" sein.' },
      { k: 'T3', name: 'Teil 3', vi: 'E-mail · 5 câu a/b/c', typ: 'MC', n: 5, min: 7,
        de: 'Eine persönliche E-Mail (ca. 120–150 Wörter). 5 Aufgaben a/b/c.' },
      { k: 'T4', name: 'Teil 4', vi: '6 quảng cáo ↔ 5 tình huống (có “x = không có”)', typ: 'ZU', n: 5, min: 8, keine: true,
        de: '6 kurze Anzeigen als TEXTE mit ID a–f. 5 Personen/Situationen; passende Anzeige zuordnen. Für eine Situation gibt es keine passende Anzeige (LOESUNG X).' }
    ] },
    B1: { exam: 'Goethe-Zertifikat B1', min: 65, teile: [
      { k: 'T1', name: 'Teil 1', vi: 'Blog / thư kể chuyện · 6 câu Đúng/Sai', typ: 'RF', n: 6, min: 10,
        de: 'Ein Blogeintrag oder eine private E-Mail (ca. 250 Wörter), Ich-Erzählung über ein Erlebnis. 6 Aussagen Richtig/Falsch in der Reihenfolge des Textes.' },
      { k: 'T2', name: 'Teil 2', vi: '2 bài báo · 6 câu a/b/c', typ: 'MC', n: 6, min: 20,
        de: 'Zwei Pressetexte (je ca. 200–250 Wörter, TEXTE mit ID 1 und 2). Zu jedem Text 3 Aufgaben a/b/c.' },
      { k: 'T3', name: 'Teil 3', vi: '7 tình huống ↔ 10 quảng cáo (có “0 = không có”)', typ: 'ZU', n: 7, min: 10, keine: true,
        de: '10 Anzeigen aus deutschsprachigen Medien als TEXTE mit ID A–J (je 30–50 Wörter). 7 Situationen; jede Anzeige nur einmal. Für eine Situation gibt es keine passende Anzeige (LOESUNG X).' },
      { k: 'T4', name: 'Teil 4', vi: '7 ý kiến bạn đọc · đồng ý hay phản đối? (Ja/Nein)', typ: 'JN', n: 7, min: 15,
        de: 'Ein kurzer Einleitungssatz zu einem Thema (TEXT ID 0) und 7 Leserkommentare (TEXTE mit Vornamen als TITEL, ID 1–7, je 40–70 Wörter). Je eine Aufgabe: "Ist [Name] für [das Thema]?" Ja/Nein.' },
      { k: 'T5', name: 'Teil 5', vi: 'Nội quy / hướng dẫn · 4 câu a/b/c', typ: 'MC', n: 4, min: 10,
        de: 'Eine Hausordnung, Kursordnung oder Gebrauchsinformation mit Abschnitten (ca. 250 Wörter). 4 Aufgaben a/b/c.' }
    ] },
    B2: { exam: 'Goethe-Zertifikat B2', min: 65, teile: [
      { k: 'T1', name: 'Teil 1', vi: '4 người trên diễn đàn ↔ 9 nhận định (ai nói?)', typ: 'ZU', n: 9, min: 18,
        de: 'Ein Forum: 4 Personen äußern sich zu einem Thema (TEXTE mit ID a–d, Vorname als TITEL, je ca. 120 Wörter). 9 Aussagen: Auf welche Person trifft die Aussage zu? Personen können mehrmals gewählt werden. Keine OPTIONEN nötig, LOESUNG = ID der Person.' },
      { k: 'T2', name: 'Teil 2', vi: 'Bài báo 6 chỗ trống ← 8 câu (2 câu thừa)', typ: 'ZU', n: 6, min: 12,
        de: 'Ein Zeitungsartikel (ca. 400 Wörter) mit 6 Lücken, im Text markiert als (1) bis (6). OPTIONEN: 8 Sätze a–h, zwei passen nicht. Je FRAGE: "Lücke 1" usw. BELEG: -' },
      { k: 'T3', name: 'Teil 3', vi: 'Bài báo · 6 câu a/b/c', typ: 'MC', n: 6, min: 12,
        de: 'Ein anspruchsvoller Zeitungsartikel (ca. 450 Wörter). 6 Aufgaben a/b/c in der Reihenfolge des Textes.' },
      { k: 'T4', name: 'Teil 4', vi: '7 ý kiến ↔ 6 tiêu đề (1 ý kiến thừa)', typ: 'ZU', n: 6, min: 12,
        de: 'Meinungen zu einem Thema: 7 kurze Äußerungen als TEXTE mit ID a–g (je ca. 60 Wörter). 6 Überschriften als FRAGEN: Welche Äußerung passt zu welcher Überschrift? Eine Äußerung passt nicht. LOESUNG = ID der Äußerung.' },
      { k: 'T5', name: 'Teil 5', vi: 'Quy định/hợp đồng: 3 điều ↔ tiêu đề mục lục', typ: 'ZU', n: 3, min: 6,
        de: 'Ein Regelwerk (z. B. Teilnahmebedingungen) mit 3 Paragrafen ohne Überschrift (TEXTE mit ID 1–3). OPTIONEN: 7 Überschriften a–g aus dem Inhaltsverzeichnis, 4 passen nicht. Je FRAGE: "§ 1" usw.' }
    ] }
  };

  var OESD = {
    A1: { exam: 'ÖSD Zertifikat A1 (ZA1)', min: 25, teile: [
      { k: 'A1', name: 'Aufgabe 1', vi: '5 tình huống ↔ 6 quảng cáo (1 thừa)', typ: 'ZU', n: 5, min: 9,
        de: '6 kurze Zeitungsanzeigen als TEXTE mit ID 1–6. 5 Situationen ("Sie suchen …"); zu jeder Situation die passende Anzeige. Eine Anzeige ist zu viel.' },
      { k: 'A2', name: 'Aufgabe 2', vi: '3 quảng cáo × 2 câu hỏi Ja/Nein', typ: 'JN', n: 6, min: 8,
        de: '3 Anzeigen (z. B. Ticket, Kurs, Geschäft) als TEXTE mit ID 1–3. Je Anzeige 2 Fragen mit JA/NEIN.' },
      { k: 'A3', name: 'Aufgabe 3', vi: '5 đoạn ngắn ↔ 6 mô tả hình (1 thừa)', typ: 'ZU', n: 5, min: 8,
        de: '5 kurze Texte (TEXTE mit ID A–E). Statt Bildern: OPTIONEN 1–6 mit kurzen Bildbeschreibungen ("Bild 1: Ein Mann wartet an der Haltestelle."). Welches Bild passt zu welchem Text? Ein Bild ist zu viel.' }
    ] },
    A2: { exam: 'ÖSD Zertifikat A2 (ZA2)', min: 30, teile: [
      { k: 'A1', name: 'Aufgabe 1', vi: '5 đoạn ↔ 10 tiêu đề', typ: 'ZU', n: 5, min: 15,
        de: '5 kurze Zeitungsmeldungen (TEXTE mit ID 1–5, je 50–70 Wörter). OPTIONEN: 10 Überschriften A–J, nur 5 passen. Je FRAGE: "Text 1" usw.' },
      { k: 'A2', name: 'Aufgabe 2', vi: '1 bài đọc · 5 câu a/b/c', typ: 'MC', n: 5, min: 15,
        de: 'Ein längerer Text (ca. 250 Wörter, z. B. Reportage, Porträt). 5 Aufgaben mit A/B/C.' }
    ] },
    B1: { exam: 'ÖSD Zertifikat B1', min: 65, same: 'goethe',
      note: 'ÖSD Zertifikat B1 dùng chung dạng đề với Goethe B1 (soạn chung). Prompt vẫn viết theo bối cảnh Áo.' },
    B2: { exam: 'ÖSD Zertifikat B2 (ZB2)', min: 90, teile: [
      { k: 'A1', name: 'Aufgabe 1', vi: 'Bài báo dài · 5 câu a/b/c', typ: 'MC', n: 5, min: 25,
        de: 'Ein anspruchsvoller Zeitungsartikel (ca. 500 Wörter). 5 Aufgaben mit A/B/C.' },
      { k: 'A2', name: 'Aufgabe 2', vi: '5 đoạn ↔ 10 tiêu đề', typ: 'ZU', n: 5, min: 20,
        de: '5 kurze Sachtexte (TEXTE mit ID 1–5, je ca. 80 Wörter). OPTIONEN: 10 Überschriften A–J, nur 5 passen. Je FRAGE: "Text 1" usw.' },
      { k: 'A3', name: 'Aufgabe 3', vi: 'Lề phải bị cắt: điền phần chữ thiếu · 10 chỗ', typ: 'LW', n: 10, min: 20,
        de: 'Ein Zeitungsartikel, bei dem am Zeilenende Wörter oder Wortteile fehlen (max. 3 Buchstaben), markiert als (1) bis (10), z. B. "Die Stadt hat (1)… neue Regeln". Je FRAGE: "Lücke 1", LOESUNG = fehlende Buchstaben/Wort. BELEG: -' },
      { k: 'A4', name: 'Aufgabe 4', vi: 'Thư quảng cáo · 10 chỗ trống, tự viết 1 từ', typ: 'LW', n: 10, min: 25,
        de: 'Ein Werbebrief mit 10 Lücken (1) bis (10), je genau ein Wort (Artikel, Präposition, Konjunktion, Verbform …). Je FRAGE: "Lücke 1", LOESUNG = das Wort; mehrere richtige mit / trennen. BELEG: -' }
    ] }
  };

  var TELC = {
    A1: { exam: 'telc Deutsch A1 (Start Deutsch 1)', min: 25, same: 'goethe',
      note: 'Start Deutsch 1 là đề chung Goethe + telc: cùng dạng với Goethe A1.' },
    A2: { exam: 'telc Deutsch A2', min: 30, teile: [
      { k: 'T1', name: 'Teil 1', vi: 'Bảng tầng trung tâm thương mại · 5 câu a/b/c', typ: 'MC', n: 5, min: 10,
        de: 'Ein Wegweiser eines Kaufhauses (Erdgeschoss, 1.–4. Stock, Untergeschoss mit Abteilungen). 5 Situationen ("Sie möchten …"); Optionen a = ein Stockwerk, b = ein anderes Stockwerk, c = anderes Stockwerk.' },
      { k: 'T2', name: 'Teil 2', vi: 'Tin báo ngắn · 5 câu Đúng/Sai', typ: 'RF', n: 5, min: 10,
        de: 'Ein kurzer Zeitungsartikel (ca. 150 Wörter). 5 Aussagen richtig/falsch.' },
      { k: 'T3', name: 'Teil 3', vi: '8 quảng cáo ↔ 5 tình huống (có “x = không có”)', typ: 'ZU', n: 5, min: 10, keine: true,
        de: '8 Kleinanzeigen als TEXTE mit ID a–h. 5 Situationen; für eine Situation gibt es keine passende Anzeige (LOESUNG X).' }
    ] },
    B1: { exam: 'telc Deutsch B1 (Zertifikat Deutsch)', min: 90, unsure: true, teile: [
      { k: 'T1', name: 'Leseverstehen 1', vi: '5 đoạn ↔ 10 tiêu đề', typ: 'ZU', n: 5, min: 15,
        de: 'Globalverstehen: 5 kurze Texte (TEXTE mit ID 1–5). OPTIONEN: 10 Überschriften a–j, nur 5 passen. Je FRAGE: "Text 1" usw.' },
      { k: 'T2', name: 'Leseverstehen 2', vi: 'Bài báo · 5 câu a/b/c', typ: 'MC', n: 5, min: 15,
        de: 'Detailverstehen: ein Zeitungsartikel (ca. 350 Wörter). 5 Aufgaben a/b/c.' },
      { k: 'T3', name: 'Leseverstehen 3', vi: '10 tình huống ↔ 12 quảng cáo (có “x”)', typ: 'ZU', n: 10, min: 20, keine: true,
        de: 'Selektives Verstehen: 12 Anzeigen als TEXTE mit ID a–l. 10 Situationen; für zwei Situationen gibt es keine passende Anzeige (LOESUNG X).' },
      { k: 'SB1', name: 'Sprachbausteine 1', vi: 'Thư 10 chỗ trống · chọn a/b/c (ngữ pháp)', typ: 'MC', n: 10, min: 15,
        de: 'Ein Brief mit 10 Lücken (21) bis (30). Je FRAGE: "Lücke 21" usw. mit 3 Optionen a/b/c (Grammatik). BELEG: -' },
      { k: 'SB2', name: 'Sprachbausteine 2', vi: 'Thư 10 chỗ trống · chọn từ danh sách 15 từ', typ: 'ZU', n: 10, min: 15,
        de: 'Ein Brief mit 10 Lücken (31) bis (40). OPTIONEN: 15 Wörter a–o, 5 passen nicht. Je FRAGE: "Lücke 31" usw. BELEG: -' }
    ] },
    B2: { exam: 'telc Deutsch B2', min: 90, teile: [
      { k: 'T1', name: 'Leseverstehen 1', vi: 'Hiểu ý chính · 5 đoạn ↔ 10 tiêu đề', typ: 'ZU', n: 5, min: 15,
        de: 'Globalverstehen: 5 kurze Texte (TEXTE mit ID 1–5, je ca. 100 Wörter). OPTIONEN: 10 Überschriften a–j, nur 5 passen.' },
      { k: 'T2', name: 'Leseverstehen 2', vi: 'Hiểu chi tiết · 5 câu a/b/c', typ: 'MC', n: 5, min: 20,
        de: 'Detailverstehen: ein Zeitungsartikel (ca. 500 Wörter). 5 Aufgaben a/b/c.' },
      { k: 'T3', name: 'Leseverstehen 3', vi: 'Tìm thông tin · 10 tình huống ↔ 12 quảng cáo (có “x”)', typ: 'ZU', n: 10, min: 20, keine: true,
        de: 'Selektives Verstehen: 12 Anzeigen als TEXTE mit ID a–l. 10 Situationen; für zwei Situationen gibt es keine passende Anzeige (LOESUNG X).' },
      { k: 'SB1', name: 'Sprachbausteine 1', vi: 'Ngữ pháp · 10 chỗ, chọn a/b/c', typ: 'MC', n: 10, min: 15,
        de: 'Ein formeller Brief mit 10 Lücken (21) bis (30). Je FRAGE: "Lücke 21" usw. mit 3 Optionen a/b/c (Grammatik). BELEG: -' },
      { k: 'SB2', name: 'Sprachbausteine 2', vi: 'Từ vựng · 10 chỗ, chọn từ danh sách 15 từ', typ: 'ZU', n: 10, min: 20,
        de: 'Ein Text mit 10 Lücken (31) bis (40). OPTIONEN: 15 Wörter a–o, 5 passen nicht. BELEG: -' }
    ] }
  };

  var ORGS = {
    goethe: { key: 'goethe', name: 'Goethe', full: 'Goethe-Institut', levels: GOETHE,
      style: 'Stil des Goethe-Instituts (Modellsatz Erwachsene): Texte aus Deutschland, klare Arbeitsanweisungen wie im Original ("Lesen Sie den Text und die Aufgaben … Wählen Sie: …").' },
    osd: { key: 'osd', name: 'ÖSD', full: 'Österreichisches Sprachdiplom Deutsch', levels: OESD,
      style: 'Stil des ÖSD (Modellsatz): Texte und Situationen aus Österreich (z. B. Wien, Graz, Salzburg; österreichische Wörter wie Jänner, Matura, Trafik dürfen vorkommen), Arbeitsanweisungen wie im Original ("Lesen Sie … und lösen Sie dann die Aufgaben"), Aufgaben heißen "Aufgabe 1, 2 …".' },
    telc: { key: 'telc', name: 'telc', full: 'telc gGmbH', levels: TELC,
      style: 'Stil von telc (Übungstest): Alltags- und Berufstexte aus Deutschland, Arbeitsanweisungen wie im Original, Zuordnungen mit "x" für "keine passende Anzeige", Lücken nummeriert wie im Test.' }
  };
  var LV = typeof module !== 'undefined' && module.exports ? require('./level-core.js') : root.TWLevelCore;
  var LEVELS = ['A1', 'A2', 'B1', 'B2'];

  // Lấy thông tin 1 trình độ của 1 tổ chức (đề chung thì lấy phần của Goethe nhưng giữ tên kỳ thi).
  function level(org, lv) {
    var o = ORGS[org]; if (!o) return null;
    var L = o.levels[lv]; if (!L) return null;
    if (L.same) {
      var base = ORGS[L.same].levels[lv];
      return { exam: L.exam, min: L.min || base.min, note: L.note, unsure: base.unsure, teile: base.teile };
    }
    return L;
  }

  // ---------- Prompt ----------
  var TYP_RULES = [
    'TYP und LOESUNG:',
    '- RF = Richtig/Falsch → LOESUNG: R oder F',
    '- JN = Ja/Nein → LOESUNG: J oder N',
    '- MC = Mehrfachauswahl → Optionen in A:, B:, C: (bei zwei Optionen nur A:, B:) → LOESUNG: A, B oder C',
    '- ZU = Zuordnung → Auswahl aus den OPTIONEN (Zeilen "a: …") oder, wenn es keine OPTIONEN gibt, aus den IDs der TEXTE → LOESUNG: der Buchstabe/die ID; X = keine passende Lösung',
    '- LW = Lücke selbst ausfüllen → LOESUNG: das fehlende Wort; mehrere richtige Lösungen mit / trennen'
  ];
  var FORMAT_RULES = [
    'Formatregeln (sehr wichtig, damit meine App die Antwort lesen kann):',
    '- Antworte nur mit den Blöcken unten, als EIN Markdown-Codeblock. Keine Einleitung, kein Fettdruck, keine Tabellen.',
    '- Jeder Block beginnt mit seiner Markierungszeile (###LESEN###, ###TEIL###, ###TEXT###, ###OPTIONEN###, ###FRAGE###) und die Antwort endet mit ###ENDE###.',
    '- Jedes Feld in einer eigenen Zeile. INHALT darf mehrere Zeilen und Absätze haben.',
    '- BELEG: der Satz aus dem Text, der die Lösung beweist, WÖRTLICH kopiert (höchstens 25 Wörter). Bei Lückenaufgaben: BELEG: -',
    '- ERKLAERUNG: 1–2 Sätze auf VIETNAMESISCH, warum die Lösung richtig ist.',
    '- Aufgaben und Optionen auf Deutsch, genau wie in der Prüfung.'
  ];
  function template(withWords) {
    return [
      '###LESEN###',
      'TITEL: (kurzer Titel)',
      'PRUEFUNG:',
      'NIVEAU:',
      '###TEIL###',
      'NAME: (z. B. Teil 1)',
      'AUFGABE: (Arbeitsanweisung wie in der Prüfung)',
      '###TEXT###',
      'ID: 1',
      'TITEL: (optional)',
      'INHALT:',
      '(der Text)',
      '###OPTIONEN###',
      'a: (nur bei Zuordnung mit Überschriften/Sätzen/Wörtern, sonst Block weglassen)',
      '###FRAGE###',
      'NR: 1',
      'TYP:',
      'FRAGE:',
      'A:',
      'B:',
      'C:',
      'LOESUNG:',
      'BELEG:',
      'ERKLAERUNG:'
    ].concat(withWords ? ['###WORTSCHATZ###', 'der Lastwagen, - | xe tải'] : []).concat(['###ENDE###']).join('\n');
  }

  // Độ khó: thay đổi câu hỏi và phương án nhiễu, không đổi trình độ và dạng đề.
  var DIFFS = { de: 'Dễ', tb: 'Trung bình', kho: 'Khó' };
  var DIFF_DE = {
    de: 'SCHWIERIGKEIT: leicht. Die Antwort steht fast wörtlich im Text, die falschen Optionen sind klar falsch.',
    kho: 'SCHWIERIGKEIT: anspruchsvoll, aber auf demselben Niveau. Die Fragen benutzen Synonyme und Umschreibungen, für manche Antworten muss man zwei Informationen verbinden, die falschen Optionen klingen sehr ähnlich.'
  };
  var COUNTS = [6, 10, 15], FREE_KINDS = { mix: 'Trộn cả hai', RF: 'Đúng / Sai', MC: 'Trắc nghiệm A B C' };

  // Luyện đề thi: tổ chức + trình độ + 1 phần (hoặc 'ALL' = cả bài đọc).
  function promptExam(org, lv, teilKey, topic, opt) {
    var o = ORGS[org], L = level(org, lv);
    if (!o || !L) return '';
    var teile = teilKey === 'ALL' ? L.teile : L.teile.filter(function (t) { return t.k === teilKey; });
    if (!teile.length) return '';
    var lines = [
      'Du bist erfahrene/r Prüfungsautor/in für ' + L.exam + ' (' + o.full + ').',
      'Aufgabe (reine Textaufgabe): Erstelle eine NEUE, originale Übung für das Modul Lesen, genau im Format der offiziellen Prüfung (Modellsatz). Nicht aus echten Prüfungen kopieren.',
      o.style,
      'Niveau: ' + lv + '. Wortschatz, Grammatik, Textlänge und Schwierigkeit genau wie in der echten Prüfung ' + lv + '.',
      'Thema: ' + (topic && topic.trim() ? topic.trim() : 'frei wählen, typisch für die Prüfung (Alltag, Arbeit, Wohnen, Freizeit, Gesundheit, Behörden, Medien)') + '.',
      DIFF_DE[(opt || {}).diff] || 'SCHWIERIGKEIT: genau wie in der echten Prüfung.',
      '',
      'Erstelle ' + (teile.length > 1 ? 'diese Teile, jeden mit eigenem ###TEIL###-Block:' : 'diesen Teil:')
    ];
    teile.forEach(function (t) {
      lines.push('- ' + t.name + ' (TYP ' + t.typ + ', genau ' + t.n + ' Aufgaben, ca. ' + t.min + ' Minuten): ' + t.de);
    });
    lines.push('', 'Die Lösungen sollen gut verteilt sein (nicht immer A, nicht immer R). Ablenker (falsche Optionen) müssen plausibel sein, wie in der echten Prüfung.', '');
    lines = lines.concat(TYP_RULES, '', FORMAT_RULES, '',
      'SELBSTKONTROLLE (still, nicht ausgeben): Prüfe, dass jede LOESUNG eindeutig richtig ist, jeder BELEG wörtlich im Text steht, die Anzahl der Aufgaben stimmt und das Format genau eingehalten ist.',
      '', 'Format:', template(false));
    return lines.join('\n');
  }

  // Luyện đọc tự do: bài của người dùng (dán vào) hoặc AI tự viết theo chủ đề. Không chọn dạng đề.
  var LENGTHS = { ngan: 150, vua: 300, dai: 500 };
  function promptFree(lv, text, topic, len, opt) {
    opt = opt || {};
    var kind = { RF: 'alle vom TYP RF', MC: 'alle vom TYP MC (A/B/C)' }[opt.kind] || 'gemischt RF und MC (A/B/C)', words = LENGTHS[len] || LENGTHS.vua;
    var own = text && text.trim();
    var lines = [
      'Du bist mein Deutschlehrer und Muttersprachler. Ich lerne Deutsch auf Niveau ' + lv + '.',
      'Aufgabe (reine Textaufgabe): Erstelle eine Leseübung zum Leseverständnis und Wortschatz.',
      ''
    ].concat(LV.lines(lv), own ? ['- Das Niveau gilt für Fragen und Wortschatzliste. Meinen Text veränderst du nicht, auch wenn er schwerer ist.', ''] : ['']);
    if (own) {
      lines.push('Verwende GENAU diesen Text als einzigen TEXT (ID 1), Wort für Wort, nicht verändern, nicht kürzen:', '<<<', own.trim(), '>>>');
    } else {
      lines.push('Schreibe zuerst einen neuen, natürlichen Text (ca. ' + words + ' Wörter) als einzigen TEXT (ID 1) mit einem passenden TITEL.',
        'Thema: ' + (topic && topic.trim() ? topic.trim() : 'eine echte Alltagssituation in Deutschland (Wohnung, Arbeit, Einkaufen, Behörde, Arzt, Freunde …)') + '.',
        'Schreibe so, wie Muttersprachler wirklich schreiben (E-Mail, Artikel, Blog oder Nachricht).');
    }
    lines.push('',
      'Dann: genau ' + (opt.count || 6) + ' Verständnisaufgaben, ' + kind + ', in der Reihenfolge des Textes. ' + (DIFF_DE[opt.diff] ? DIFF_DE[opt.diff] + ' ' : '') + ' NAME des Teils: Leseübung.',
      'Zum Schluss ###WORTSCHATZ###: 8 bis 12 wichtige Wörter aus dem Text, die für Niveau ' + lv + ' nützlich sind, je eine Zeile: Grundform (Nomen mit Artikel und Plural, Verben im Infinitiv) | vietnamesische Bedeutung im Text.',
      '');
    lines = lines.concat(TYP_RULES.slice(0, 4), '', FORMAT_RULES, '- PRUEFUNG: frei',
      '',
      'SELBSTKONTROLLE (still, nicht ausgeben): Prüfe, dass jede LOESUNG eindeutig richtig ist und jeder BELEG wörtlich im Text steht.',
      '', 'Format:', template(true));
    return lines.join('\n');
  }

  // ---------- Bộ tách kết quả AI ----------
  var BLOCKS = ['LESEN', 'TEIL', 'TEXT', 'OPTIONEN', 'FRAGE', 'WORTSCHATZ', 'ENDE'];
  var KEYS = {
    LESEN: ['TITEL', 'PRUEFUNG', 'NIVEAU'],
    TEIL: ['NAME', 'AUFGABE'],
    TEXT: ['ID', 'TITEL', 'INHALT'],
    FRAGE: ['NR', 'TYP', 'TEXT', 'FRAGE', 'A', 'B', 'C', 'D', 'LOESUNG', 'BELEG', 'ERKLAERUNG']
  };
  function keyOf(k) {
    return String(k).toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/[^A-Z]/g, '');
  }
  function clean(s) { return String(s == null ? '' : s).trim(); }
  function dash(s) { s = clean(s); return /^[-–—]$/.test(s) ? '' : s; }

  function parse(text) {
    text = String(text || '').replace(/\r/g, '').replace(/\\#/g, '#').replace(/\*\*/g, '').replace(/ /g, ' ')
      .replace(/(#{2,}\s*(?:LESEN|TEIL|TEXT|OPTIONEN|FRAGE|WORTSCHATZ|ENDE)\s*#{2,})/gi, '\n$1\n');
    var out = { title: '', exam: '', level: '', sections: [], words: [] };
    if (/^\s*Du bist (erfahrene\/r Prüfungsautor|mein Deutschlehrer)[\s\S]*SELBSTKONTROLLE/.test(text)) { out.problems = ['Đây là prompt, chưa phải câu trả lời của AI. Hãy gửi prompt cho AI trước.']; return out; }
    var sec = null, cur = null, kind = null, lastKey = null, started = false;
    function section() {
      if (!sec) { sec = { name: '', task: '', texts: [], options: [], questions: [] }; out.sections.push(sec); }
      return sec;
    }
    function close() {
      if (!cur) return;
      if (kind === 'TEXT') {
        cur.body = (cur.INHALT || '').replace(/\n{3,}/g, '\n\n').trim();
        section().texts.push({ id: clean(cur.ID) || String(section().texts.length + 1), title: dash(cur.TITEL), body: cur.body });
      } else if (kind === 'FRAGE') {
        section().questions.push(cur);
      }
      cur = null; lastKey = null;
    }
    text.split('\n').forEach(function (raw) {
      if (/^\s*```/.test(raw)) return; // khung code của AI
      var line = raw.replace(/^\s*[-*•>]\s+(?=[A-Za-zÄÖÜ]+:)/, '');
      var mk = line.match(/^\s*#{2,}\s*([A-Za-z]+)\s*#{2,}\s*$/);
      if (mk && BLOCKS.indexOf(mk[1].toUpperCase()) >= 0) {
        var b = mk[1].toUpperCase();
        close();
        if (b === 'ENDE') { kind = null; return; }
        started = true;
        kind = b;
        if (b === 'TEIL') { sec = { name: '', task: '', texts: [], options: [], questions: [] }; out.sections.push(sec); cur = {}; return; }
        cur = (b === 'TEXT' || b === 'FRAGE') ? {} : null;
        if (b === 'LESEN') cur = {};
        return;
      }
      if (!started || !kind) return;
      if (kind === 'OPTIONEN') {
        var om = line.match(/^\s*\(?([A-Oa-o]|\d{1,2})[).:]\s+(.+)$/);
        if (om) section().options.push({ id: om[1].toLowerCase(), text: om[2].trim() });
        else if (line.trim() && section().options.length) section().options[section().options.length - 1].text += ' ' + line.trim();
        return;
      }
      if (kind === 'WORTSCHATZ') {
        var t = line.trim().replace(/^\d+[.)]\s*/, '');
        if (!t) return;
        var cut = t.indexOf('|');
        var w = cut >= 0 ? t.slice(0, cut).trim() : t, m = cut >= 0 ? t.slice(cut + 1).trim() : '';
        if (w && !/^\(/.test(w)) out.words.push({ word: w, meaning: m });
        return;
      }
      var km = line.match(/^\s*([A-Za-zÄÖÜäöü]{1,12}):\s?(.*)$/);
      var allowed = KEYS[kind] || [];
      if (kind === 'FRAGE' && !km) {
        var fo = line.match(/^\s*\(?([A-Da-d])[).]\s+(.+)$/);
        if (fo) { lastKey = fo[1].toUpperCase(); cur[lastKey] = clean(fo[2]); return; }
      }
      if (km && allowed.indexOf(keyOf(km[1])) >= 0 && !(kind === 'TEXT' && lastKey === 'INHALT')) {
        lastKey = keyOf(km[1]);
        var v = km[2];
        if (kind === 'LESEN') { out[{ TITEL: 'title', PRUEFUNG: 'exam', NIVEAU: 'level' }[lastKey]] = clean(v); return; }
        if (kind === 'TEIL') { if (lastKey === 'NAME') sec.name = clean(v); else sec.task = clean(v); return; }
        cur[lastKey] = lastKey === 'INHALT' ? v.replace(/\s+$/, '') : clean(v);
        return;
      }
      if (!lastKey) return;
      if (kind === 'TEXT' && lastKey === 'INHALT') { cur.INHALT = (cur.INHALT ? cur.INHALT + '\n' : '') + line.replace(/\s+$/, ''); return; }
      if (!line.trim()) return;
      if (kind === 'LESEN') return;
      if (kind === 'TEIL') { if (lastKey === 'AUFGABE') sec.task += ' ' + line.trim(); return; }
      cur[lastKey] = (cur[lastKey] ? cur[lastKey] + ' ' : '') + line.trim();
    });
    close();
    // Chuẩn hoá câu hỏi + kiểm tra.
    var nr = 0;
    out.sections = out.sections.filter(function (s) { return s.texts.length || s.questions.length; });
    out.sections.forEach(function (s, si) {
      if (!s.name) s.name = out.sections.length > 1 ? 'Teil ' + (si + 1) : '';
      s.questions = s.questions.map(function (q) { nr++; return normQuestion(q, s, nr); });
    });
    out.problems = check(out);
    return out;
  }

  function normQuestion(q, s, nr) {
    var typ = keyOf(q.TYP || '');
    if (typ === 'LS') typ = 'ZU';
    if (!TYPES[typ]) typ = q.A && q.B ? 'MC' : (s.options.length ? 'ZU' : 'RF');
    var o = { nr: clean(q.NR) || String(nr), typ: typ, text: clean(q.TEXT), q: clean(q.FRAGE), options: [],
      answer: '', evidence: dash(q.BELEG).replace(/^["„“'»«]+|["“”'»«]+$/g, ''), explain: clean(q.ERKLAERUNG), problems: [] };
    var raw = clean(q.LOESUNG);
    if (typ === 'RF') {
      o.options = [{ id: 'R', text: 'Richtig' }, { id: 'F', text: 'Falsch' }];
      o.answer = /^(r|richtig|true|đúng|\+)/i.test(raw) ? 'R' : /^(f|falsch|false|sai|-|–)/i.test(raw) ? 'F' : '';
    } else if (typ === 'JN') {
      o.options = [{ id: 'J', text: 'Ja' }, { id: 'N', text: 'Nein' }];
      o.answer = /^(j|ja|yes)/i.test(raw) ? 'J' : /^(n|nein|no)/i.test(raw) ? 'N' : '';
    } else if (typ === 'MC') {
      ['A', 'B', 'C', 'D'].forEach(function (k) { if (dash(q[k])) o.options.push({ id: k, text: dash(q[k]) }); });
      var m = raw.match(/^\(?([A-Da-d])\b/);
      o.answer = m ? m[1].toUpperCase() : '';
    } else if (typ === 'ZU') {
      var pool = s.options.length ? s.options.map(function (x) { return { id: x.id, text: x.text }; })
        : s.texts.filter(function (t) { return t.id !== '0'; }).map(function (t) { return { id: t.id.toLowerCase(), text: t.title || firstWords(t.body, 8) }; });
      o.options = pool;
      var mz = raw.match(/^\(?([A-Za-z]|\d{1,2})\b/);
      var a = mz ? mz[1].toLowerCase() : '';
      if (/^(x|0|keine|kein|không)/i.test(raw) && !(a && a !== 'x' && a !== '0' && pool.some(function (p) { return p.id === a; }))) a = 'x';
      o.answer = a;
    } else {
      o.answer = raw.replace(/^["„“']+|["“”']+$/g, '');
    }
    return o;
  }
  function firstWords(s, n) {
    var w = String(s || '').replace(/\s+/g, ' ').trim().split(' ');
    return w.slice(0, n).join(' ') + (w.length > n ? '…' : '');
  }

  // Câu nào có thể chọn "x = không có" (ghép nối có đáp án X hoặc phần được khai báo có).
  function hasNone(s) {
    return s.questions.some(function (q) { return q.typ === 'ZU' && q.answer === 'x'; });
  }

  // ---------- Kiểm tra: đáp án hợp lệ + câu bằng chứng có thật trong bài ----------
  function norm(s) {
    return String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[^0-9a-zäöüà-ỹ]+/gi, ' ').replace(/\s+/g, ' ').trim();
  }
  function sentences(body) {
    return String(body || '').replace(/([.!?…:;])\s+/g, '$1\n').split(/\s*\n\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  // Trả về true nếu câu bằng chứng nằm trong bài (cho phép AI sửa nhẹ: ≥ 80% từ khớp trong 1–2 câu liền nhau).
  function findEvidence(ev, texts) {
    var e = norm(ev);
    if (!e) return false;
    var all = texts.map(function (t) { return norm((t.title || '') + ' ' + t.body); }).join(' | ');
    if (all.indexOf(e) >= 0) return true;
    var toks = e.split(' ').filter(function (w) { return w.length > 2; });
    if (toks.length < 3) return false;
    var ok = false;
    texts.forEach(function (t) {
      var ss = sentences(t.body).map(norm);
      for (var i = 0; i < ss.length && !ok; i++) {
        var win = ' ' + ss[i] + ' ' + (ss[i + 1] || '') + ' ';
        var hit = toks.filter(function (w) { return win.indexOf(' ' + w + ' ') >= 0; }).length;
        if (hit / toks.length >= 0.8) ok = true;
      }
    });
    return ok;
  }
  function needsEvidence(q, s) {
    if (q.typ === 'LW') return false;
    if (q.typ === 'ZU' && q.answer === 'x') return false; // "không có" thì không có câu để trích
    if (/^(lücke|luecke|§)/i.test(q.q) || /^\(?\d{1,2}\)?$/.test(q.q)) return false; // chỗ trống / điều khoản: không cần trích dẫn
    if (q.typ === 'MC' && !q.evidence && /lücke/i.test(s.task)) return false;
    return true;
  }
  function check(out) {
    var probs = [];
    if (!out.sections.length) { probs.push('Không tìm thấy khối ###TEXT### / ###FRAGE### nào.'); return probs; }
    out.sections.forEach(function (s) {
      if (!s.texts.length) probs.push((s.name || 'Bài') + ': thiếu bài đọc (###TEXT###).');
      if (!s.questions.length) probs.push((s.name || 'Bài') + ': chưa có câu hỏi (###FRAGE###).');
      s.questions.forEach(function (q) {
        if (q.typ === 'MC' && q.options.length < 2) q.problems.push('thiếu lựa chọn A/B/C');
        if (q.typ === 'ZU' && !q.options.length) q.problems.push('thiếu danh sách để ghép');
        if (!q.answer) q.problems.push('thiếu đáp án (LOESUNG)');
        else if (q.typ === 'MC' && !q.options.some(function (o) { return o.id === q.answer; })) q.problems.push('đáp án không có trong A/B/C');
        else if (q.typ === 'ZU' && q.answer !== 'x' && !q.options.some(function (o) { return o.id === q.answer; })) q.problems.push('đáp án không có trong danh sách ghép');
        q.verified = !needsEvidence(q, s) || findEvidence(q.evidence, s.texts);
        if (q.problems.length) probs.push('Câu ' + q.nr + ': ' + q.problems.join(', ') + '.');
      });
    });
    return probs;
  }

  // ---------- Chấm ----------
  function same(a, b) { return norm(a) === norm(b); }
  function isRight(q, given) {
    if (given == null || given === '') return false;
    if (q.typ === 'LW') return String(q.answer).split('/').some(function (a) { return a.trim() && same(a, given); });
    return String(given).toLowerCase() === String(q.answer).toLowerCase();
  }
  // Điểm chỉ tính câu hợp lệ + có bằng chứng thật trong bài.
  function score(data, answers) {
    var r = { right: 0, total: 0, skipped: 0, byType: {} };
    data.sections.forEach(function (s) {
      s.questions.forEach(function (q) {
        if (q.problems.length || !q.verified) { r.skipped++; return; }
        var t = r.byType[q.typ] || (r.byType[q.typ] = { right: 0, total: 0 });
        r.total++; t.total++;
        if (isRight(q, answers[q.nr])) { r.right++; t.right++; }
      });
    });
    r.pct = r.total ? Math.round(r.right / r.total * 100) : 0;
    return r;
  }

  var api = {
    TYPES: TYPES, ORGS: ORGS, LEVELS: LEVELS, LENGTHS: LENGTHS, DIFFS: DIFFS, COUNTS: COUNTS, FREE_KINDS: FREE_KINDS,
    level: level, promptExam: promptExam, promptFree: promptFree,
    parse: parse, findEvidence: findEvidence, sentences: sentences, norm: norm, isRight: isRight, score: score, hasNone: hasNone
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWLesen = api;
})(typeof window !== 'undefined' ? window : globalThis);
