// Ngữ Pháp: chấm bài tập, prompt tạo đề + prompt chấm bài vận dụng, tách kết quả AI, thống kê tiến độ.
// Không gọi AI: người dùng copy prompt sang AI bất kỳ rồi dán kết quả về. App tự đếm điểm, không tin số AI cộng.
(function (root) {
  'use strict';
  var D = (typeof module !== 'undefined' && module.exports) ? require('./grammar-data.js') : root.TWGrammarData;
  var N = D.DAYS.length;
  var PASS = 80, PASS_FINAL = 85, MIN_USES = 6;
  var TYPES = { M: 'Chọn đáp án', L: 'Điền vào chỗ trống', O: 'Xếp thành câu', U: 'Viết lại câu' };
  var CODES = {
    KONJ: 'Chia động từ', ART: 'Mạo từ / giống', KAS: 'Cách (Akk/Dat/Gen)', PRAEP: 'Giới từ', POS: 'Vị trí động từ / trật tự từ',
    ZEIT: 'Thì (Perfekt, trợ động từ)', TRENN: 'Động từ tách', ADJ: 'Đuôi tính từ', KONN: 'Từ nối', ORTH: 'Chính tả / viết hoa', WAHL: 'Chọn từ', ANDERE: 'Khác'
  };

  function day(n) { return D.DAYS[n - 1] || null; }
  function passOf(n) { return n === N ? PASS_FINAL : PASS; }

  // ---------- So đáp án ----------
  function squash(s) { return String(s == null ? '' : s).replace(/[\u00a0\s]+/g, ' ').trim(); }
  // Bỏ dấu câu, ngoặc kép; GIỮ hoa/thường và umlaut.
  function strict(s) { return squash(squash(s).replace(/[.,!?;:„“”"«»]/g, ' ').replace(/[’`´]/g, "'")); }
  // Thêm: không phân biệt hoa/thường, ä = ae, ß = ss (gõ bàn phím không có ký tự Đức).
  function loose(s) { return strict(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'); }
  // → { ok, note }
  function check(item, ans) {
    var a = strict(ans);
    if (!a) return { ok: false, note: '' };
    var good = item.a.map(strict);
    if (good.indexOf(a) >= 0) return { ok: true, note: '' };
    if (item.t === 'M') return { ok: false, note: '' }; // phương án có thể chỉ khác nhau hoa/thường: Sie – sie
    // Câu hoàn chỉnh: chữ đầu câu viết thường vẫn đúng, nhưng nhắc.
    if (item.t === 'O' && item.a.map(loose).indexOf(loose(ans)) >= 0) return { ok: true, note: '' };
    if (item.a.map(loose).indexOf(loose(ans)) >= 0) return { ok: true, note: 'Đúng, nhưng chú ý viết hoa hoặc ký tự ä ö ü ß: ' + item.a[item.a.map(loose).indexOf(loose(ans))] };
    return { ok: false, note: '' };
  }
  function words(s) { return loose(s).split(' ').filter(Boolean); }

  // ---------- Bộ bài có sẵn ----------
  function fromRow(r, n) {
    var t = r[0], it = { t: t, d: n, q: r[1] };
    if (t === 'M') { it.a = [r[2]]; it.o = [r[2]].concat(r[3]); it.e = r[4]; }
    else { it.a = [].concat(r[2]); it.e = r[3]; }
    return it;
  }
  function builtin(n) { return day(n).q.map(function (r) { return fromRow(r, n); }); }
  function shuffle(a, rnd) {
    rnd = rnd || Math.random; a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  // Đề trộn: lấy lần lượt từng ngày để chủ điểm nào cũng có mặt.
  function mixed(count, rnd) {
    var pools = [], out = [], i = 0;
    for (var n = 1; n < N; n++) pools.push(shuffle(builtin(n), rnd));
    pools = shuffle(pools, rnd);
    while (out.length < count && pools.some(function (p) { return p.length; })) { var p = pools[i++ % pools.length]; if (p.length) out.push(p.pop()); }
    return shuffle(out, rnd);
  }
  // Thẻ từ của câu xếp từ: "ich / gehe / nach Hause ." → { parts, end }
  function chips(q) {
    var m = squash(q).match(/^(.*?)\s*([.?!])?$/);
    return { parts: m[1].split(/\s*\/\s*/).map(function (x) { return x.replace(/,$/, '').trim(); }).filter(Boolean), end: m[2] || '.' };
  }
  function key(it) { return it.t + '|' + loose(it.q); }

  // Câu có dùng được không? Trả về lý do nếu hỏng (đề AI phải qua bước này).
  function invalid(it) {
    if (!it.q || !it.a.length || !it.a[0]) return 'thiếu câu hỏi hoặc đáp án';
    var gaps = (it.q.match(/_{2,}/g) || []).length;
    if (it.t === 'M') {
      if (gaps > 1) return 'có nhiều hơn 1 chỗ trống';
      if (!it.o || it.o.length < 2) return 'thiếu phương án';
      var s = it.o.map(strict);
      if (s.some(function (x, i) { return !x || s.indexOf(x) !== i; })) return 'phương án trùng nhau hoặc trống';
      if (s.indexOf(strict(it.a[0])) < 0) return 'đáp án không nằm trong các phương án';
    }
    if (it.t === 'L' && gaps !== 1) return 'phải có đúng 1 chỗ trống';
    if (it.t === 'O') {
      var c = chips(it.q);
      if (c.parts.length < 3) return 'quá ít từ để xếp';
      var bag = c.parts.map(words).reduce(function (a, b) { return a.concat(b); }, []).sort().join(' ');
      it.a = it.a.filter(function (x) { return words(x).sort().join(' ') === bag; });
      if (!it.a.length) return 'từ cho sẵn không khớp với đáp án';
    }
    return '';
  }

  // ---------- Prompt 1: AI soạn bộ bài tập mới ----------
  var KINDS = { mix: 'Trộn 4 dạng', M: 'Trắc nghiệm', L: 'Điền từ', O: 'Xếp câu', U: 'Viết lại câu' };
  var TYP_NAME = { M: 'MC', L: 'LUECKE', O: 'ORDNEN', U: 'UMFORMEN' };
  function promptExercise(n, opt) {
    opt = opt || {};
    var d = day(n), kind = KINDS[opt.kind] ? opt.kind : 'mix', errs = (opt.errors || []).slice(0, 8);
    var rules = {
      M: 'MC: FRAGE mit genau einer Lücke ___ ; drei Optionen A, B, C; LOESUNG = nur der Buchstabe. Genau eine Option ist grammatisch und inhaltlich richtig, die anderen zwei sind eindeutig falsch. A, B und C gleichmäßig als Lösung verteilen.',
      L: 'LUECKE: FRAGE mit genau einer Lücke ___ und dem Grundwort oder einem klaren Hinweis in Klammern am Ende, z. B. (arbeiten, Präteritum), damit nur eine Lösung möglich ist; LOESUNG = nur das, was in die Lücke gehört. Bei trennbaren Verben im Hauptsatz nur einen Teil als Lücke.',
      O: 'ORDNEN: FRAGE = Wörter oder Wortgruppen in gemischter Reihenfolge, getrennt mit / , am Ende . oder ? ; keine Kommas. LOESUNG = vollständiger Satz aus genau diesen Wörtern (nichts weglassen, nichts hinzufügen). ALLE richtigen Reihenfolgen angeben, getrennt mit || .',
      U: 'UMFORMEN: FRAGE = kurze Anweisung auf Vietnamesisch, dann Doppelpunkt, dann der deutsche Ausgangssatz. Eindeutig sagen, welche Struktur und welche Zeitform verlangt ist. LOESUNG = vollständiger Satz; ALLE richtigen Varianten angeben, getrennt mit || .'
    };
    var use = kind === 'mix' ? ['M', 'L', 'O', 'U'] : [kind];
    var lines = [
      'Du bist eine erfahrene Lehrerin für Deutsch als Fremdsprache und schreibst Grammatikübungen auf dem Niveau des Goethe-Instituts.',
      'Aufgabe (reine Textaufgabe): Erstelle genau ' + d.total + ' NEUE Grammatikaufgaben für mich. Ich bin erwachsen, komme aus Vietnam und lerne Deutsch für den Alltag, die Arbeit und das Goethe-Zertifikat B1.',
      '',
      'THEMA (Tag ' + n + ' von ' + N + ' in meinem Lernplan, Niveau ' + (d.final ? 'A1 bis B1 gemischt' : d.lv) + '): ' + d.de,
      'GRAMMATIK: ' + d.topic + '.',
      d.final ? 'Verteile die Aufgaben gleichmäßig auf alle genannten Strukturen: etwa ein Viertel A1, ein Viertel A2, die Hälfte B1.' : 'Teste nur diese Strukturen und verteile sie gleichmäßig.',
      'Situationen: echter Alltag in Deutschland (Arbeit, Wohnung, Einkaufen, Arzt, Behörde, Freunde, Verkehr). Wortschatz nicht schwerer als Niveau ' + d.lv + '. Jeder Satz muss so sein, wie Muttersprachler ihn wirklich sagen.',
      opt.topic ? 'Gewünschter Themenbereich der Sätze: ' + squash(opt.topic).slice(0, 200) + '.' : ''
    ];
    if (errs.length) {
      lines.push('', 'MEINE LETZTEN FEHLER (baue etwa ein Drittel der Aufgaben so, dass ich genau diese Punkte übe, aber mit anderen Sätzen):');
      errs.forEach(function (e) { lines.push((/^\(bỏ qua\)$/.test(e.wrong) ? '- nicht gewusst: ' : '- ' + squash(e.wrong).slice(0, 160) + ' → richtig: ') + squash(e.correct).slice(0, 160)); });
    }
    lines.push('', kind === 'mix' ? 'AUFGABENTYPEN (gemischt, etwa 35 % MC, 35 % LUECKE, 15 % ORDNEN, 15 % UMFORMEN):' : 'AUFGABENTYP (nur dieser):');
    use.forEach(function (k) { lines.push('- ' + rules[k]); });
    lines.push('',
      'SELBSTKONTROLLE (still, nicht ausgeben): Löse jede Aufgabe selbst, ohne auf die Lösung zu schauen. Prüfe Genus, Kasus, Verbform und Wortstellung nach Duden. Wenn mehr als eine Antwort möglich ist, die nicht angegeben ist, schreibe die Aufgabe neu. Zähle nach: genau ' + d.total + ' Aufgaben.',
      '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck, keine Lösungen außerhalb des Blocks. ERKLAERUNG immer auf VIETNAMESISCH, ein kurzer Satz mit der Regel. Zeilen A, B, C nur bei MC.',
      '',
      '###UEBUNG###',
      'TAG: ' + n);
    var tpl = {
      M: ['FRAGE: Satz mit ___', 'A: Option', 'B: Option', 'C: Option', 'LOESUNG: A, B oder C'],
      L: ['FRAGE: Satz mit ___ (Hinweis)', 'LOESUNG: Lösung'],
      O: ['FRAGE: Wort / Wort / Wort .', 'LOESUNG: Satz || anderer richtiger Satz'],
      U: ['FRAGE: Anweisung auf Vietnamesisch: Ausgangssatz', 'LOESUNG: Satz || andere richtige Variante']
    };
    use.forEach(function (k) { lines.push('###AUFGABE###', 'TYP: ' + TYP_NAME[k]); lines = lines.concat(tpl[k], 'ERKLAERUNG: Regel auf Vietnamesisch'); });
    lines.push('###ENDE###');
    return tidy(lines);
  }
  function tidy(lines) { return lines.filter(function (l, i, a) { return !(l === '' && (i === 0 || a[i - 1] === '')); }).join('\n').replace(/\n{3,}/g, '\n\n'); }

  // ---------- Prompt 2: AI chấm bài vận dụng (viết / nói) ----------
  function promptGrade(n, kind, text, opt) {
    opt = opt || {};
    var d = day(n), speak = kind === 'sprechen', audio = speak && !squash(text);
    return tidy([
      'Du bist eine erfahrene, lizenzierte Prüferin des Goethe-Instituts und meine Grammatiklehrerin.',
      audio ? 'Aufgabe: Ich schicke dir eine Audioaufnahme (Datei im Anhang). Höre sie genau an, schreibe auf, was ich wirklich gesagt habe (Fehler NICHT korrigieren), und prüfe die Grammatik.'
        : 'Aufgabe (reine Textaufgabe): Prüfe die Grammatik in ' + (speak ? 'dem, was ich gesagt habe (von mir aufgeschrieben oder diktiert).' : 'meinem Text.'),
      'Ich komme aus Vietnam und lerne Deutsch für das Goethe-Zertifikat B1. Sei streng und fair. Schreibe alle Erklärungen auf VIETNAMESISCH, einfach und kurz.',
      '',
      'AUFGABENSTELLUNG (Tag ' + n + ' von ' + N + ', Niveau ' + d.lv + '): ' + (speak ? d.speak : (opt.task || d.task)),
      'ZIELSTRUKTUREN: ' + d.topic + '.',
      '',
      'SO PRÜFST DU:',
      '1. Suche jede Stelle, an der ich eine Zielstruktur benutze oder benutzen müsste. Schreibe für jede Stelle genau eine STELLE-Zeile: wörtliches Zitat | R oder F | Name der Struktur. R = grammatisch richtig, F = falsch. Zähle dieselbe Stelle nicht doppelt. Höchstens 40 Zeilen. Zitiere nur, was wirklich dasteht.',
      '2. Nenne ALLE Grammatikfehler (höchstens 15), auch außerhalb der Zielstrukturen, mit genau einem Code: ' + Object.keys(CODES).join(', ') + '. KONJ = Verbform, ART = Artikel/Genus, KAS = Kasus, PRAEP = Präposition, POS = Verbposition/Satzstellung, ZEIT = Zeitform/Hilfsverb, TRENN = trennbares Verb, ADJ = Adjektivendung, KONN = Konnektor, ORTH = Rechtschreibung/Großschreibung, WAHL = Wortwahl, ANDERE = sonstiges.',
      '3. Markiere nichts als Fehler, was nach Duden richtig ist. Stilistische Vorschläge gehören zu TIPPS, nicht zu FEHLER.',
      '4. Gib keine Gesamtpunkte an, die App zählt selbst.',
      '',
      audio ? '' : (speak ? 'WAS ICH GESAGT HABE:' : 'MEIN TEXT:') + '\n' + String(text || '').trim(),
      '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck. Jede STELLE- und FEHLER-Zeile einzeln. Wenn es keine Fehler gibt, lass die FEHLER-Zeilen weg.',
      '',
      '###GRAMMATIK###',
      'TAG: ' + n,
      audio ? 'TRANSKRIPT: (was ich gesagt habe, unkorrigiert)' : '',
      'STELLE: Zitat | R oder F | Struktur',
      'FEHLER: CODE | falsch (Zitat) | richtig | kurze Erklärung auf Vietnamesisch',
      'STAERKEN: 1–2 Sätze auf Vietnamesisch',
      'TIPPS: 2–3 konkrete Tipps auf Vietnamesisch',
      'VERBESSERT: ' + (speak ? 'meine Antwort' : 'mein Text') + ' als verbesserte Version auf Deutsch (gleicher Inhalt, Niveau ' + d.lv + ', natürlich)',
      '###ENDE###'
    ]);
  }

  // ---------- Tách kết quả AI ----------
  function normKey(k) { return String(k).toUpperCase().replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/[^A-Z]/g, ''); }
  function prep(raw) {
    return String(raw || '').replace(/\r/g, '').replace(/\\([#_|*])/g, '$1').replace(/\*\*/g, '').replace(/\u00a0/g, ' ')
      .replace(/^\s*```.*$/gm, '').replace(/#{2,}\s*(UEBUNG|ÜBUNG|AUFGABE|GRAMMATIK|ENDE)\s*#{2,}/gi, '\n###$1###\n');
  }
  function stripQ(s) { return String(s || '').trim().replace(/^[„"“'»«]+|[“"”'»«]+$/g, '').trim(); }
  function fields(block, keys) {
    var re = new RegExp('^\\s*(?:[-*•]\\s*)?(' + keys.join('|') + ')\\s*[:：]\\s*(.*)$', 'i'), out = [], cur = null;
    block.split('\n').forEach(function (line) {
      var m = line.match(re);
      if (m) { cur = [normKey(m[1]), m[2].trim()]; out.push(cur); return; }
      if (cur && line.trim()) cur[1] += (cur[1] ? '\n' : '') + line.trim();
    });
    return out;
  }
  var TYP = { MC: 'M', LUECKE: 'L', LUECKENTEXT: 'L', ORDNEN: 'O', UMFORMEN: 'U' };
  function parseExercise(raw, n) {
    var out = { items: [], dropped: [], problems: [] };
    var text = prep(raw), s = text.search(/###(UEBUNG|ÜBUNG|AUFGABE)###/i);
    if (s < 0) { out.problems.push('Không thấy dòng ###UEBUNG### hoặc ###AUFGABE### trong kết quả AI.'); return out; }
    text = text.slice(s);
    var closed = /###ENDE###/i.test(text);
    // AI có thể trả bài làm nhiều đoạn (bị ngắt giữa chừng): bỏ các dòng ENDE, đọc hết các câu.
    var parts = text.replace(/###ENDE###/gi, '').split(/###AUFGABE###/i);
    var tag = (parts[0].match(/TAG\s*:\s*(\d+)/i) || [])[1];
    if (tag && n && +tag !== n) out.problems.push('Bộ bài này AI ghi là Ngày ' + tag + ', bạn đang ở Ngày ' + n + '.');
    var seen = {};
    parts.slice(1).forEach(function (b, i) {
      var f = {}; fields(b, ['TYP', 'FRAGE', 'A', 'B', 'C', 'D', 'LOESUNG', 'LÖSUNG', 'ERKLAERUNG', 'ERKLÄRUNG']).forEach(function (x) { if (f[x[0]] == null) f[x[0]] = x[1]; });
      var it = { t: TYP[normKey(f.TYP || '')] || (f.A && f.B ? 'M' : ''), d: n, q: squash(f.FRAGE), a: [], e: squash(f.ERKLAERUNG).slice(0, 600) };
      var sol = squash(f.LOESUNG), why = '';
      if (it.t === 'M') {
        it.o = ['A', 'B', 'C', 'D'].filter(function (k) { return squash(f[k]); }).map(function (k) { return squash(f[k]); });
        var L = (sol.match(/^\(?([A-D])\)?(?![A-Za-zÄÖÜäöüß])/) || [])[1];
        if (L && f[L]) it.a = [squash(f[L])]; else if (sol && it.o.map(strict).indexOf(strict(sol)) >= 0) it.a = [sol];
      } else {
        it.a = sol.split(/\s*\|\|\s*/).map(stripQ).filter(Boolean);
        // Ô trống: AI đôi khi ngăn các đáp án bằng " / "
        if (it.t === 'L') it.a = it.a.map(function (x) { return x.split(/\s+\/\s+/); }).reduce(function (a, b2) { return a.concat(b2); }, []);
      }
      it.q = it.q.slice(0, 600); it.a = it.a.slice(0, 12).map(function (x) { return x.slice(0, 400); });
      if (!it.t) why = 'không rõ dạng câu'; else why = invalid(it);
      if (!why && seen[key(it)]) why = 'trùng câu trước';
      if (why) { out.dropped.push({ nr: i + 1, why: why }); return; }
      seen[key(it)] = 1; out.items.push(it);
    });
    out.items = out.items.slice(0, 60);
    if (!closed) out.problems.push('Không thấy dòng ###ENDE###: có thể AI bị ngắt giữa chừng.');
    if (out.dropped.length) out.problems.push('Đã bỏ ' + out.dropped.length + ' câu lỗi: ' + out.dropped.slice(0, 4).map(function (x) { return 'câu ' + x.nr + ' (' + x.why + ')'; }).join(', ') + (out.dropped.length > 4 ? '…' : '') + '.');
    if (!out.items.length) out.problems.push('Không tách được câu nào dùng được.');
    return out;
  }
  function parseGrade(raw, n) {
    var out = { uses: [], errors: [], transcript: '', strengths: '', tips: '', improved: '', problems: [] };
    var text = prep(raw), s = text.search(/###GRAMMATIK###/i);
    if (s < 0) { out.problems.push('Không thấy dòng ###GRAMMATIK### trong kết quả AI.'); return out; }
    text = text.slice(s).replace(/###GRAMMATIK###/i, '');
    var e = text.search(/###ENDE###/i); if (e >= 0) text = text.slice(0, e);
    var seen = {};
    fields(text, ['TAG', 'TRANSKRIPT', 'STELLE', 'FEHLER', 'STAERKEN', 'STÄRKEN', 'TIPPS', 'VERBESSERT']).forEach(function (x) {
      var k = x[0], v = x[1], f = v.split('|').map(function (y) { return squash(y); });
      if (k === 'TAG' && parseInt(v, 10) && n && parseInt(v, 10) !== n) out.problems.push('Kết quả AI ghi Ngày ' + parseInt(v, 10) + ', app vẫn lưu vào Ngày ' + n + '.');
      else if (k === 'STELLE') {
        var g = (f[1] || '').match(/^\s*(R|F)(ichtig|alsch)?\b/i), q = stripQ(f[0]);
        if (!q || !g) return;
        var id = loose(q) + '|' + loose(f[2] || ''); if (seen[id]) return; seen[id] = 1;
        out.uses.push({ q: q.slice(0, 300), ok: g[1].toUpperCase() === 'R', s: (f[2] || '').slice(0, 120) });
      } else if (k === 'FEHLER') {
        if (f.length < 3) return;
        var code = normKey(f[0]), w = stripQ(f[1]), c = stripQ(f[2]);
        if (!w || /^[-–—]$/.test(w) || strict(w) === strict(c) && w === c) return;
        out.errors.push({ code: CODES[code] ? code : 'ANDERE', wrong: w.slice(0, 600), correct: c.slice(0, 600), note: f.slice(3).join(' | ').slice(0, 1000) });
      } else if (k === 'TRANSKRIPT') out.transcript = v; else if (k === 'STAERKEN') out.strengths = v; else if (k === 'TIPPS') out.tips = v; else if (k === 'VERBESSERT') out.improved = v;
    });
    out.uses = out.uses.slice(0, 60); out.errors = out.errors.slice(0, 30);
    if (!out.uses.length) out.problems.push('Không đọc được dòng STELLE nào nên chưa tính được điểm.');
    return out;
  }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  // ---------- Thống kê ----------
  // attempts: { day, kind: ueben|schreiben|sprechen|loi, source: app|ai, correct, total, score, seconds, created_at }
  function dateKey(d) { d = new Date(d); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  // Bài tập chỉ tính "đạt" khi bộ bài đủ ít nhất 80% số câu của ngày (AI trả thiếu câu thì vẫn lưu điểm nhưng không tính đạt).
  function counts(a) {
    var d = day(a.day); if (!d) return false;
    if (a.kind === 'ueben') return a.total >= Math.ceil(d.total * 0.8);
    if (a.kind === 'schreiben' || a.kind === 'sprechen') return a.total >= MIN_USES;
    return false;
  }
  // Điểm đạt so bằng tỉ lệ thật (không làm tròn): 84,6% không được thành 85%.
  function reached(a, n) { return a.total > 0 && a.correct * 100 >= passOf(n) * a.total; }
  function usesOk(a) { return a.correct * 100 >= PASS * a.total; }
  function stats(attempts, times, now) {
    now = now ? new Date(now) : new Date();
    var days = {}, byDate = {}, list = (attempts || []).slice().sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    D.DAYS.forEach(function (d) { days[d.n] = { n: d.n, tries: 0, best: null, last: null, scores: [], ex: false, wr: false, sp: false, bestWr: null, bestSp: null, sec: 0 }; });
    var ok = 0, all = 0, wOk = 0, wAll = 0;
    list.forEach(function (a) {
      var k = dateKey(a.created_at), b = byDate[k] = byDate[k] || { ok: 0, all: 0, sec: 0, n: 0 };
      b.n++;
      var isEx = a.kind === 'ueben' || a.kind === 'loi';
      if (isEx) { b.ok += a.correct; b.all += a.total; ok += a.correct; all += a.total; } else { wOk += a.correct; wAll += a.total; }
      var s = days[a.day]; if (!s) return;
      if (a.kind === 'ueben') {
        s.tries++; s.last = a.score; s.scores.push(a.score); if (s.best == null || a.score > s.best) s.best = a.score;
        if (counts(a) && reached(a, a.day)) s.ex = true;
      } else if (a.kind === 'schreiben') { if (s.bestWr == null || a.score > s.bestWr) s.bestWr = a.score; if (counts(a) && usesOk(a)) s.wr = true; }
      else if (a.kind === 'sprechen') { if (s.bestSp == null || a.score > s.bestSp) s.bestSp = a.score; if (counts(a) && usesOk(a)) s.sp = true; }
    });
    var sec = 0;
    (times || []).forEach(function (t) {
      sec += t.seconds; if (days[t.lesson]) days[t.lesson].sec += t.seconds;
      var b = byDate[t.day] = byDate[t.day] || { ok: 0, all: 0, sec: 0, n: 0 }; b.sec += t.seconds;
    });
    var done = 0, next = 0;
    D.DAYS.forEach(function (d) {
      var s = days[d.n]; s.done = s.ex && s.wr && (!d.final || s.sp);
      s.state = s.done ? 'done' : (s.best != null && !s.ex) ? 'weak' : (s.best != null || s.bestWr != null || s.bestSp != null || s.sec > 60) ? 'going' : 'new';
      if (s.done) done++; else if (!next) next = d.n;
    });
    var streak = 0, c = new Date(now), active = function (x) { var b = byDate[dateKey(x)]; return b && (b.n || b.sec >= 60); };
    if (!active(c)) c.setDate(c.getDate() - 1);
    while (active(c)) { streak++; c.setDate(c.getDate() - 1); }
    var series = [], wk = [0, 0], pw = [0, 0];
    for (var i = 13; i >= 0; i--) {
      var t = new Date(now); t.setDate(t.getDate() - i);
      var b2 = byDate[dateKey(t)] || { ok: 0, all: 0, sec: 0, n: 0 };
      series.push({ day: dateKey(t), acc: b2.all ? pct(b2.ok, b2.all) : null, all: b2.all, sec: b2.sec, n: b2.n });
      var tgt = i < 7 ? wk : pw; tgt[0] += b2.ok; tgt[1] += b2.all;
    }
    return { days: days, done: done, next: next || N, acc: all ? pct(ok, all) : null, answered: all, useAcc: wAll ? pct(wOk, wAll) : null, uses: wAll, seconds: sec, streak: streak, series: series,
      week: wk[1] ? pct(wk[0], wk[1]) : null, prevWeek: pw[1] ? pct(pw[0], pw[1]) : null, total: list.length,
      weak: D.DAYS.filter(function (d) { return days[d.n].state === 'weak'; }).map(function (d) { return d.n; }).sort(function (a, b) { return days[a].best - days[b].best; }) };
  }
  var STATE = { done: 'Hoàn thành', weak: 'Cần ôn', going: 'Đang học', 'new': 'Chưa học' };
  // Báo cáo CSV (mở bằng Excel). Chặn ô bắt đầu bằng = + - @ để Excel không hiểu là công thức.
  function csv(st) {
    var q = function (v) { v = v == null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    var rows = [['Ngày', 'Trình độ', 'Chủ điểm', 'Trạng thái', 'Số lần làm bài tập', 'Bài tập: cao nhất (%)', 'Bài tập: gần nhất (%)', 'Viết: cao nhất (%)', 'Nói: cao nhất (%)', 'Thời gian học (phút)']];
    D.DAYS.forEach(function (d) { var s = st.days[d.n]; rows.push([d.n, d.final ? 'A1–B1' : d.lv, d.vi, STATE[s.state], s.tries, s.best, s.last, s.bestWr, s.bestSp, Math.round(s.sec / 60)]); });
    rows.push([]); rows.push(['14 ngày gần nhất']); rows.push(['Ngày', 'Số câu đã làm', 'Đúng (%)', 'Thời gian (phút)']);
    st.series.forEach(function (x) { rows.push([x.day, x.all, x.acc, Math.round(x.sec / 60)]); });
    return '\uFEFF' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n');
  }

  var api = { DAYS: D.DAYS, PHASES: D.PHASES, N: N, PASS: PASS, PASS_FINAL: PASS_FINAL, MIN_USES: MIN_USES, TYPES: TYPES, KINDS: KINDS, CODES: CODES, STATE: STATE,
    day: day, passOf: passOf, check: check, builtin: builtin, mixed: mixed, shuffle: shuffle, chips: chips, key: key, invalid: invalid, loose: loose, strict: strict,
    promptExercise: promptExercise, promptGrade: promptGrade, parseExercise: parseExercise, parseGrade: parseGrade, pct: pct, stats: stats, counts: counts, dateKey: dateKey, csv: csv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TWGrammar = api;
})(typeof window !== 'undefined' ? window : globalThis);
