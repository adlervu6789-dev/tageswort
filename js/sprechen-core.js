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
    REAL_A1: 'Sprachliche Realisierung auf Niveau A1: verständlich, einfache Sätze, Verb richtig konjugiert und an Position 2, richtige Artikel. A: kaum Fehler, gut verständlich · C: mehrere Fehler, aber verständlich · E: unverständlich.',
    WORT_A2: 'Wortschatz auf Niveau A2: passend zur Situation, ausreichend für alle Punkte. A: passend und abwechslungsreich · C: begrenzt, aber verständlich · E: unverständlich.',
    STRUK_A2: 'Strukturen auf Niveau A2: Hauptsätze, weil/wenn/dass, Perfekt, Modalverben. A: wenige Fehler, die nicht stören · C: Fehler stören teilweise · E: größtenteils unverständlich.',
    INT_A2: 'Interaktion: auf den Partner reagieren, Vorschläge machen, zustimmen/ablehnen, Alternativen anbieten. A: angemessen · C: teilweise · E: kaum Gesprächsanteil.'
  };
  function c(k, g, de, vi, desc, main) { return { k: k, g: g, de: de, vi: vi, desc: desc, main: !!main }; }
  var CRIT = {
    A1: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('REAL', 1, 'Sprachliche Realisierung', 'Diễn đạt dễ hiểu, đúng cơ bản', DESC.REAL_A1), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    A2: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT_A2), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK_A2), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    A2i: [c('ERF', 1, 'Erfüllung der Aufgabenstellung', 'Hoàn thành nhiệm vụ', DESC.ERF_A, true), c('INT', 1, 'Interaktion', 'Tương tác', DESC.INT_A2), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT_A2), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK_A2), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T1: [c('ERF', 1, 'Erfüllung', 'Hoàn thành nhiệm vụ', DESC.ERF_B1T1, true), c('INT', 1, 'Interaktion', 'Tương tác', DESC.INT), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T2: [c('ERF', 1, 'Erfüllung', 'Hoàn thành nhiệm vụ (5 slide)', DESC.ERF_B1T2, true), c('KOH', 1, 'Kohärenz', 'Mạch lạc', DESC.KOH), c('WORT', 1, 'Wortschatz', 'Từ vựng', DESC.WORT), c('STRUK', 1, 'Strukturen', 'Ngữ pháp', DESC.STRUK), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1T3: [c('ERF', 1, 'Erfüllung', 'Phản hồi, hỏi, trả lời', DESC.ERF_B1T3, true), c('AUS', 1, 'Aussprache', 'Phát âm', DESC.AUS)],
    B1ALL: [
      c('T1ERF', 1, 'Teil 1 Erfüllung', 'Phần 1 · Hoàn thành nhiệm vụ', DESC.ERF_B1T1, true), c('T1INT', 1, 'Teil 1 Interaktion', 'Phần 1 · Tương tác', DESC.INT),
      c('T1WORT', 1, 'Teil 1 Wortschatz', 'Phần 1 · Từ vựng', DESC.WORT), c('T1STRUK', 1, 'Teil 1 Strukturen', 'Phần 1 · Ngữ pháp', DESC.STRUK),
      c('T2ERF', 2, 'Teil 2 Erfüllung', 'Phần 2 · Đủ 5 slide', DESC.ERF_B1T2, true), c('T2KOH', 2, 'Teil 2 Kohärenz', 'Phần 2 · Mạch lạc', DESC.KOH),
      c('T2WORT', 2, 'Teil 2 Wortschatz', 'Phần 2 · Từ vựng', DESC.WORT), c('T2STRUK', 2, 'Teil 2 Strukturen', 'Phần 2 · Ngữ pháp', DESC.STRUK),
      c('T3ERF', 3, 'Teil 3 Erfüllung', 'Phần 3 · Phản hồi, hỏi, trả lời', DESC.ERF_B1T3, true),
      c('AUS', 0, 'Aussprache', 'Phát âm (cả bài)', DESC.AUS)
    ]
  };
  var SUPPORT = {
    khung: { vi: 'Có khung câu', sub: 'Khung câu, gợi ý và Redemittel hiện sẵn' },
    tukhoa: { vi: 'Chỉ từ khóa', sub: 'Ẩn khung câu, chỉ giữ thẻ từ khóa' },
    thi: { vi: 'Như thi thật', sub: 'Ẩn hết gợi ý, bấm giờ như phòng thi' }
  };

  function part(n) { return D.PARTS[n - 1] || null; }
  function crit(p) { return CRIT[(typeof p === 'number' ? part(p) : p).crit]; }

  // ---------- Prompt giám khảo ----------
  function prompt(n, opt) {
    opt = opt || {};
    var p = part(n), cs = crit(p);
    var text = String(opt.text || '').trim();
    var lines = [
      'Du bist eine erfahrene, lizenzierte Prüferin des Goethe-Instituts für die Prüfung „' + p.exam + '“, Modul Sprechen (' + p.teil + ').',
      text
        ? 'Aufgabe (reine Textaufgabe): Bewerte meine mündliche Leistung. Unten steht, was ich gesagt habe (von mir aufgeschrieben bzw. diktiert).'
        : 'Aufgabe: Ich schicke dir eine Audioaufnahme (Datei im Anhang). Höre sie genau an, schreibe auf, was ich wirklich gesagt habe (Fehler NICHT korrigieren im Transkript), und bewerte meine mündliche Leistung.',
      'Ich bin Vietnamese/Vietnamesin und lerne Deutsch für das Goethe-Zertifikat B1. Bewerte so streng und fair wie in der echten Prüfung, nicht zu großzügig. Schreibe alle Kommentare, Erklärungen und Tipps auf VIETNAMESISCH, einfach und ermutigend.',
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
      'Wird „Erfüllung“ mit E bewertet, zählt der ganze Teil 0 Punkte. Bestanden ab 60 %.',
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

  function parse(raw, n) {
    var out = { part: null, transcript: '', criteria: [], errors: [], strengths: '', tips: '', improved: '', red: [], problems: [] };
    var text = String(raw || '').replace(/\r/g, '').replace(/\\#/g, '#').replace(/\*\*/g, '').replace(/ /g, ' ');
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
    var cs = crit(p), seen = {};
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
    var keys = [['erf', 'ERF'], ['realis', 'REAL'], ['verstand', 'REAL'], ['interak', 'INT'], ['wortsch', 'WORT'], ['struk', 'STRUK'], ['gramm', 'STRUK'], ['aussprach', 'AUS'], ['koha', 'KOH']];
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
    var cs = crit(part(n)), by = {};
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
    var parts = {}, days = {};
    var list = (attempts || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    list.forEach(function (a) {
      var p = parts[a.part] = parts[a.part] || { tries: 0, best: 0, last: null, prev: null, scores: [] };
      p.tries++; p.prev = p.last; p.last = a.score; p.best = Math.max(p.best, a.score); p.scores.push(a.score);
      var k = dayKey(a.created_at);
      var d = days[k] = days[k] || { n: 0, sum: 0 };
      d.n++; d.sum += a.score;
    });
    var passed = 0, tried = 0;
    D.PARTS.forEach(function (x) { var p = parts[x.n]; if (p) { tried++; if (p.best >= PASS) passed++; } });
    // Chuỗi ngày luyện liên tiếp tính đến hôm nay (hoặc hôm qua nếu hôm nay chưa luyện).
    var streak = 0, cur = new Date(now);
    if (!days[dayKey(cur)]) cur.setDate(cur.getDate() - 1);
    while (days[dayKey(cur)]) { streak++; cur.setDate(cur.getDate() - 1); }
    var series = [];
    for (var i = 13; i >= 0; i--) {
      var t = new Date(now); t.setDate(t.getDate() - i);
      var dd = days[dayKey(t)];
      series.push({ day: dayKey(t), n: dd ? dd.n : 0, avg: dd ? Math.round(dd.sum / dd.n) : null });
    }
    function avgRange(from, to) {
      var s = 0, c = 0;
      list.forEach(function (a) { var age = (now - new Date(a.created_at)) / 864e5; if (age >= from && age < to) { s += a.score; c++; } });
      return c ? Math.round(s / c) : null;
    }
    var nextPart = 1;
    for (var j = 1; j <= D.PARTS.length; j++) { if (!parts[j] || parts[j].best < PASS) { nextPart = j; break; } if (j === D.PARTS.length) nextPart = j; }
    return { parts: parts, passed: passed, tried: tried, streak: streak, series: series, week: avgRange(0, 7), prevWeek: avgRange(7, 14), total: list.length, next: nextPart };
  }
  // Phần n mở khi phần trước đã được chấm ít nhất 1 lần.
  function unlocked(n, st) { return n === 1 || !!(st.parts[n - 1] && st.parts[n - 1].tries); }

  var api = { CODES: CODES, CRIT: CRIT, SUPPORT: SUPPORT, PASS: PASS, GRADE_PTS: GRADE_PTS, part: part, crit: crit, prompt: prompt,
              parse: parse, score: score, gradeOf: gradeOf, stats: stats, unlocked: unlocked, fmtSec: fmtSec, dayKey: dayKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWSprechen = api;
})(typeof window !== 'undefined' ? window : this);
