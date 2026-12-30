// Bài tập thêm do AI soạn: soạn prompt, tách và kiểm tra câu AI trả về, chọn câu trong kho; và cách tính Hồ sơ năng lực.
// Chỉ có logic, không đụng giao diện hay database (kiểm thử: tests/nap.test.js).
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var G = node ? require('./grammar-core.js') : root.TWGrammar;
  var squash = G.squash, tidy = G.tidy;

  // ---------- Các phần dùng chung kho câu hỏi ----------
  var AREAS = {
    gram: { vi: 'Ngữ Pháp', sub: 'Ngữ pháp A1 đến B1, AI soạn câu hỏi', de: 'GRAMMATIK' },
    vocab: { vi: 'Từ vựng', sub: 'Từ trong vườn của bạn, AI soạn câu hỏi', de: 'WORTSCHATZ' },
    verb: { vi: 'Động từ', sub: 'Động từ, AI soạn câu hỏi', de: 'VERBEN' },
    loi: { vi: 'Sổ lỗi', sub: 'Nhắm vào lỗi bạn hay mắc', de: 'FEHLER' },
    noi: { vi: 'Luyện nói', sub: 'Đề nói mới cho 21 phần', de: 'SPRECHEN' },
    lesen: { vi: 'Luyện đọc', sub: 'bài đọc và câu hỏi mới', de: 'LESEN' }
  };
  // Mã nội dung của từng phần: [tiếng Đức cho AI, tiếng Việt cho người học].
  var TOPICS = {
    vocab: {
      'TU.NGHIA': ['das passende Wort nach Bedeutung und Kontext wählen', 'Đúng nghĩa trong câu'],
      'TU.ARTIKEL': ['Artikel und Plural des Nomens', 'Mạo từ và số nhiều'],
      'TU.KOMBI': ['feste Verbindungen: passende Präposition, passendes Verb oder Nomen dazu', 'Từ đi kèm'],
      'TU.SATZ': ['das Wort in einem eigenen Satz richtig benutzen', 'Dùng từ trong câu']
    },
    verb: {
      'V.PRAES': ['Konjugation im Präsens, alle Personen', 'Chia ngôi hiện tại (Präsens)'],
      'V.PRAET': ['Präteritum', 'Quá khứ đơn (Präteritum)'],
      'V.PERF': ['Perfekt mit haben oder sein und Partizip II', 'Perfekt với haben / sein'],
      'V.TRENN': ['trennbare und untrennbare Verben', 'Động từ tách'],
      'V.REFL': ['reflexive Verben mit richtigem Reflexivpronomen', 'Động từ phản thân'],
      'V.MODAL': ['Modalverben mit Infinitiv am Satzende', 'Động từ khiếm khuyết'],
      'V.IMP': ['Imperativ (du, ihr, Sie)', 'Câu mệnh lệnh'],
      'V.KONJ2': ['Konjunktiv II: würde + Infinitiv, hätte, wäre, könnte', 'Giả định (Konjunktiv II)'],
      'V.PRAEP': ['Verb mit fester Präposition und richtigem Kasus', 'Động từ + giới từ'],
      'V.KASUS': ['Verb mit Akkusativ, Dativ oder beidem', 'Động từ + cách'],
      'V.NGHIA': ['das passende Verb nach Bedeutung wählen', 'Chọn động từ đúng nghĩa']
    },
    loi: {
      ART: ['Artikel und Genus', 'Mạo từ, giống'],
      KAS: ['Kasusendungen', 'Đuôi theo cách'],
      PRAEP: ['Präpositionen', 'Giới từ'],
      POS: ['Verbposition und Satzstellung', 'Vị trí động từ'],
      KONJ: ['Verbkonjugation', 'Chia động từ'],
      TRENN: ['trennbare und reflexive Verben', 'Động từ tách, phản thân'],
      WAHL: ['Wortwahl und Kollokationen', 'Dùng từ, kết hợp từ'],
      RECHT: ['Rechtschreibung, Groß- und Kleinschreibung', 'Chính tả, viết hoa'],
      ANDERE: ['andere typische Fehler', 'Lỗi khác']
    }
  };
  var LV = node ? require('./level-core.js') : root.TWLevelCore;
  var LEVELS = ['A1', 'A2', 'B1', 'B2'], COUNTS = [10, 20, 30, 40], LOW = 10;
  var SITS = ['công việc', 'nhà ở', 'khám bệnh', 'giấy tờ, hành chính', 'mua sắm', 'giao thông', 'phỏng vấn', 'bạn bè, gia đình'];
  var KINDS = {
    gram: G.KINDS,
    vocab: { mix: 'Trộn 5 dạng', M: 'Trắc nghiệm', L: 'Điền từ', O: 'Xếp câu', U: 'Dịch sang tiếng Đức', E: 'Sửa lỗi' },
    verb: { mix: 'Trộn 5 dạng', M: 'Trắc nghiệm', L: 'Điền từ', O: 'Xếp câu', U: 'Viết lại câu', E: 'Sửa lỗi' },
    loi: { mix: 'Trộn 5 dạng', M: 'Trắc nghiệm', L: 'Điền từ', O: 'Xếp câu', U: 'Viết lại câu', E: 'Sửa lỗi' }
  };
  function topicCodes(area) { return area === 'gram' ? Object.keys(G.TOPICS) : Object.keys(TOPICS[area] || {}); }
  function topicName(area, code) { return area === 'gram' ? (G.TOPICS[code] || [])[1] || '' : area === 'noi' ? 'Phần ' + code : ((TOPICS[area] || {})[code] || [])[1] || ''; }

  // ---------- Prompt ----------
  function cut(s, n) { return squash(s).slice(0, n || 160); }
  // o: { codes, count, kind, diff, level, sit, note, words: [{w, m, x}], errors: [{wrong, correct}], known: [câu] }
  function prompt(area, o) {
    var codes = o.codes && o.codes.length ? o.codes : topicCodes(area), count = o.count || 20, kind = KINDS[area][o.kind] ? o.kind : 'mix', diff = G.DIFFS[o.diff] ? o.diff : 'mix';
    var topic = [o.sit, o.note].map(function (x) { return cut(x, 200); }).filter(Boolean).join('; ');
    if (area === 'gram') return G.promptExercise(null, { codes: codes, count: count, kind: kind, diff: diff, topic: topic, errors: o.errors, known: o.known }).replace('###UEBUNG###', '###UEBUNG###\nBEREICH: GRAMMATIK');
    var lv = LV.ok(o.level), use = kind === 'mix' ? ['M', 'L', 'O', 'U', 'E'] : [kind], words = (o.words || []).slice(0, 40), errs = (o.errors || []).slice(0, 10), known = (o.known || []).slice(0, 10);
    var what = { vocab: 'zu MEINEN Wörtern unten', verb: 'zu den Verben unten', loi: 'zu meinen typischen Fehlern' }[area];
    var rules = {
      M: G.RULES.M,
      L: 'LUECKE: FRAGE mit genau einer Lücke ___ ; LOESUNG = nur das, was in die Lücke gehört. ANWEISUNG sagt genau, was gesucht ist, ' + (area === 'vocab' ? 'z. B. „Điền từ có nghĩa là: cuộc hẹn“ (vietnamesische Bedeutung, nicht das deutsche Wort),' : 'z. B. „Điền fahren ở Perfekt“,') + ' damit nur eine Lösung möglich ist.',
      O: G.RULES.O,
      U: area === 'vocab' ? 'UMFORMEN: FRAGE = ein kurzer, natürlicher VIETNAMESISCHER Satz, den ich ins Deutsche übersetze und in dem das WORT vorkommt. ANWEISUNG = „Dịch sang tiếng Đức, dùng: WORT“. LOESUNG = deutscher Satz; ALLE üblichen richtigen Varianten, getrennt mit || .'
        : 'UMFORMEN: FRAGE = deutscher Ausgangssatz. ANWEISUNG = genau, was ich daraus machen soll (Struktur und Zeitform). LOESUNG = vollständiger Satz; ALLE richtigen Varianten, getrennt mit || .',
      E: 'KORRIGIEREN: FRAGE = deutscher Satz mit GENAU EINEM Fehler. ANWEISUNG = welcher Punkt geprüft wird, ohne die Lösung zu verraten. LOESUNG = der ganze Satz richtig; ALLE richtigen Varianten, getrennt mit || .'
    };
    var lines = [
      'Du bist eine erfahrene Lehrerin für Deutsch als Fremdsprache und schreibst Übungen auf dem Niveau des Goethe-Instituts.',
      'Aufgabe (reine Textaufgabe): Erstelle genau ' + count + ' NEUE Aufgaben ' + what + '. Ich bin erwachsen, komme aus Vietnam und lerne Deutsch für den Alltag, die Arbeit und Prüfungen.',
      '',
    ].concat(LV.lines(lv), [
      words.length ? '- Nur die Wörter aus meiner Liste dürfen schwerer sein als ' + lv + '.' : '',
      'WAS GEÜBT WIRD: Gehört eine Struktur unten noch nicht zu ' + lv + ', übe sie nur in ihrer einfachsten, häufigsten Form.',
      'WAS GEÜBT WIRD (CODE = Ziel), möglichst gleichmäßig verteilt:'
    ]).concat(codes.map(function (c) { return '- ' + c + ' = ' + TOPICS[area][c][0]; }));
    if (words.length) lines = lines.concat('', area === 'verb' ? 'VERBEN (WORT = Infinitiv genau wie hier; benutze die angegebenen Formen):' : 'MEINE WÖRTER (WORT = genau wie hier | Bedeutung):',
      words.map(function (x) { return '- ' + cut(x.w, 120) + (x.m ? ' | ' + cut(x.m, 120) : '') + (x.x ? ' | ' + cut(x.x, 160) : ''); }),
      words.length >= count ? 'Jede Aufgabe prüft ein anderes Wort aus der Liste.' : 'Benutze jedes Wort mindestens einmal, aber immer in einem anderen Satz.');
    lines.push('', 'Situationen: echter Alltag in Deutschland. Jeder Satz muss so sein, wie Muttersprachler ihn wirklich sagen. Keine Aufgaben aus Prüfungen oder Lehrbüchern kopieren.', topic ? 'Gewünschter Themenbereich der Sätze: ' + topic + '.' : '');
    lines = lines.concat('', G.diffLines(diff));
    if (errs.length) lines = lines.concat('', 'MEINE LETZTEN FEHLER (übe genau diese Punkte, aber mit anderen Sätzen):', errs.map(function (e) { return '- ' + cut(e.wrong) + (e.correct ? ' → richtig: ' + cut(e.correct) : ''); }));
    if (known.length) lines = lines.concat('', 'DIESE SÄTZE KENNE ICH SCHON (nicht wiederholen):', known.map(function (x) { return '- ' + cut(x); }));
    lines.push('', kind === 'mix' ? 'AUFGABENTYPEN (gemischt, etwa 20 % MC, 25 % LUECKE, 20 % ORDNEN, 20 % UMFORMEN, 15 % KORRIGIEREN):' : 'AUFGABENTYP (nur dieser):');
    use.forEach(function (k) { lines.push('- ' + rules[k]); });
    lines.push('',
      'SELBSTKONTROLLE (still, nicht ausgeben): Löse jede Aufgabe selbst, ohne auf die Lösung zu schauen. Prüfe Genus, Kasus, Verbform und Wortstellung nach Duden. Wenn mehr als eine Antwort möglich ist, die nicht angegeben ist, schreibe die Aufgabe neu. Zähle nach: genau ' + count + ' Aufgaben.',
      '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck. ANWEISUNG = kurze Anweisung auf VIETNAMESISCH, ohne Doppelpunkt am Ende. BEDEUTUNG = natürliche vietnamesische Übersetzung des richtigen, vollständigen Satzes. ERKLAERUNG auf VIETNAMESISCH, ein kurzer, einfacher Satz mit dem Grund, ohne Abkürzungen. Zeilen A, B, C nur bei MC.',
      '',
      '###UEBUNG###', 'BEREICH: ' + AREAS[area].de);
    var tpl = {
      M: ['FRAGE: Satz mit ___', 'A: Option', 'B: Option', 'C: Option', 'LOESUNG: A, B oder C'],
      L: ['FRAGE: Satz mit ___', 'LOESUNG: Lösung'],
      O: ['FRAGE: Wort / Wort / Wort .', 'LOESUNG: Satz || anderer richtiger Satz'],
      U: [area === 'vocab' ? 'FRAGE: vietnamesischer Satz' : 'FRAGE: deutscher Ausgangssatz', 'LOESUNG: Satz || andere richtige Variante'],
      E: ['FRAGE: Satz mit einem Fehler', 'LOESUNG: richtiger Satz || andere richtige Variante']
    };
    use.forEach(function (k) {
      lines.push('###AUFGABE###', 'TYP: ' + G.TYP_NAME[k], 'CODE: ' + codes[0]);
      if (words.length) lines.push('WORT: ' + cut(words[0].w, 120));
      lines = lines.concat('STUFE: leicht, mittel oder schwer', 'ANWEISUNG: auf Vietnamesisch', tpl[k], 'BEDEUTUNG: Übersetzung auf Vietnamesisch', 'ERKLAERUNG: Grund auf Vietnamesisch');
    });
    lines.push('###ENDE###');
    return tidy(lines);
  }

  // ---------- Đọc kết quả AI ----------
  // Nhận ra kết quả thuộc phần nào, để một ô dán dùng được cho mọi phần.
  function detect(raw) {
    var t = G.prep(raw);
    if (/###\s*SPRECHAUFGABE\s*###/i.test(t)) return 'noi';
    if (/###\s*LESEN\s*###/i.test(t)) return 'lesen';
    var b = (t.match(/^\s*BEREICH\s*[:：]\s*([A-ZÄÖÜa-zäöü]+)/m) || [])[1];
    if (b) { b = b.toUpperCase(); return Object.keys(AREAS).filter(function (k) { return AREAS[k].de === b; })[0] || ''; }
    if (/^\s*CODE\s*[:：]\s*[AB][12]\./mi.test(t)) return 'gram';
    if (/^\s*CODE\s*[:：]\s*TU\./mi.test(t)) return 'vocab';
    if (/^\s*CODE\s*[:：]\s*V\./mi.test(t)) return 'verb';
    return '';
  }
  // opt: { codes, known: {hash: 1}, diff, words: [{w}] } → { items, dropped, problems }
  function parse(area, raw, opt) {
    opt = opt || {};
    if (area === 'gram') return G.parseExercise(raw, null, { codes: topicCodes('gram'), known: opt.known, diff: opt.diff || 'tb' });
    var all = topicCodes(area), r = G.parseExercise(raw, null, {
      codes: all, known: opt.known, diff: opt.diff || 'tb',
      code: function (s) {
        var c = s.toUpperCase().replace(/Ä/g, 'AE').match(area === 'loi' ? /[A-Z]{3,}/ : /[A-Z]+\.[A-Z0-9]+/);
        return c && all.indexOf(c[0]) >= 0 ? c[0] : (opt.codes || all)[0];
      }
    });
    // Gắn về đúng từ trong kho (AI đôi khi bỏ mạo từ hoặc dạng số nhiều).
    var by = {}; (opt.words || []).forEach(function (x) { by[bare(x.w)] = x; });
    r.items.forEach(function (it) { var x = it.w && by[bare(it.w)]; if (x) { it.w = x.w; if (x.id) it.wid = x.id; } if (!it.w) delete it.w; if (!it.do) delete it.do; });
    return r;
  }
  function bare(w) { return G.loose(String(w || '').replace(/\|/g, '').split(',')[0]).replace(/^(der|die|das|sich) /, ''); }

  // ---------- Đề nói mới ----------
  // p: phần gốc trong TWSprechenData; o: { diff, sit }
  function promptSpeak(p, o) {
    o = o || {};
    var pat = [
      'MUSTER (gleicher Aufbau, gleiche Länge, aber ANDERES Thema und andere Sätze):',
      'AUFGABE: ' + p.task,
      p.cards.length ? 'KARTEN: ' + p.cards.join(' | ') : ''
    ].concat(p.partner.map(function (x) { return 'PARTNER: ' + x; }), p.frame.map(function (x) { return 'RAHMEN: ' + x; }));
    return tidy([
      'Du bist eine erfahrene, lizenzierte Prüferin für „' + p.exam + '“, Modul Sprechen (' + p.teil + ').',
      'Aufgabe (reine Textaufgabe): Schreibe EINE NEUE Sprechaufgabe für mich, genau in der Form der echten Prüfung. Ich bin erwachsen, komme aus Vietnam und lerne Deutsch.',
      '',
      'NIVEAU: ' + p.lv + '. Übungsziel: ' + p.de + '. ' + p.goal,
      'SCHWIERIGKEIT: ' + ({ de: 'leicht, sehr vertrautes Alltagsthema', kho: 'anspruchsvoll für ' + p.lv + ', weniger vertrautes Thema, Nachfragen des Partners überraschend' }[o.diff] || 'wie in der echten Prüfung') + '.',
      squash(o.sit) ? 'Gewünschtes Thema: ' + cut(o.sit, 200) + '.' : 'Thema: frei wählen, echter Alltag in Deutschland, nicht das Thema des Musters.',
      ''].concat(pat, ['',
      'Regeln: ' + (p.cards.length ? 'genau ' + p.cards.length + ' KARTEN; ' : '') + (p.partner.length ? 'genau ' + p.partner.length + ' PARTNER-Zeilen (was die Prüferin oder der Partner sagt, passend zur neuen Aufgabe); ' : 'keine PARTNER-Zeilen; ') + Math.min(12, Math.max(4, p.frame.length)) + ' RAHMEN-Zeilen (Satzrahmen mit ___ als Lücke); 6 REDEMITTEL; 2 TIPP-Zeilen auf Vietnamesisch. Nichts aus echten Prüfungen kopieren.',
      '',
      'Antworte nur mit dem Block im Format unten, als EIN Markdown-Codeblock, damit ich ihn kopieren kann. Keine Einleitung, kein Fettdruck.',
      '',
      '###SPRECHAUFGABE###', 'TEIL: ' + p.n, 'THEMA: kurzer Titel auf Deutsch', 'THEMA_VI: Titel auf Vietnamesisch', 'AUFGABE: Aufgabenstellung auf Deutsch', 'AUFGABE_VI: Aufgabenstellung auf Vietnamesisch',
      p.cards.length ? 'KARTEN: Karte | Karte | Karte' : '', p.partner.length ? 'PARTNER: ein Satz pro Zeile, jede Zeile beginnt mit PARTNER:' : '', 'RAHMEN: ein Satzrahmen pro Zeile, jede Zeile beginnt mit RAHMEN:', 'REDEMITTEL: Ausdruck auf Deutsch | Bedeutung auf Vietnamesisch', 'TIPP: Tipp auf Vietnamesisch', '###ENDE###']));
  }
  // parts(n) → phần gốc. Kết quả: { n, data, hash } hoặc { error }
  function parseSpeak(raw, partOf, want) {
    var t = G.prep(raw).replace(/###\s*SPRECHAUFGABE\s*###/gi, '\n###SPRECHAUFGABE###\n'), s = t.search(/###SPRECHAUFGABE###/);
    if (G.isPrompt(raw)) return { error: G.PASTED };
    if (s < 0) return { error: 'Không thấy dòng ###SPRECHAUFGABE### trong kết quả AI.' };
    if (!/###ENDE###/i.test(t)) return { error: 'Không thấy dòng ###ENDE###: có thể AI bị ngắt giữa chừng.' };
    var f = { PARTNER: [], RAHMEN: [], REDEMITTEL: [], TIPP: [] }, last = null;
    t.slice(s).split(/###ENDE###/i)[0].split('\n').forEach(function (l) {
      var m = l.match(/^\s*(?:[-*•]\s*)?(TEIL|THEMA_VI|THEMA|AUFGABE_VI|AUFGABE|KARTEN|PARTNER|RAHMEN|REDEMITTEL|TIPPS?)\s*[:：]\s*(.*)$/i);
      if (m) { last = m[1].toUpperCase().replace('TIPPS', 'TIPP'); if (Array.isArray(f[last])) { if (m[2].trim()) f[last].push(m[2].trim()); } else f[last] = m[2].trim(); }
      else if (last && l.trim() && !/^#/.test(l)) { if (Array.isArray(f[last])) f[last].push(l.trim().replace(/^[-*•]\s*/, '')); else f[last] += ' ' + l.trim(); }
    });
    var n = +(String(f.TEIL || '').match(/\d+/) || [want])[0], p = partOf(n);
    if (!p) return { error: 'Không rõ đề này thuộc phần nào (dòng TEIL).' };
    var list = function (a, k, max) { return a.map(function (x) { return squash(x).slice(0, max); }).filter(Boolean).slice(0, k); };
    var d = { de: squash(f.THEMA).slice(0, 120), vi: squash(f.THEMA_VI).slice(0, 160), task: squash(f.AUFGABE).slice(0, 1200), taskVi: squash(f.AUFGABE_VI).slice(0, 1200),
      cards: list(String(f.KARTEN || '').split('|'), 12, 80), partner: list(f.PARTNER, 14, 240), frame: list(f.RAHMEN, 16, 240),
      red: f.REDEMITTEL.map(function (x) { return x.split('|').map(squash); }).filter(function (x) { return x[0] && x[1]; }).map(function (x) { return [x[0].slice(0, 160), x[1].slice(0, 200)]; }).slice(0, 12), tips: list(f.TIPP, 5, 300) };
    var miss = [!d.de && 'THEMA', !d.task && 'AUFGABE', p.cards.length && d.cards.length < 2 && 'KARTEN', p.partner.length && !d.partner.length && 'PARTNER', !d.frame.length && 'RAHMEN'].filter(Boolean);
    if (miss.length) return { error: 'Đề AI soạn thiếu: ' + miss.join(', ') + '.' };
    return { n: n, data: d, hash: 'D' + G.hash(n + '|' + G.loose(d.task) + '|' + G.loose(d.cards.join('|'))) };
  }

  // ---------- Kho câu hỏi ----------
  // Câu đã tách → dòng để lưu. it.id là dấu vân tay của câu.
  function toRow(area, it, o) {
    o = o || {};
    var data = {}; ['t', 'c', 'd', 'q', 'a', 'o', 'e', 'v', 'i', 'w', 'do', 's'].forEach(function (k) { if (it[k] != null && it[k] !== '') data[k] = it[k]; });
    var lv = area === 'gram' ? G.level(it.c) : o.level;
    return { area: area, topic: it.c || 'KHAC', ref: it.wid || it.w || null, level: LEVELS.indexOf(lv) >= 0 ? lv : null, diff: it.s || 'tb', qtype: it.t, data: data, hash: it.id };
  }
  function fromRow(r) { var it = Object.assign({}, r.data, { id: r.hash, bid: r.id }); if (r.tries) it.old = true; return it; }
  function shown(rows, area) { return rows.filter(function (r) { return !r.hidden && r.qtype !== 'DE' && (!area || r.area === area); }); }
  function isDue(r, today) { return r.tries > 0 && !!r.due_date && r.due_date <= today; }
  function bank(rows, area, today) {
    var l = shown(rows, area), s = { all: l.length, fresh: 0, due: 0, wrong: 0, done: 0, topics: {} };
    l.forEach(function (r) {
      if (!r.tries) { s.fresh++; s.topics[r.topic] = (s.topics[r.topic] || 0) + 1; } else { s.done++; if (r.last_ok === false) s.wrong++; }
      if (isDue(r, today)) s.due++;
    });
    s.low = s.fresh < LOW;
    return s;
  }
  // Chọn câu để làm. mode: fresh (câu mới, dễ trước), due (đến hạn ôn, câu sai trước).
  function choose(rows, area, o) {
    var l = shown(rows, area).filter(function (r) { return !o.codes || !o.codes.length || o.codes.indexOf(r.topic) >= 0; }), rank = { de: 0, tb: 1, kho: 2 };
    l = o.mode === 'due' ? l.filter(function (r) { return isDue(r, o.today); }).sort(function (a, b) { return (a.last_ok === false ? 0 : 1) - (b.last_ok === false ? 0 : 1) || (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0); })
      : G.shuffle(l.filter(function (r) { return !r.tries; }), o.rnd).sort(function (a, b) { return rank[a.diff] - rank[b.diff]; });
    if (o.mode !== 'due' && l.length > o.max) { // lấy đều các mức khó thay vì chỉ lấy câu dễ
      var by = [[], [], []], out = []; l.forEach(function (r) { by[rank[r.diff]].push(r); });
      while (out.length < o.max) by.forEach(function (b) { if (b.length && out.length < o.max) out.push(b.shift()); });
      l = out.sort(function (a, b) { return rank[a.diff] - rank[b.diff]; });
    }
    return l.slice(0, o.max || 20).map(fromRow);
  }

  // ---------- Chọn từ và động từ cho prompt ----------
  // src: yeu (hay quên, đến hạn), moi (mới nạp), ngau (ngẫu nhiên)
  function pickWords(words, n, src, today, rnd) {
    var l = words.slice();
    if (src === 'moi') l.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    else { l = G.shuffle(l, rnd); if (src !== 'ngau') { var w = function (x) { return (x.lapses || 0) * 3 + (x.due_date && x.due_date <= today ? 2 : 0) + (x.reps ? 0 : 1); }; l.sort(function (a, b) { return w(b) - w(a); }); } }
    return l.slice(0, n).map(function (x) { return { id: x.id, w: x.word, m: x.meaning, x: x.prep_kasus || '' }; });
  }
  // Động từ hợp với từng nội dung: nội dung không có ở đây thì động từ nào cũng luyện được.
  var FIXED = /\b(an|auf|aus|bei|für|gegen|in|mit|nach|über|um|unter|von|vor|zu)\s*\+\s*(Akk|Dat)/;
  function text(v) { return v.v + ' | ' + (v.r || ''); }
  function grp(k) { return function (v) { return (v.g || []).indexOf(k) >= 0; }; }
  var FIT = { 'V.TRENN': grp('tach'), 'V.REFL': grp('sich'), 'V.MODAL': grp('modal'), 'V.PRAEP': function (v) { return FIXED.test(text(v)); },
    'V.KASUS': function (v) { return grp('dativ')(v) || !FIXED.test(text(v)) && /\b(Dativ|Akkusativ|Dat|Akk)\b/.test(text(v)); } };
  // o: { level, src, codes, prog: {id: {wrong_count, due_date}}, n }
  function pickVerbs(verbs, o, rnd) {
    var top = LEVELS.indexOf(o.level || 'B1'), max = top < 0 ? LEVELS.length - 1 : top; // C1, C2: kho động từ mới tới B2
    var l = verbs.filter(function (v) { return LEVELS.indexOf(v.lv) <= max; });
    l = G.shuffle(l, rnd); var p = o.prog || {};
    if (o.src !== 'ngau') { var w = function (v) { var x = p[v.id]; return x ? 10 + Math.min(20, (x.wrong_count || 0) * 2) : v.lv === LEVELS[max] ? 1 : 0; }; l.sort(function (a, b) { return w(b) - w(a); }); }
    // Mỗi nội dung đã chọn được chia một phần đều nhau; nội dung cần loại động từ riêng thì chỉ lấy đúng loại đó.
    var codes = o.codes || [], out = [], had = {};
    function take(ok, n) { for (var i = 0; i < l.length && n > 0; i++) if (!had[l[i].id] && ok(l[i])) { had[l[i].id] = 1; out.push(l[i]); n--; } }
    codes.forEach(function (c, i) { if (FIT[c]) take(FIT[c], Math.floor(o.n * (i + 1) / codes.length) - Math.floor(o.n * i / codes.length)); });
    if (!codes.length || !codes.every(function (c) { return FIT[c]; }) || !out.length) take(function () { return true; }, o.n - out.length);
    var rek = codes.some(function (c) { return c === 'V.PRAEP' || c === 'V.KASUS'; }); // luyện giới từ, cách: gửi kèm mẫu đi với động từ
    return out.map(function (v) {
      var use = rek ? text(v).split('|').map(squash).filter(function (x) { return /\b(Dativ|Akkusativ|Dat|Akk)\b/.test(x); }).join('; ') : '';
      return { id: v.id, w: v.v.replace(/\|/g, ''), m: v.m, x: ['er ' + (v.p[2] || ''), v.pt, v.pf, use].filter(Boolean).join(', ') };
    });
  }

  // App chọn giúp: chủ điểm yếu trước, độ khó theo tỉ lệ đúng gần đây.
  // o: { weak: [mã, yếu nhất trước], acc: %, n }
  function auto(area, o) {
    var weak = (o.weak || []).slice(0, area === 'gram' ? 5 : 4), acc = o.acc;
    return { codes: weak, kind: 'mix', count: 20, src: 'yeu', diff: acc == null ? 'mix' : acc >= 85 ? 'kho' : acc >= 60 ? 'tb' : 'de' };
  }

  // ---------- Hồ sơ năng lực ----------
  // Bằng chứng: { sk: kỹ năng, g: nhóm ngữ pháp, c: mã, lv, ok: số câu đúng, n: số câu, at }
  var MIN = 10, WIN = 40, DAYS = 120;
  var SKILLS = [
    ['tu', 'Từ vựng', 'vocab', 'câu ôn từ và Bài tập thêm ở Midgard'],
    ['verb', 'Động từ', 'verb', 'câu ôn động từ và câu AI ở Động từ'],
    ['gram', 'Ngữ pháp', 'gram', 'câu mới, tự làm, không xem gợi ý'],
    ['doc', 'Đọc hiểu', 'lesen', 'lần làm đầu tiên của mỗi bài đọc'],
    ['viet', 'Viết câu', 'loi', 'câu bạn tự viết đã được AI chấm'],
    ['noi', 'Nói', 'noi', '5 lượt gần nhất được AI chấm']
  ];
  var GROUPS = [
    ['cau', 'Cấu trúc câu', ['A1.V2', 'A1.V1', 'A1.WFRAGE', 'A1.SATZKLAMMER', 'A1.KOORD', 'A1.NEGATION', 'A2.KONJ', 'A2.NEBENSATZ.VFINAL', 'A2.TEMPORAL', 'A2.INDIREKTE.FRAGE', 'B1.OBJEKTSTELLUNG', 'B1.TEKAMOLO', 'B1.INFINITIV.ZU', 'B1.UMZU', 'B1.DAMIT', 'B1.OHNE.STATT', 'B1.DOPPELKONJ', 'POS']],
    ['thi', 'Các thì động từ', ['A1.PRAESENS', 'A2.PERFEKT', 'A2.PARTIZIP2', 'A2.PRAETERITUM', 'A2.PLUSQUAMPERFEKT', 'B1.FUTUR1', 'V.PRAES', 'V.PRAET', 'V.PERF', 'KONJ']],
    ['dtdb', 'Động từ tách, phản thân, khiếm khuyết', ['A1.MODAL', 'A1.PREFIX', 'A1.IMP', 'A2.REFLEXIV', 'V.TRENN', 'V.REFL', 'V.MODAL', 'V.IMP', 'TRENN']],
    ['cach', 'Mạo từ và các cách', ['A1.PRON.NOM', 'A1.GENUS', 'A1.PLURAL', 'A1.NOM', 'A1.AKK', 'A1.DAT', 'A1.ARTIKEL', 'A1.POSS.ART', 'A2.POSS.PRON', 'B1.KASUS', 'B1.GENITIV', 'B1.NDEKL', 'TU.ARTIKEL', 'V.KASUS', 'ART', 'KAS']],
    ['tt', 'Đuôi tính từ và so sánh', ['A2.ADJ.DEKL', 'A2.KOMPARATION']],
    ['gioi', 'Giới từ', ['A1.PREP.AKK', 'A1.PREP.DAT', 'A1.WECHSEL', 'A1.ZEIT', 'A1.ORT', 'B1.VERB.PRAEP', 'B1.ADJ.PRAEP', 'B1.DAWO', 'V.PRAEP', 'PRAEP']],
    ['qh', 'Mệnh đề quan hệ', ['B1.RELATIV.NOM', 'B1.RELATIV.AKK', 'B1.RELATIV.DAT', 'B1.RELATIV.GEN', 'B1.RELATIV.PRAEP']],
    ['bd', 'Câu bị động', ['B1.PASSIV.VORGANG', 'B1.PASSIV.ZUSTAND', 'B1.PASSIV.TEMPUS', 'B1.PASSIV.MODAL', 'B1.PASSIV.DATIV']],
    ['gd', 'Câu giả định', ['B1.KONJ2.WUERDE', 'B1.KONJ2.HABEN.SEIN.MODAL', 'B1.KONJ2.VERGANGENHEIT', 'V.KONJ2']]
  ];
  var OF = {}; GROUPS.forEach(function (g) { g[2].forEach(function (c) { OF[c] = g[0]; }); });
  function groupOf(code) { return OF[code] || ''; }

  // d: { reviews, verbs, verbLv: {id: lv}, attempts, reading, speaking, sentences, answers, partLv(n) } → danh sách bằng chứng
  function evidence(d) {
    var out = [], add = function (sk, g, lv, ok, n, at, c) { if (n > 0) out.push({ sk: sk, g: g, lv: lv || '', ok: ok, n: n, at: at, c: c || '' }); };
    (d.reviews || []).forEach(function (r) { if (r.question_type !== 'tra_cuu') add('tu', r.question_type === 'mao_tu' ? 'cach' : r.question_type === 'gioi_tu' ? 'gioi' : '', '', r.correct ? 1 : 0, 1, r.reviewed_at); });
    (d.verbs || []).forEach(function (r) { if (r.mode !== 'lam_lai') add('verb', 'thi', (d.verbLv || {})[r.verb_id], r.correct ? 1 : 0, 1, r.reviewed_at); });
    // Ngữ Pháp: [mã câu, mã chủ điểm, đúng 1 / sai 0 / chờ 2, cờ]. Chỉ tính câu mới và tự làm; câu dùng khi viết, nói tính vào kỹ năng Viết.
    (d.attempts || []).forEach(function (a) {
      (a.tr || []).forEach(function (t) {
        if (t[2] === 2 || !t[1]) return;
        if (t[3] & G.USE) { if (a.kind !== 'sprechen') add('viet', groupOf(t[1]), G.level(t[1]), t[2], 1, a.created_at, t[1]); }
        else if (!(t[3] & (G.HELP | G.SEEN))) add('gram', groupOf(t[1]), G.level(t[1]), t[2], 1, a.created_at, t[1]);
      });
    });
    // Làm lại bài đọc đã biết đáp án thì không tính; bài cũ chưa ghi lần đầu thì dùng lần gần nhất.
    (d.reading || []).forEach(function (r) { var x = (r.last || {}).first || r.last; if (x && x.total) add('doc', '', (r.meta || {}).level, x.right || 0, x.total, x.at || r.created_at); });
    (d.speaking || []).forEach(function (r) { if (r.input !== 'text') add('noi', '', d.partLv ? d.partLv(r.part) : '', (r.score || 0) / 100, 1, r.created_at); });
    (d.sentences || []).forEach(function (r) { if (r.result === 'dung' || r.result === 'sai') add('viet', '', '', r.result === 'dung' ? 1 : 0, 1, r.created_at); });
    // Câu AI của Ngữ Pháp đã nằm trong attempts nên không tính lại ở đây.
    (d.answers || []).forEach(function (r) {
      if (r.area === 'gram' || r.area === 'noi' || r.helped || r.first === false) return;
      add(r.area === 'vocab' ? 'tu' : r.area === 'verb' ? 'verb' : /^(WAHL|RECHT)$/.test(r.topic) ? 'tu' : 'gram', groupOf(r.topic), r.level, r.correct ? 1 : 0, 1, r.created_at, r.topic);
    });
    return out;
  }
  // Tỉ lệ đúng của `win` câu gần nhất, so với `win` câu ngay trước đó.
  function measure(list, o) {
    o = Object.assign({ min: MIN, win: WIN, days: DAYS, now: Date.now() }, o);
    var from = o.now - o.days * 864e5, l = list.filter(function (e) { var t = +new Date(e.at); return t >= from; }).sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    var take = function (skip) { var n = 0, ok = 0, seen = 0; for (var i = 0; i < l.length && n < o.win; i++) { if (seen < skip) { seen += l[i].n; continue; } n += l[i].n; ok += l[i].ok; } return { n: n, ok: ok }; };
    var a = take(0), b = take(a.n), pct = a.n >= o.min ? Math.round(a.ok / a.n * 100) : null, prev = b.n >= o.min ? Math.round(b.ok / b.n * 100) : null;
    return { n: a.n, all: l.reduce(function (x, e) { return x + e.n; }, 0), min: o.min, pct: pct, delta: pct != null && prev != null ? pct - prev : null, tone: tone(pct), last: l[0] ? l[0].at : null };
  }
  function tone(p) { return p == null ? 'none' : p >= 80 ? 'ok' : p >= 50 ? 'mid' : 'low'; }
  var TONES = { ok: 'Vững', mid: 'Đang tiến bộ', low: 'Cần luyện', none: 'Chưa đủ mẫu' };

  // ---------- Trình độ của từng kỹ năng ----------
  // top: mức cao nhất app có đủ bài để đo. need: số câu, span: số ngày khác nhau, win: số câu mới nhất được xét.
  // sure: cộng thêm 4 câu "đúng một nửa" trước khi xét 80%, nên làm càng ít câu thì càng phải đúng nhiều mới được công nhận.
  var RULE = { need: 20, span: 3, win: 60, sure: 4 }, RULES = {
    tu: { top: 'B2' }, verb: { top: 'B2' }, gram: { top: 'B1' }, doc: { top: 'B2' }, viet: { top: 'B1' },
    noi: { top: 'B1', need: 3, span: 2, win: 8, sure: 0 }
  };
  var ENOUGH = 3; // cần đo được ít nhất 3 kỹ năng mới ước tính trình độ chung
  function dayOf(at) { var t = new Date(at); return t.getFullYear() + '-' + t.getMonth() + '-' + t.getDate(); }
  function atLevel(list, lv, r, now) {
    var from = now - DAYS * 864e5, n = 0, ok = 0, days = {};
    list.filter(function (e) { return e.lv === lv && +new Date(e.at) >= from; }).sort(function (a, b) { return new Date(b.at) - new Date(a.at); })
      .forEach(function (e) { if (n < r.win) { n += e.n; ok += e.ok; days[dayOf(e.at)] = 1; } });
    var d = Object.keys(days).length, full = n >= r.need && d >= r.span, pct = full ? Math.round(ok / n * 100) : null;
    return { k: lv, n: n, need: r.need, days: d, span: r.span, pct: pct, tone: !full ? 'none' : (ok + r.sure / 2) / (n + r.sure) >= 0.8 ? 'ok' : pct >= 50 ? 'mid' : 'low' };
  }
  // level: mức cao nhất đang vững mà không có mức nào thấp hơn đã đo và chưa vững. cap: mức đó theo số thứ tự (-1 = dưới A1, null = chưa đo được).
  function skillLevel(list, k, now) {
    var r = Object.assign({}, RULE, RULES[k]), ls = LEVELS.slice(0, LEVELS.indexOf(r.top) + 1).map(function (lv) { return atLevel(list, lv, r, now); }), cap = null, under = '';
    for (var i = 0; i < ls.length; i++) {
      if (ls[i].tone === 'ok') cap = i;
      else if (ls[i].tone !== 'none') { if (cap === null) { cap = i - 1; under = ls[i].k; } break; }
    }
    return { levels: ls, cap: cap, level: cap !== null && cap >= 0 && !under ? LEVELS[cap] : '', under: under, top: r.top };
  }
  // Việc nên làm để kỹ năng lên mức kế tiếp. base: mức chung hiện tại, dùng cho kỹ năng chưa có câu nào.
  function nextStep(s, base) {
    var from = s.cap === null ? 0 : s.cap + 1, up = s.levels.slice(from); if (!up.length) return null;
    var x = s.under ? s.levels.filter(function (l) { return l.k === s.under; })[0] : up.filter(function (l) { return l.n; })[0] || (s.cap === null && s.levels[base]) || up[0];
    var unit = s.k === 'noi' ? ' lượt' : ' câu', why = x.pct != null ? (x.pct >= 80 ? 'Đúng ' + x.pct + '%, thêm ít câu nữa cho chắc' : 'Đang đúng ' + x.pct + '%, vững từ 80%')
      : x.n < x.need ? 'Cần thêm ' + (x.need - x.n) + unit + ' để đo' : 'Luyện thêm ' + (x.span - x.days) + ' ngày khác để đo';
    return { k: s.k, vi: s.vi, lv: x.k, why: why, pct: x.pct };
  }

  // d.skip: mã các kỹ năng đang khoá, không đưa vào trình độ chung và việc nên luyện.
  function profile(d, now) {
    now = now || Date.now(); var skip = d.skip || [];
    var ev = evidence(d), pickBy = function (k, v) { return ev.filter(function (e) { return e[k] === v; }); };
    var skills = SKILLS.map(function (s) {
      var l = pickBy('sk', s[0]);
      return Object.assign({ k: s[0], vi: s[1], area: s[2], src: s[3] }, measure(l, { now: now, min: s[0] === 'noi' ? 2 : MIN, win: s[0] === 'noi' ? 5 : WIN }), skillLevel(l, s[0], now));
    });
    var groups = GROUPS.map(function (g) {
      var l = pickBy('g', g[0]);
      return Object.assign({ k: g[0], vi: g[1], area: 'gram', codes: weakest(l, g[2]).slice(0, 5) }, measure(l, { now: now }));
    });
    // Trình độ chung: theo kỹ năng thấp nhất trong các kỹ năng đã đo được.
    var known = skills.filter(function (s) { return s.cap !== null && skip.indexOf(s.k) < 0; }), low = known.slice().sort(function (a, b) { return a.cap - b.cap; })[0], enough = known.length >= ENOUGH;
    var level = enough && low.cap >= 0 ? LEVELS[low.cap] : '', base = enough ? Math.max(0, low.cap) : 0;
    var steps = skills.filter(function (s) { return skip.indexOf(s.k) < 0; }).map(function (s) {
      var x = nextStep(s, base);
      if (x && s.k === 'gram') x.codes = weakest(pickBy('sk', 'gram'), Object.keys(G.TOPICS).filter(function (c) { return G.level(c) === x.lv; })).slice(0, 5);
      return x;
    }).filter(Boolean).sort(function (a, b) { return LEVELS.indexOf(a.lv) - LEVELS.indexOf(b.lv) || (a.pct == null) - (b.pct == null) || (a.pct || 0) - (b.pct || 0); });
    return { skills: skills, groups: groups, level: level, lows: enough ? known.filter(function (s) { return s.cap === low.cap; }).map(function (s) { return s.vi; }) : [], known: known.length, steps: steps.slice(0, 3), total: ev.reduce(function (a, e) { return a + e.n; }, 0) };
  }
  // Mã chủ điểm ngữ pháp, yếu nhất trước; chủ điểm chưa làm xếp ở giữa.
  function weakest(list, codes) {
    var by = {}; list.forEach(function (e) { if (e.c) { var x = by[e.c] = by[e.c] || { ok: 0, n: 0 }; x.ok += e.ok; x.n += e.n; } });
    var r = function (c) { return by[c] ? by[c].ok / by[c].n : 0.5; };
    return codes.filter(function (c) { return G.TOPICS[c]; }).sort(function (a, b) { return r(a) - r(b); });
  }
  // Mã nội dung yếu của một phần, yếu nhất trước (từ 3 câu trở lên và dưới 80%).
  function weakCodes(answers, area) {
    var by = {}; (answers || []).filter(function (r) { return r.area === area && !r.helped; }).slice(0, 200).forEach(function (r) { var x = by[r.topic] = by[r.topic] || { ok: 0, n: 0 }; x.n++; if (r.correct) x.ok++; });
    return Object.keys(by).filter(function (c) { return by[c].n >= 3 && by[c].ok / by[c].n < 0.8; }).sort(function (a, b) { return by[a].ok / by[a].n - by[b].ok / by[b].n; });
  }

  var api = { AREAS: AREAS, TOPICS: TOPICS, LEVELS: LEVELS, COUNTS: COUNTS, LOW: LOW, SITS: SITS, KINDS: KINDS, DIFFS: G.DIFFS, SKILLS: SKILLS, GROUPS: GROUPS, TONES: TONES, MIN: MIN, WIN: WIN, DAYS: DAYS, RULE: RULE, ENOUGH: ENOUGH,
    topicCodes: topicCodes, topicName: topicName, prompt: prompt, detect: detect, parse: parse, promptSpeak: promptSpeak, parseSpeak: parseSpeak, toRow: toRow, fromRow: fromRow, bank: bank, choose: choose,
    pickWords: pickWords, pickVerbs: pickVerbs, auto: auto, groupOf: groupOf, evidence: evidence, measure: measure, tone: tone, profile: profile, weakCodes: weakCodes };
  if (node) module.exports = api;
  else root.TWNap = api;
})(typeof window !== 'undefined' ? window : globalThis);
