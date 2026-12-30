// Trình độ A1–C2 cho mọi prompt AI: mỗi trình độ có mô tả riêng về câu, ngữ pháp, từ vựng và chủ đề.
// C1, C2 đã soạn sẵn nhưng chưa mở. Muốn mở: thêm vào OPEN.
(function (root) {
  'use strict';
  var ALL = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], OPEN = ['A1', 'A2', 'B1', 'B2'], DEF = 'A1';
  // max: số từ tối đa của câu ví dụ · vi: độ dài câu tiếng Việt để dịch · gr: ngữ pháp được dùng · wo: từ vựng · th: chủ đề
  var P = {
    A1: { max: 7, vi: '4 bis 8', gr: 'nur Hauptsätze und einfache Fragen im Präsens, Modalverben, Nominativ und Akkusativ, Imperativ; Perfekt nur bei sehr häufigen Verben; KEINE Nebensätze, kein Passiv, kein Konjunktiv II außer „möchte“ und „hätte gern“',
      wo: 'nur die häufigsten Alltagswörter (Wortliste A1)', th: 'sich vorstellen, Familie, Wohnung, Essen, Einkaufen, Uhrzeit, Wege, einfache Termine' },
    A2: { max: 9, vi: '5 bis 10', gr: 'Präsens, Perfekt, Präteritum von sein/haben und Modalverben, Dativ, Wechselpräpositionen, trennbare und reflexive Verben, Nebensätze nur mit weil, dass, wenn; kein Passiv, kein Genitiv',
      wo: 'häufige Alltagswörter (bis Wortliste A2)', th: 'Arbeit, Arzt, Wohnungssuche, Reisen, Freizeit, Verabredungen, kurze Nachrichten' },
    B1: { max: 11, vi: '6 bis 12', gr: 'alle Zeiten außer Futur II, Nebensätze (obwohl, damit, während, bevor), Relativsätze, Infinitiv mit zu, Konjunktiv II für Wünsche und höfliche Bitten, einfaches Passiv, Genitiv',
      wo: 'Alltagswortschatz bis B1', th: 'Beruf, Behörden, Gesundheit, Medien, Meinungen, Erfahrungen und Pläne' },
    B2: { max: 15, vi: '9 bis 16', gr: 'das ganze Passiv, Konjunktiv II der Vergangenheit, zweiteilige Konnektoren, Partizipien als Attribut, Nomen-Verb-Verbindungen, indirekte Rede; Sätze mit mehreren Satzteilen sind erwünscht',
      wo: 'auch abstrakter und beruflicher Wortschatz bis B2', th: 'Arbeitswelt, Besprechungen, Beschwerden, Gesellschaft, Umwelt, Vor- und Nachteile' },
    C1: { max: 20, vi: '12 bis 22', gr: 'komplexe Satzgefüge, Nominalstil, erweiterte Partizipialattribute, Konjunktiv I, Passiversatzformen, feine Unterschiede bei Modalverben und Modalpartikeln',
      wo: 'gehobener, präziser Wortschatz bis C1, feste Wendungen und Redewendungen', th: 'Wissenschaft, Politik, Wirtschaft, Fachgespräche, Vorträge, formelle Schreiben' },
    C2: { max: 24, vi: '14 bis 26', gr: 'das volle Spektrum der Sprache mit Stilebenen, Ironie, Nuancen und seltenen Strukturen, immer idiomatisch wie bei gebildeten Muttersprachlern',
      wo: 'sehr differenzierter Wortschatz, Synonyme mit feinen Unterschieden, Fachsprache, Redewendungen', th: 'anspruchsvolle Debatten, Literatur, Recht, Verhandlungen, Kommentare' }
  };
  function ok(lv) { return P[lv] ? lv : 'B1'; }
  function of(lv) { return P[ok(lv)]; }
  function isOpen(lv) { return OPEN.indexOf(lv) >= 0; }
  // Các dòng mô tả trình độ, dùng chung cho mọi prompt.
  function lines(lv) {
    lv = ok(lv); var p = P[lv];
    return ['MEIN NIVEAU: ' + lv + ' (GER). Halte dich genau daran, nicht schwerer und nicht deutlich leichter:',
      '- Grammatik: ' + p.gr + '.', '- Wortschatz: ' + p.wo + '.', '- Typische Situationen: ' + p.th + '.'];
  }
  var api = { ALL: ALL, OPEN: OPEN, DEF: DEF, ok: ok, of: of, isOpen: isOpen, lines: lines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TWLevelCore = api;
})(typeof window !== 'undefined' ? window : this);
