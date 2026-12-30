// Luyện nói: tiêu chí chấm theo Goethe, prompt giám khảo, tách kết quả AI, tính điểm và thống kê tiến bộ.
// Không gọi AI: người dùng copy prompt (kèm file ghi âm) sang Gemini rồi dán kết quả về.
(function (root) {
  'use strict';
  var D = (typeof module !== 'undefined' && module.exports) ? require('./sprechen-data.js') : root.TWSprechenData;

  var CODES = {
    KONJ: 'Chia động từ', ART: 'Mạo từ / giống', KAS: 'Cách (Akk/Dat)', PRAEP: 'Giới từ', POS: 'Vị trí động từ / trật tự từ',
    ZEIT: 'Thì (Perfekt, trợ động từ)', TRENN: 'Động từ tách', WAHL: 'Chọn từ', AUS: 'Phát âm', ANDERE: 'Khác'
  };
  var GRADE_PTS = { A: 100, B: 75, C: 50, D: 25, E: 0 };
  var PASS = 60;

  // Mô tả bậc A–E. B1: theo bảng "Bewertungskriterien Sprechen" của Goethe-Zertifikat B1 (Modellsatz, Prüferblätter).
  var DESC = {
    ERF_B1T1: 'Sprachfunktionen (Vorschlag, Zustimmung, Ablehnung …), Inhalt, Umfang. A: in Inhalt und Umfang angemessen behandelt · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: Gesprächsanteil nicht bewertbar.',
    INT: 'Das Gespräch beginnen, in Gang halten, beenden; Reaktionsfähigkeit. A: angemessen · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: nicht bewertbar.',
    WORT: 'Register (situations- und partneradäquat), Spektrum (differenziert … kaum vorhanden), Beherrschung (A: vereinzelte Fehlgriffe beeinträchtigen das Verständnis nicht · B: mehrere Fehlgriffe beeinträchtigen das Verständnis nicht · C: … teilweise · D: … erheblich · E: Äußerung größtenteils unverständlich).',
    STRUK: 'Spektrum (differenziert … kaum vorhanden), Beherrschung von Morphologie und Syntax (A: vereinzelte Fehlgriffe stören nicht · B: mehrere Fehlgriffe stören nicht · C: … stören teilweise · D: … stören erheblich · E: größtenteils unverständlich).',
    ERF_B1T2: 'Vollständigkeit, Inhalt, Umfang der Präsentation. A: alle 5 Folien in Inhalt und Umfang angemessen behandelt · B: 3–4 Folien angemessen · C: 2 Folien angemessen oder alle Folien zu knapp · D: 1 Folie angemessen · E: Präsentation nicht bewertbar.',
    KOH: 'Verknüpfung von Sätzen und Satzteilen, nachvollziehbarer Gedankengang. A: angemessen · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: nicht bewertbar.',
    ERF_B1T3: 'Sprachfunktionen (Rückmeldung geben, Frage stellen, Frage beantworten), Inhalt, Umfang. A: angemessen behandelt · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: nicht bewertbar.',
    AUS: 'Satzmelodie, Wortakzent, einzelne Laute. A: keine auffälligen Abweichungen · B: wahrnehmbare Abweichungen beeinträchtigen das Verständnis nicht · C: Abweichungen beeinträchtigen das Verständnis stellenweise · D: … erheblich · E: nicht mehr verständlich.',
    ERF_A: 'Aufgabe erfüllt? Alle Punkte/Karten bearbeitet, inhaltlich passend. Goethe-Prinzip: volle Punktzahl = Aufgabe voll erfüllt und verständlich (A), halbe Punktzahl = wegen sprachlicher oder inhaltlicher Mängel nur teilweise erfüllt (C), 0 Punkte = nicht erfüllt und/oder unverständlich (E). B und D für Zwischenstufen.',
    REAL_A1: 'Auf Niveau A1: einfache, vertraute Wörter und Sätze (Person, Uhrzeit, Dinge, Alltag), Verb richtig konjugiert und an Position 2, Artikel. Kleine Fehler, die den Sinn nicht verändern, sind auf A1 akzeptabel. A: verständlich, kaum Fehler · C: mehrere Fehler, aber verständlich · E: unverständlich.',
    WORT_A2: 'Wortschatz auf Niveau A2: Spektrum und Beherrschung, passend zur Situation, ausreichend für alle Punkte; kleine Fehler nur akzeptabel, wenn sie das Verständnis nicht behindern. A: passend und abwechslungsreich, vereinzelte Fehler · B: überwiegend passend · C: begrenzt, Fehler behindern stellenweise · D: sehr begrenzt · E: größtenteils unverständlich.',
    STRUK_A2: 'Strukturen auf Niveau A2: Verbkonjugation (Präsens, Perfekt), Verbposition und Grundwortstellung, weil/wenn/dass, Modalverben; kleine Fehler nur akzeptabel, wenn sie das Verständnis nicht behindern. A: wenige Fehler, die nicht stören · B: mehrere Fehler, die nicht stören · C: Fehler stören teilweise · D: Fehler stören erheblich · E: größtenteils unverständlich.',
    INT_A2: 'Interaktion und Register: Gespräch beginnen, in Gang halten, beenden; flexibel reagieren (fragen, zustimmen/ablehnen, Alternativen anbieten); richtige Anrede du/Sie je nach Situation und Partner. A: angemessen · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: Gesprächsanteil nicht bewertbar.',
    INT_B1T3: 'Interaktion in Teil 3: auf die Präsentation des Partners eingehen, Rückmeldung geben, Frage stellen, auf Fragen reagieren; passendes Register (du/Sie). A: angemessen · B: überwiegend angemessen · C: teilweise angemessen · D: kaum angemessen · E: nicht bewertbar.'
  };
  // Gợi ý tiếng Việt: giám khảo nhìn vào đâu ở từng tiêu chí (hiện ở màn luyện).
  var HINT = {
    ERF: 'Làm đúng và đủ nhiệm vụ: đủ ý trên thẻ/slide, đúng chức năng (hỏi, đề xuất, đồng ý/từ chối, nêu ý kiến). Mức E ở tiêu chí này thì cả phần 0 điểm.',
    REAL: 'Từ và câu đơn giản quen thuộc, chia động từ đúng, động từ ở vị trí 2. Lỗi nhỏ không làm sai ý vẫn chấp nhận.',
    INT: 'Mở lời, giữ và kết thúc cuộc nói chuyện, phản ứng với bạn cùng thi, hỏi lại, dùng đúng du/Sie.',
    WORT: 'Từ vựng phong phú, đúng tình huống; lỗi dùng từ không làm người nghe hiểu sai.',
    STRUK: 'Ngữ pháp đa dạng và chính xác: chia động từ, thì, vị trí động từ, câu phụ weil/dass/wenn/obwohl.',
    KOH: 'Nói mạch lạc, có từ nối (zuerst, außerdem, deshalb, einerseits … andererseits), nhịp nói liền.',
    AUS: 'Ngữ điệu câu, trọng âm từ, từng âm (ü, ö, ch, r) không làm người nghe khó hiểu. Chỉ chấm được khi gửi file ghi âm.'
  };
  function c(k, g, de, vi, desc, main) { return { k: k, g: g, de: de, vi: vi, desc: desc, main: !!main, hint: HINT[k.replace(/^T\d/, '')] || '' }; }
  var CRIT = {
    A1: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('REAL', 1, 'Sprache (Wortschatz und Strukturen)', 'Từ vựng & câu cơ bản', DESC.REAL_A1), c('AUS', 1, 'Aussprache / Verständlichkeit', 'Phát âm, dễ hiểu', DESC.AUS)],
    A2: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT_A2), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK_A2), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    A2i: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('INT', 1, 'Interaktion und Register', 'Tương tác & du/Sie', DESC.INT_A2), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT_A2), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK_A2), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T1: [c('ERF', 1, 'Erfüllung', 'Hoàn thành nhiệm vụ', DESC.ERF_B1T1, true), c('INT', 1, 'Interaktion', 'Tương tác', DESC.INT), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T2: [c('ERF', 1, 'Erfüllung', 'Hoàn thành nhiệm vụ (5 slide)', DESC.ERF_B1T2, true), c('KOH', 1, 'Kohärenz', 'Mạch lạc', DESC.KOH), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T3: [c('ERF', 1, 'Erfüllung', 'Phản hồi, hỏi, trả lời', DESC.ERF_B1T3, true), c('INT', 1, 'Interaktion', 'Tương tác', DESC.INT_B1T3), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1ALL: [
      c('T1ERF', 1, 'Teil 1 Erfüllung', 'Phần 1 · Hoàn thành nhiệm vụ', DESC.ERF_B1T1, true), c('T1INT', 1, 'Teil 1 Interaktion', 'Phần 1 · Tương tác', DESC.INT),
      c('T1WORT', 1, 'Teil 1 Wortschatz', 'Phần 1 · Từ vựng', DESC.WORT), c('T1STRUK', 1, 'Teil 1 Strukturen', 'Phần 1 · Ngữ pháp', DESC.STRUK),
      c('T2ERF', 2, 'Teil 2 Erfüllung', 'Phần 2 · Đủ 5 slide', DESC.ERF_B1T2, true), c('T2KOH', 2, 'Teil 2 Kohärenz', 'Phần 2 · Mạch lạc', DESC.KOH),
      c('T2WORT', 2, 'Teil 2 Wortschatz', 'Phần 2 · Từ vựng', DESC.WORT), c('T2STRUK', 2, 'Teil 2 Strukturen', 'Phần 2 · Ngữ pháp', DESC.STRUK),
      c('T3ERF', 3, 'Teil 3 Erfüllung', 'Phần 3 · Phản hồi, hỏi, trả lời', DESC.ERF_B1T3, true), c('T3INT', 3, 'Teil 3 Interaktion', 'Phần 3 · Tương tác', DESC.INT_B1T3),
      c('AUS', 0, 'Aussprache', 'Phát âm (cả bài)', DESC.AUS)
    ]
  };
  // Thang điểm và trọng tâm giám khảo theo trình độ (Goethe). A1: Sprechen tối đa 15 điểm (Teil 1: 3, Teil 2: 6, Teil 3: 6).
  // A2: tối đa 25 điểm, cần ≥ 15/25. B1: mô-đun Sprechen 100 điểm, đạt ≥ 60. Phần làm quen đầu giờ không chấm điểm.
  var LEVEL = {
    A1: { max: 15, step: 0.5, passNote: 'Start Deutsch 1: Sprechen tối đa 15 điểm (Teil 1: 3, Teil 2: 6, Teil 3: 6)',
      de: 'Start Deutsch 1, Sprechen: maximal 15 Punkte (Teil 1: 3, Teil 2: 6, Teil 3: 6). Pro Aufgabe: volle Punktzahl = Aufgabe voll erfüllt und verständlich, halbe Punktzahl = wegen sprachlicher oder inhaltlicher Mängel nur teilweise erfüllt, 0 Punkte = nicht erfüllt und/oder unverständlich.',
      focus: 'Genug Grundinhalt, einfache Wörter und Sätze verständlich, richtige Kerninformation bzw. passende Bitte/Frage.' },
    A2: { max: 25, step: 1, passNote: 'Goethe A2: Sprechen tối đa 25 điểm, cần ≥ 15/25',
      de: 'Goethe-Zertifikat A2, Sprechen: maximal 25 Punkte; bestanden nur mit mindestens 15 von 25 Punkten. Das einführende Kennenlerngespräch wird nicht bewertet.',
      focus: 'Aufgabe erfüllt, Gespräch aufrechterhalten und gemeinsam planen, richtige Anrede du/Sie, Perfekt und Grundwortstellung, Aussprache behindert das Verständnis nicht.' },
    B1: { max: 100, step: 1, passNote: 'Goethe B1: mô-đun Sprechen 100 điểm, đạt ≥ 60',
      de: 'Goethe-Zertifikat B1, Modul Sprechen: maximal 100 Punkte, bestanden ab 60 Punkten. Das Einführungsgespräch wird nicht bewertet. Aussprache wird für die gesamte Leistung bewertet.',
      focus: 'Alle Punkte bzw. alle 5 Folien behandelt, Planen/Präsentieren/Rückmeldung mit passenden Redemitteln, Konnektoren und klare Struktur, Wortschatz und Strukturen auf B1-Niveau, flexible Interaktion.' }
  };
  // Điểm theo thang đề thi. Bài thi thử đủ các Teil: thang cả bài. Một Teil riêng: chỉ A1 có mức điểm từng Teil đã đối chiếu, còn lại chỉ hiện %.
  var TEIL_MAX = { A1: { 'Teil 1': 3, 'Teil 2': 6, 'Teil 3': 6 } };
  function examPoints(n, pct) {
    var p = typeof n === 'number' ? part(n) : n, L = p && LEVEL[p.lv]; if (!L || pct == null) return null;
    var max = p.kind === 'sim' ? L.max : (TEIL_MAX[p.lv] || {})[p.teil]; if (!max) return null;
    return { pts: Math.round(pct / 100 * max / L.step) * L.step, max: max, whole: p.kind === 'sim' };
  }
  var SUPPORT = {
    khung: { vi: 'Có khung câu', sub: 'Khung câu, gợi ý và Redemittel hiện sẵn' },
    tukhoa: { vi: 'Chỉ từ khóa', sub: 'Ẩn khung câu, chỉ giữ thẻ từ khóa' },
    thi: { vi: 'Như thi thật', sub: 'Ẩn hết gợi ý, bấm giờ như phòng thi' }
  };

  function part(n) { return D.PARTS[n - 1] || null; }
  // Gõ chữ / đọc chính tả: không nghe được giọng nên bỏ tiêu chí Phát âm.
  function crit(p, text) { var cs = CRIT[(typeof p === 'number' ? part(p) : p).crit]; return text ? cs.filter(function (x) { return x.k !== 'AUS'; }) : cs; }

  // ---------- Prompt giám khảo ----------
  function prompt(n, opt) {
    opt = opt || {};
    var text = String(opt.text || '').trim();
    var p = opt.part || part(n), cs = crit(p, !!text), L = LEVEL[p.lv]; // opt.part: đề mới do AI soạn
    var lines = [
      'Du bist eine erfahrene, lizenzierte Prüferin des Goethe-Instituts für die Prüfung „' + p.exam + '“, Modul Sprechen (' + p.teil + ').',
      text
        ? 'Aufgabe (reine Textaufgabe): Bewerte meine mündliche Leistung. Unten steht, was ich gesagt habe (von mir aufgeschrieben bzw. diktiert).'
        : 'Aufgabe: Ich schicke dir eine Audioaufnahme (Datei im Anhang). Höre sie genau an, schreibe auf, was ich wirklich gesagt habe (Fehler NICHT korrigieren im Transkript), und bewerte meine mündliche Leistung.',
      'Ich bin Vietnamese/Vietnamesin und bereite mich auf diese Prüfung vor (Niveau ' + p.lv + '). Bewerte genau nach den Anforderungen von ' + p.lv + ', nicht strenger und nicht milder, wie zwei unabhängige Prüfende in der echten Prüfung, die sich auf eine gemeinsame Stufe einigen: streng und fair, nicht zu großzügig, nur Stufen A–E. Schreibe alle Kommentare, Erklärungen und Tipps auf VIETNAMESISCH, einfach und ermutigend.',
      text ? 'Wichtig: Es gibt nur Text (Transkript), keine Audioaufnahme. Bewerte die Aussprache deshalb NICHT.' : 'Wichtig: Bewerte nur, was wirklich in der Aufnahme zu hören ist. Wenn Teile unverständlich sind, schreibe [unverständlich] ins Transkript und berücksichtige das bei Aussprache und Erfüllung.',
      '',
      'PRÜFUNGSREGELN (' + p.exam + '): ' + L.de,
      'Worauf Prüfende auf diesem Niveau besonders achten: ' + L.focus,
      '',
      'AUFGABE DER PRÜFUNG (Teil ' + p.n + ' von 21 in meinem Lernplan: ' + p.de + '):',
      p.task,
      p.cards.length ? 'Karten / Leitpunkte: ' + p.cards.join(' · ') : '',
      'Ziel heute: ' + p.goal + ' Zielzeit: ' + fmtRange(p.target) + '.' + (opt.seconds ? ' Meine Sprechzeit laut App: ' + fmtSec(opt.seconds) + '.' : ''),
      p.partner.length ? 'Gesprächspartner: Die Sätze des Partners/Prüfers liest eine Computerstimme vor (sie können in der Aufnahme zu hören sein). Bewerte NUR meine eigenen Beiträge. Partner-Sätze: ' + p.partner.map(function (s, i) { return (i + 1) + ') ' + s; }).join(' ') : '',
      'Hilfestellung, die ich benutzt habe: ' + ({ khung: 'Satzrahmen und Redemittel (Übungsmodus)', tukhoa: 'nur Stichwörter', thi: 'keine (Prüfungsbedingungen)' })[opt.support || 'khung'] + '.',
      '',
      'BEWERTUNGSKRITERIEN (jeweils Stufe A, B, C, D oder E):'
    ];
    cs.forEach(function (x) { lines.push('- ' + x.de + ': ' + x.desc); });
    lines.push(
      'Wird „Erfüllung“ mit E bewertet, zählt der ganze Teil 0 Punkte. Eine Stufe pro Kriterium; keine Zwischenstufen wie B+ oder B/C.',
      '',
      'FEHLER: Nenne die wichtigsten Fehler (höchstens 12) mit genau einem Code: ' + Object.keys(CODES).join(', ') + '. KONJ = Verbkonjugation, ART = Artikel/Genus, KAS = Kasus, PRAEP = Präposition, POS = Verbposition/Satzstellung, ZEIT = Zeitform/Hilfsverb, TRENN = trennbares Verb, WAHL = Wortwahl, AUS = Aussprache, ANDERE = sonstiges. Zitiere bei „falsch“ genau, was ich gesagt habe.',
      '',
      text ? 'WAS ICH GESAGT HABE:\n' + text + '\n' : '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck. Jede KRITERIUM-, FEHLER- und REDEMITTEL-Zeile einzeln.',
      '',
      '###SPRECHEN###',
      'TEIL: ' + p.n,
      'TRANSKRIPT: (was ich gesagt habe, unkorrigiert)'
    );
    cs.forEach(function (x) { lines.push('KRITERIUM: ' + x.de + ' | Stufe A-E | kurzer Kommentar auf Vietnamesisch'); });
    lines.push(
      'FEHLER: CODE | falsch (Zitat) | richtig | kurze Erklärung auf Vietnamesisch',
      'STAERKEN: 1–2 Sätze auf Vietnamesisch',
      'TIPPS: 2–3 konkrete Tipps auf Vietnamesisch für den nächsten Versuch',
      'VERBESSERT: meine Antwort als verbesserte Version auf Deutsch (gleicher Inhalt, Niveau ' + p.lv + ', natürlich gesprochen)',
      'REDEMITTEL: nützlicher Ausdruck auf Deutsch | Bedeutung auf Vietnamesisch',
      '###ENDE###'
    );
    return lines.filter(function (l, i, a) { return !(l === '' && a[i - 1] === ''); }).join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function fmtSec(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function fmtRange(t) { return t[0] >= 60 ? fmtSec(t[0]) + '–' + fmtSec(t[1]) + ' Minuten' : t[0] + '–' + t[1] + ' Sekunden'; }

  // ---------- Tách kết quả ----------
  var KEYS = ['TEIL', 'TRANSKRIPT', 'KRITERIUM', 'FEHLER', 'STAERKEN', 'TIPPS', 'VERBESSERT', 'REDEMITTEL'];
  var MULTI = { KRITERIUM: 1, FEHLER: 1, REDEMITTEL: 1 };
  function normKey(k) { return String(k).toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/[^A-Z]/g, ''); }
  function norm(s) { return String(s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, ''); }

  function parse(raw, n, opt) {
    opt = opt || {};
    var out = { part: null, transcript: '', criteria: [], errors: [], strengths: '', tips: '', improved: '', red: [], problems: [] };
    var text = String(raw || '').replace(/\r/g, '').replace(/\\#/g, '#').replace(/\*\*/g, '').replace(/ /g, ' ');
    if (/^\s*Du bist eine erfahrene, lizenzierte Prüferin/.test(text)) { out.problems.push('Đây là prompt, chưa phải câu trả lời của AI. Hãy gửi prompt cho AI trước, rồi copy câu trả lời của AI.'); return out; }
    var s = text.search(/#{2,}\s*SPRECHEN\s*#{2,}/i);
    if (s < 0) { out.problems.push('Không thấy dòng ###SPRECHEN### trong kết quả AI.'); return out; }
    text = text.slice(s).replace(/#{2,}\s*SPRECHEN\s*#{2,}/i, '');
    var e = text.search(/#{2,}\s*ENDE\s*#{2,}/i);
    if (e >= 0) text = text.slice(0, e);
    var keyRe = new RegExp('^\\s*(?:[-*•]\\s*)?(' + KEYS.concat(['STÄRKEN']).join('|') + ')\\s*:\\s*(.*)$', 'i');
    var cur = null, last = null;
    text.split('\n').forEach(function (line) {
      if (/^\s*```/.test(line)) return;
      var m = line.match(keyRe);
      if (m) {
        var k = normKey(m[1]);
        var v = m[2].trim();
        if (MULTI[k]) { var arr = out['_' + k] = out['_' + k] || []; arr.push(v); cur = k; last = arr; }
        else { out['_' + k] = v; cur = k; last = null; }
        return;
      }
      var t = line.replace(/^\s*[-*•]\s+/, '').trim();
      if (!t || !cur) return;
      if (last) last[last.length - 1] += ' ' + t; else out['_' + cur] = (out['_' + cur] ? out['_' + cur] + '\n' : '') + t;
    });
    out.part = parseInt(out._TEIL, 10) || null;
    out.transcript = clean(out._TRANSKRIPT);
    out.strengths = clean(out._STAERKEN);
    out.tips = clean(out._TIPPS);
    out.improved = clean(out._VERBESSERT);
    var p = part(n || out.part);
    if (!p) { out.problems.push('Không rõ phần số mấy.'); return finish(out); }
    if (out.part && n && out.part !== n) out.problems.push('Kết quả AI ghi phần ' + out.part + ', bạn đang ở phần ' + n + '. App vẫn lưu vào phần ' + n + '.');
    var cs = crit(p, !!opt.text), seen = {};
    (out._KRITERIUM || []).forEach(function (line) {
      var f = line.split('|').map(function (x) { return x.trim(); });
      var g = (f[1] || '').toUpperCase().match(/\b([A-E])\b/) || (f[1] || '').toUpperCase().match(/^([A-E])/);
      var cdef = matchCrit(cs, f[0]);
      if (!cdef || !g || seen[cdef.k]) return;
      seen[cdef.k] = 1;
      out.criteria.push({ k: cdef.k, grade: g[1], note: f.slice(2).join(' | ') });
    });
    cs.forEach(function (x) { if (!seen[x.k]) out.problems.push('Thiếu tiêu chí: ' + x.de); });
    (out._FEHLER || []).forEach(function (line) {
      var f = line.split('|').map(function (x) { return x.trim(); });
      if (f.length < 3) return;
      var code = normKey(f[0]);
      if (!CODES[code]) code = 'ANDERE';
      var wrong = stripQ(f[1]);
      if (!wrong || wrong === '-') return;
      out.errors.push({ code: code, wrong: wrong.slice(0, 600), correct: stripQ(f[2]).slice(0, 600), note: f.slice(3).join(' | ').slice(0, 1000) });
    });
    (out._REDEMITTEL || []).forEach(function (line) {
      var f = line.split('|').map(function (x) { return x.trim(); });
      if (f[0] && f[0] !== '-') out.red.push([stripQ(f[0]), f.slice(1).join(' | ')]);
    });
    if (!out.criteria.length) out.problems.push('Không đọc được điểm tiêu chí nào (dòng KRITERIUM).');
    return finish(out);
  }
  function finish(o) { Object.keys(o).forEach(function (k) { if (k.charAt(0) === '_') delete o[k]; }); return o; }
  function clean(v) { v = String(v || '').trim(); return /^\(.*\)$/.test(v) && v.length < 60 ? '' : v; }
  function stripQ(s) { return String(s || '').trim().replace(/^[„"“'»«]+|[“"”'»«]+$/g, '').trim(); }
  function matchCrit(cs, name) {
    var n = norm(name);
    if (!n) return null;
    var exact = cs.filter(function (x) { return norm(x.de) === n; })[0];
    if (exact) return exact;
    var teil = n.match(/teil([123])/);
    var pool = cs.filter(function (x) { return !teil || x.g === +teil[1] || x.g === 0; });
    var keys = [['erf', 'ERF'], ['realis', 'REAL'], ['verstand', 'REAL'], ['interak', 'INT'], ['wortsch', 'WORT'], ['struk', 'STRUK'], ['gramm', 'STRUK'], ['aussprach', 'AUS'], ['koha', 'KOH'], ['sprach', 'REAL']];
    for (var i = 0; i < keys.length; i++) {
      if (n.indexOf(keys[i][0]) >= 0) {
        var hit = pool.filter(function (x) { return x.k.replace(/^T\d/, '') === keys[i][1]; })[0];
        if (hit) return hit;
      }
    }
    return null;
  }

  // ---------- Tính điểm ----------
  // Mỗi tiêu chí A=100 … E=0, trung bình đều. "Erfüllung" = E thì cả phần (cùng nhóm) tính 0.
  function score(n, criteria) {
    var cs = crit(part(n)), by = {};  // tiêu chí thiếu (vd. Phát âm khi gõ chữ) không tính vào trung bình
    (criteria || []).forEach(function (x) { by[x.k] = x.grade; });
    var zeroG = {};
    cs.forEach(function (x) { if (x.main && by[x.k] === 'E') zeroG[x.g] = 1; });
    var sum = 0, cnt = 0;
    cs.forEach(function (x) {
      if (!by[x.k]) return;
      sum += zeroG[x.g] ? 0 : GRADE_PTS[by[x.k]];
      cnt++;
    });
    if (!cnt) return null;
    var pct = Math.round(sum / cnt);
    return { pct: pct, grade: gradeOf(pct), pass: pct >= PASS };
  }
  function gradeOf(p) { return p >= 88 ? 'A' : p >= 70 ? 'B' : p >= 55 ? 'C' : p >= 35 ? 'D' : 'E'; }

  // ---------- Thống kê tiến bộ ----------
  function dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function stats(attempts, now) {
    now = now ? new Date(now) : new Date();
    var parts = {}, days = {}, active = {}; // days: điểm các lượt có ghi âm, active: ngày có luyện
    var list = (attempts || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    list.forEach(function (a) {
      var p = parts[a.part] = parts[a.part] || { tries: 0, spoken: 0, typed: 0, typedBest: 0, best: 0, last: null, prev: null, scores: [] };
      p.tries++; active[dayKey(a.created_at)] = 1;
      if (a.input === 'text') { p.typed++; p.typedBest = Math.max(p.typedBest, a.score); return; } // gõ chữ: không chấm phát âm, đếm riêng
      p.spoken++; p.prev = p.last; p.last = a.score; p.best = Math.max(p.best, a.score); p.scores.push(a.score);
      var k = dayKey(a.created_at);
      var d = days[k] = days[k] || { n: 0, sum: 0 };
      d.n++; d.sum += a.score;
    });
    var passed = 0, tried = 0;
    D.PARTS.forEach(function (x) { var p = parts[x.n]; if (p) { tried++; if (p.best >= PASS) passed++; } });
    // Chuỗi ngày luyện liên tiếp tính đến hôm nay (hoặc hôm qua nếu hôm nay chưa luyện).
    var streak = 0, cur = new Date(now);
    if (!active[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
    while (active[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var series = [];
    for (var i = 13; i >= 0; i--) {
      var t = new Date(now); t.setDate(t.getDate() - i);
      var dd = days[dayKey(t)];
      series.push({ day: dayKey(t), n: dd ? dd.n : 0, avg: dd ? Math.round(dd.sum / dd.n) : null });
    }
    var spoken = list.filter(function (a) { return a.input !== 'text'; });
    function avgRange(from, to) {
      var s = 0, c = 0;
      spoken.forEach(function (a) { var age = (now - new Date(a.created_at)) / 864e5; if (age >= from && age < to) { s += a.score; c++; } });
      return c ? Math.round(s / c) : null;
    }
    var nextPart = 1;
    for (var j = 1; j <= D.PARTS.length; j++) { if (!parts[j] || parts[j].best < PASS) { nextPart = j; break; } if (j === D.PARTS.length) nextPart = j; }
    return { parts: parts, passed: passed, tried: tried, streak: streak, series: series, week: avgRange(0, 7), prevWeek: avgRange(7, 14), total: spoken.length, typed: list.length - spoken.length, next: nextPart };
  }
  // Phần n mở khi phần trước đã được chấm ít nhất 1 lần.
  function unlocked(n, st) { return n === 1 || !!(st.parts[n - 1] && st.parts[n - 1].tries); }

  var api = { CODES: CODES, CRIT: CRIT, LEVEL: LEVEL, examPoints: examPoints, SUPPORT: SUPPORT, PASS: PASS, GRADE_PTS: GRADE_PTS, part: part, crit: crit, prompt: prompt,
              parse: parse, score: score, gradeOf: gradeOf, stats: stats, unlocked: unlocked, fmtSec: fmtSec, dayKey: dayKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWSprechen = api;
})(typeof window !== 'undefined' ? window : this);
